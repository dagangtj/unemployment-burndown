/**
 * Account & Transaction Dedup Script
 *
 * Finds and removes duplicate accounts (by plaidAccountId) and duplicate
 * transactions (by plaidTransactionId) for a given org. Supports dry-run
 * mode to preview changes before executing.
 *
 * S3 operations are dependency-injected so both Lambda and dev server can
 * share this logic.
 */

/**
 * @typedef {Object} S3Ops
 * @property {(orgId: string) => Promise<object>} readDataJson
 * @property {(data: object, orgId: string) => Promise<void>} writeDataJson
 * @property {(orgId: string) => Promise<object>} readStatementIndex
 * @property {(orgId: string, index: object) => Promise<void>} writeStatementIndex
 * @property {(orgId: string, id: string) => Promise<object>} readStatement
 * @property {(orgId: string, id: string, data: object) => Promise<void>} writeStatement
 * @property {(orgId: string, id: string) => Promise<void>} deleteStatement
 */

/**
 * Run the account & transaction dedup script for an org.
 *
 * @param {string} orgId
 * @param {boolean} dryRun - If true, compute changes without writing
 * @param {S3Ops} s3 - Injected S3 operations
 * @returns {Promise<object>} results summary
 */
export async function runDedupAccounts(orgId, dryRun, s3) {
  const details = []
  let duplicateAccountsMerged = 0
  let duplicateTransactionsRemoved = 0
  let statementsRebuilt = 0
  let indexEntriesCleaned = 0

  // ── 1. Read data.json ──
  const data = await s3.readDataJson(orgId)
  if (!data || !data.state) {
    return {
      duplicateAccountsMerged: 0,
      duplicateTransactionsRemoved: 0,
      statementsRebuilt: 0,
      indexEntriesCleaned: 0,
      details: ['No data.json found for this org — nothing to dedup'],
    }
  }

  const state = data.state
  if (!state.savingsAccounts) state.savingsAccounts = []
  if (!state.creditCards) state.creditCards = []
  if (!state.accountCustomizations) state.accountCustomizations = {}

  let dataChanged = false

  // ── 2. Dedup savings accounts by plaidAccountId ──
  const savingsByPlaid = new Map()
  for (const sa of state.savingsAccounts) {
    if (!sa.plaidAccountId) continue
    if (!savingsByPlaid.has(sa.plaidAccountId)) {
      savingsByPlaid.set(sa.plaidAccountId, [])
    }
    savingsByPlaid.get(sa.plaidAccountId).push(sa)
  }

  const removedSavingsIds = new Set()
  for (const [plaidId, group] of savingsByPlaid) {
    if (group.length <= 1) continue

    // Keep the one with the most recent plaidLastSync (or first if none have it)
    group.sort((a, b) => {
      const ta = a.plaidLastSync || ''
      const tb = b.plaidLastSync || ''
      return tb.localeCompare(ta) // descending
    })

    const keeper = group[0]
    const dupes = group.slice(1)

    for (const dupe of dupes) {
      removedSavingsIds.add(String(dupe.id))
      duplicateAccountsMerged++
    }

    details.push(
      `Merged savings "${keeper.name}" (plaidAccountId: ${plaidId}) — removed ${dupes.length} duplicate(s)`
    )
  }

  if (removedSavingsIds.size > 0) {
    state.savingsAccounts = state.savingsAccounts.filter(
      sa => !removedSavingsIds.has(String(sa.id))
    )
    dataChanged = true
  }

  // ── 3. Dedup credit cards by plaidAccountId ──
  const cardsByPlaid = new Map()
  for (const cc of state.creditCards) {
    if (!cc.plaidAccountId) continue
    if (!cardsByPlaid.has(cc.plaidAccountId)) {
      cardsByPlaid.set(cc.plaidAccountId, [])
    }
    cardsByPlaid.get(cc.plaidAccountId).push(cc)
  }

  const removedCardIds = new Set()
  for (const [plaidId, group] of cardsByPlaid) {
    if (group.length <= 1) continue

    group.sort((a, b) => {
      const ta = a.plaidLastSync || ''
      const tb = b.plaidLastSync || ''
      return tb.localeCompare(ta)
    })

    const keeper = group[0]
    const dupes = group.slice(1)

    for (const dupe of dupes) {
      removedCardIds.add(String(dupe.id))
      duplicateAccountsMerged++
    }

    details.push(
      `Merged credit card "${keeper.name}" (plaidAccountId: ${plaidId}) — removed ${dupes.length} duplicate(s)`
    )
  }

  if (removedCardIds.size > 0) {
    state.creditCards = state.creditCards.filter(
      cc => !removedCardIds.has(String(cc.id))
    )
    dataChanged = true
  }

  // ── 4. Clean orphaned accountCustomizations ──
  const allAccountIds = new Set([
    ...state.savingsAccounts.map(a => String(a.id)),
    ...state.creditCards.map(c => String(c.id)),
  ])

  const orphanedKeys = Object.keys(state.accountCustomizations).filter(
    k => !allAccountIds.has(k)
  )
  if (orphanedKeys.length > 0) {
    for (const key of orphanedKeys) {
      delete state.accountCustomizations[key]
    }
    dataChanged = true
    details.push(`Cleaned ${orphanedKeys.length} orphaned accountCustomization(s)`)
  }

  // ── 5. Write data.json if changed ──
  if (dataChanged && !dryRun) {
    data.savedAt = new Date().toISOString()
    await s3.writeDataJson(data, orgId)
  }

  // ── 6. Dedup statement index entries ──
  const index = await s3.readStatementIndex(orgId)
  const statements = index.statements || []

  const seenIds = new Set()
  const dedupedStatements = []
  let indexDupes = 0

  for (const entry of statements) {
    if (seenIds.has(entry.id)) {
      indexDupes++
      continue
    }
    seenIds.add(entry.id)
    dedupedStatements.push(entry)
  }

  if (indexDupes > 0) {
    indexEntriesCleaned = indexDupes
    details.push(`Removed ${indexDupes} duplicate index entries`)

    if (!dryRun) {
      index.statements = dedupedStatements
      index.lastUpdated = new Date().toISOString()
      await s3.writeStatementIndex(orgId, index)
    }
  }

  // ── 7. Dedup transactions within Plaid-linked statements ──
  const plaidStatements = dedupedStatements.filter(e => e.id.startsWith('plaid_'))

  for (const entry of plaidStatements) {
    let stmt
    try {
      stmt = await s3.readStatement(orgId, entry.id)
    } catch (_) {
      continue // statement file missing — skip
    }
    if (!stmt || !stmt.transactions || stmt.transactions.length === 0) continue

    const txnMap = new Map()
    let dupesInStmt = 0

    for (const txn of stmt.transactions) {
      const key = txn.plaidTransactionId
      if (!key) {
        // Non-Plaid transaction — keep as-is
        if (!txnMap.has(txn.id || `no-key-${Math.random()}`)) {
          txnMap.set(txn.id || `no-key-${Math.random()}`, txn)
        }
        continue
      }

      if (txnMap.has(key)) {
        // Duplicate — keep the user-modified one, or the more recent one
        dupesInStmt++
        const existing = txnMap.get(key)
        if (txn.userModified && !existing.userModified) {
          txnMap.set(key, txn) // prefer user-modified
        }
        // otherwise keep existing
      } else {
        txnMap.set(key, txn)
      }
    }

    if (dupesInStmt > 0) {
      duplicateTransactionsRemoved += dupesInStmt
      statementsRebuilt++
      details.push(
        `Deduped ${dupesInStmt} transaction(s) in statement "${entry.id}"`
      )

      if (!dryRun) {
        stmt.transactions = Array.from(txnMap.values())
        // Recalculate transaction count in statement metadata
        stmt.transactionCount = stmt.transactions.length
        await s3.writeStatement(orgId, entry.id, stmt)
      }
    }
  }

  return {
    duplicateAccountsMerged,
    duplicateTransactionsRemoved,
    statementsRebuilt,
    indexEntriesCleaned,
    details,
  }
}
