/**
 * Migrates statement files when a Plaid account is re-matched to a new account_id.
 *
 * When an existing app account gets re-linked with a different plaidAccountId
 * (e.g. after disconnect → reconnect), old statement files keyed by the old
 * account_id need to be migrated to the new account_id.
 */

import {
  readStatement,
  writeStatement,
  deleteStatement,
  readStatementIndex,
  writeStatementIndex,
} from './s3.mjs'

/**
 * Migrate all statement files from an old plaidAccountId to a new one.
 *
 * For each statement `plaid_{oldId}_{YYYY-MM}`:
 *   - If `plaid_{newId}_{YYYY-MM}` already exists, merge transactions (dedup by plaidTransactionId)
 *   - Otherwise, rename by writing new file and deleting old
 *   - Update the statement index entries
 *
 * @param {string} orgId             - Organization ID for S3 scoping
 * @param {string} oldPlaidAccountId - The old Plaid account_id
 * @param {string} newPlaidAccountId - The new Plaid account_id
 * @param {*}      newCardId         - The app's account/card ID to set on migrated statements
 */
export async function migrateStatements(orgId, oldPlaidAccountId, newPlaidAccountId, newCardId) {
  if (!oldPlaidAccountId || !newPlaidAccountId || oldPlaidAccountId === newPlaidAccountId) {
    return { migrated: 0, merged: 0 }
  }

  const index = await readStatementIndex(orgId)
  const oldPrefix = `plaid_${oldPlaidAccountId}_`

  // Find all statements belonging to the old account
  const toMigrate = index.statements.filter(entry => entry.id.startsWith(oldPrefix))
  if (toMigrate.length === 0) {
    return { migrated: 0, merged: 0 }
  }

  let migrated = 0
  let merged = 0

  for (const entry of toMigrate) {
    const month = entry.id.replace(oldPrefix, '') // e.g. "2026-01"
    const newStmtId = `plaid_${newPlaidAccountId}_${month}`

    const oldStatement = await readStatement(orgId, entry.id)
    if (!oldStatement) continue

    // Check if a statement already exists for the new account_id + month
    const existingNew = await readStatement(orgId, newStmtId)

    if (existingNew) {
      // Merge: dedup transactions by plaidTransactionId
      const existingTxnIds = new Set(
        existingNew.transactions.map(t => t.plaidTransactionId).filter(Boolean)
      )
      const uniqueOldTxns = oldStatement.transactions.filter(
        t => !t.plaidTransactionId || !existingTxnIds.has(t.plaidTransactionId)
      )

      // Preserve user modifications from old transactions
      for (const oldTxn of uniqueOldTxns) {
        existingNew.transactions.push(oldTxn)
      }

      // Sort by date descending
      existingNew.transactions.sort((a, b) => (b.date || '').localeCompare(a.date || ''))

      // Update metadata
      existingNew.plaidAccountId = newPlaidAccountId
      existingNew.id = newStmtId
      if (newCardId != null) existingNew.cardId = String(newCardId)

      await writeStatement(orgId, newStmtId, existingNew)
      merged++
    } else {
      // Simple rename: update IDs and write to new location
      oldStatement.id = newStmtId
      oldStatement.plaidAccountId = newPlaidAccountId
      if (newCardId != null) oldStatement.cardId = String(newCardId)

      await writeStatement(orgId, newStmtId, oldStatement)
      migrated++
    }

    // Delete old statement file
    await deleteStatement(orgId, entry.id)

    // Update the index entry in-place
    entry.id = newStmtId
    entry.plaidAccountId = newPlaidAccountId
    if (newCardId != null) entry.cardId = String(newCardId)
  }

  // Deduplicate index entries (in case both old and new entries existed)
  const seen = new Set()
  index.statements = index.statements.filter(entry => {
    if (seen.has(entry.id)) return false
    seen.add(entry.id)
    return true
  })

  index.lastUpdated = new Date().toISOString()
  await writeStatementIndex(orgId, index)

  return { migrated, merged }
}
