import { readDataJson, writeDataJson, readStatementIndex, writeStatementIndex, deleteStatement } from '../lib/s3.mjs'
import { requireOrg } from '../lib/auth.mjs'
import { ok, err } from '../lib/response.mjs'
import { createRequestLogger } from '../lib/logger.mjs'

/**
 * POST /api/accounts/delete
 *
 * Removes a single account (savings or credit card) from data.json.
 * Optionally deletes associated statement files.
 *
 * Body: { accountId, accountType: 'savings' | 'credit', deleteStatements: boolean }
 */
export async function handler(event) {
  try {
    const { user, error: authErr } = requireOrg(event)
    if (authErr) return err(authErr.statusCode, authErr.message)

    const body = JSON.parse(event.body || '{}')
    const { accountId, accountType, deleteStatements } = body

    if (!accountId) return err(400, 'accountId is required')
    if (!accountType || !['savings', 'credit'].includes(accountType)) {
      return err(400, 'accountType must be "savings" or "credit"')
    }

    const data = await readDataJson(user.orgId)
    if (!data?.state) {
      return err(400, 'No data found')
    }

    const state = data.state
    let removed = null
    let plaidAccountId = null

    if (accountType === 'savings') {
      const idx = (state.savingsAccounts || []).findIndex(a => String(a.id) === String(accountId))
      if (idx !== -1) {
        removed = state.savingsAccounts.splice(idx, 1)[0]
        plaidAccountId = removed.plaidAccountId
      }
    } else {
      const idx = (state.creditCards || []).findIndex(c => String(c.id) === String(accountId))
      if (idx !== -1) {
        removed = state.creditCards.splice(idx, 1)[0]
        plaidAccountId = removed.plaidAccountId
      }
    }

    // If found in data.json, persist the removal
    if (removed) {
      if (state.accountCustomizations && state.accountCustomizations[accountId]) {
        delete state.accountCustomizations[accountId]
      }
      data.savedAt = new Date().toISOString()
      await writeDataJson(data, user.orgId)
    }

    // Delete associated statements (from data.json account or statement-index-only account)
    let statementsDeleted = 0
    if (deleteStatements) {
      try {
        const index = await readStatementIndex(user.orgId)

        // If account wasn't in data.json, look up plaidAccountId from statement index
        if (!plaidAccountId) {
          const matchingStmt = (index.statements || []).find(
            s => String(s.cardId) === String(accountId)
          )
          if (matchingStmt) plaidAccountId = matchingStmt.plaidAccountId
        }

        if (plaidAccountId) {
          const prefix = `plaid_${plaidAccountId}_`
          const toDelete = index.statements.filter(s => s.id.startsWith(prefix))

          for (const entry of toDelete) {
            await deleteStatement(user.orgId, entry.id)
          }

          if (toDelete.length > 0) {
            index.statements = index.statements.filter(s => !s.id.startsWith(prefix))
            index.lastUpdated = new Date().toISOString()
            await writeStatementIndex(user.orgId, index)
            statementsDeleted = toDelete.length
          }
        }
      } catch (stmtErr) {
        const log = createRequestLogger('deleteAppAccount', event)
        log.warn({ err: stmtErr }, 'failed to delete statements for removed account')
      }
    }

    // If nothing was found anywhere, return 404
    if (!removed && statementsDeleted === 0) {
      return err(404, 'Account not found')
    }

    return ok({ success: true, accountId, statementsDeleted })
  } catch (error) {
    const log = createRequestLogger('deleteAppAccount', event)
    log.error({ err: error }, 'deleteAppAccount failed')
    return err(500, 'An internal error occurred')
  }
}
