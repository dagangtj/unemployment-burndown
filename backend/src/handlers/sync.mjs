import { getPlaidClient } from '../lib/plaid.mjs'
import { getPlaidItemsByUser, getPlaidItem, updateCursor, isValidAccessToken } from '../lib/dynamo.mjs'
import { readDataJson, writeDataJson, readAccountsCache, writeAccountsCache } from '../lib/s3.mjs'
import { requireOrg } from '../lib/auth.mjs'
import { ok, err } from '../lib/response.mjs'
import { createRequestLogger } from '../lib/logger.mjs'
import {
  MAX_SYNC_PAGES,
  checkBudget,
  checkCooldown,
  recordSyncTime,
  PlaidBudgetExceededError,
  PlaidSyncCooldownError,
} from '../lib/plaidBudget.mjs'
import { mergeTransactionsIntoStatements } from '../lib/plaidStatements.mjs'
import { matchAccounts, applyMatchResults } from '../lib/plaidAccountMatcher.mjs'
import { migrateStatements } from '../lib/plaidStatementMigrator.mjs'

/**
 * POST /plaid/sync
 *
 * Syncs transactions and account balances from all connected Plaid items.
 * Updates data.json in S3 with fresh balances scoped to the user's org.
 *
 * Body: { itemId? }
 *   If itemId is provided, only syncs that single item.
 *   Otherwise syncs all items for the org.
 */
export async function handler(event) {
  try {
    const { user, error: authErr } = await requireOrg(event)
    if (authErr) return err(authErr.statusCode, authErr.message)

    const body = JSON.parse(event.body || '{}')
    const { itemId } = body
    const userId = user.sub

    const client = await getPlaidClient()

    // Determine which items to sync
    let items
    if (itemId) {
      const item = await getPlaidItem(userId, itemId)
      if (!item) return err(404, 'Item not found')
      items = [item]
    } else {
      items = await getPlaidItemsByUser(userId)
    }

    if (items.length === 0) {
      return ok({ message: 'No connected accounts', updated: false })
    }

    // ── Budget guard: reject early if monthly limit already hit ──
    const budget = await checkBudget()
    if (!budget.allowed) {
      return err(429, `Monthly Plaid API budget exhausted (${budget.used}/${budget.limit} calls). Resets ${budget.month}-01.`)
    }

    // ── Cooldown guard: prevent rapid re-syncs per item ──
    for (const item of items) {
      const cooldown = await checkCooldown(item.itemId)
      if (!cooldown.allowed) {
        const waitSec = Math.ceil(cooldown.waitMs / 1000)
        return err(429, `Sync cooldown: please wait ${waitSec}s before syncing ${item.institutionName || item.itemId} again.`)
      }
    }

    // Read current data.json (scoped to org)
    let data = await readDataJson(user.orgId)
    if (!data || !data.state) {
      return err(400, 'No existing data.json found in S3. Please save data from the app first.')
    }

    const state = data.state
    if (!state.savingsAccounts) state.savingsAccounts = []
    if (!state.creditCards)     state.creditCards = []
    if (!data.plaidMeta)        data.plaidMeta = {}

    const allAccountUpdates = []
    // Collect per-item transaction data for statement generation
    const itemSyncData = []

    for (const item of items) {
      const { accessToken, itemId: iid } = item

      // ── Validate token before calling Plaid ──
      if (!isValidAccessToken(accessToken)) {
        const log = createRequestLogger('sync', event)
        const looks = !accessToken ? 'missing' : accessToken.startsWith('access-') ? 'env-mismatch' : 'encrypted-or-corrupt'
        log.error({ itemId: iid, looks }, 'access token is invalid — it may be encrypted (PLAID_ENCRYPTION_KEY changed?), or the PLAID_ENV does not match the token environment')
        return err(500, `Access token for ${item.institutionName || iid} is invalid (${looks}). Try disconnecting and reconnecting the bank account.`)
      }

      // ── Sync transactions (cursor-based, page-limited) ──
      let cursor = item.cursor || null
      let hasMore = true
      let addedTxns = []
      let modifiedTxns = []
      let removedTxns = []
      let pageCount = 0

      while (hasMore && pageCount < MAX_SYNC_PAGES) {
        pageCount++
        const syncRes = await client.transactionsSync({
          access_token: accessToken,
          cursor:       cursor || undefined,
          count:        500,
        })
        const syncData = syncRes.data

        addedTxns    = addedTxns.concat(syncData.added || [])
        modifiedTxns = modifiedTxns.concat(syncData.modified || [])
        removedTxns  = removedTxns.concat(syncData.removed || [])

        hasMore = syncData.has_more
        cursor  = syncData.next_cursor
      }

      if (hasMore) {
        const log = createRequestLogger('sync', event)
        log.warn({ itemId: iid, pageLimit: MAX_SYNC_PAGES }, 'sync hit page limit, remaining data will sync on next call')
      }

      // Persist the cursor for next incremental sync
      if (cursor) {
        await updateCursor(userId, iid, cursor)
      }

      // ── Fetch current account balances ──
      const acctRes = await client.accountsGet({ access_token: accessToken })
      const plaidAccounts = acctRes.data.accounts

      for (const acct of plaidAccounts) {
        const update = {
          plaidAccountId:   acct.account_id,
          plaidItemId:      iid,
          institutionName:  item.institutionName,
          name:             acct.name,
          officialName:     acct.official_name,
          type:             acct.type,
          subtype:          acct.subtype,
          mask:             acct.mask,
          currentBalance:   acct.balances.current,
          availableBalance: acct.balances.available,
          limit:            acct.balances.limit,
        }
        allAccountUpdates.push(update)
      }

      // ── Match Plaid accounts to existing app accounts ──
      const institutionId = item.institutionId || null
      const matchResults = matchAccounts(plaidAccounts, state, institutionId)
      applyMatchResults(matchResults, plaidAccounts, state, institutionId)

      // ── Migrate statements for re-matched accounts ──
      for (const [newPlaidId, match] of matchResults) {
        if (match.oldPlaidAccountId) {
          try {
            await migrateStatements(
              user.orgId,
              match.oldPlaidAccountId,
              newPlaidId,
              match.appAccount?.id
            )
          } catch (migErr) {
            const log = createRequestLogger('sync', event)
            log.warn({ err: migErr, oldId: match.oldPlaidAccountId, newId: newPlaidId },
              'statement migration failed during sync')
          }
        }
      }

      // Stash per-item data for statement generation
      itemSyncData.push({
        item,
        addedTxns,
        modifiedTxns,
        removedTxns,
        plaidAccounts,
      })
    }

    // Record sync timestamp
    data.plaidMeta.lastSync = new Date().toISOString()
    data.savedAt = new Date().toISOString()

    // Write updated data back to S3 (scoped to org)
    await writeDataJson(data, user.orgId)

    // ── Persist transactions as hub statements ──
    let totalTxnsSynced = 0
    let totalTxnsRemoved = 0

    // Build cardId map once (state is now fully updated with plaidAccountIds)
    const cardIdMap = {}
    for (const card of state.creditCards) {
      if (card.plaidAccountId) cardIdMap[card.plaidAccountId] = card.id
    }
    for (const acct of state.savingsAccounts) {
      if (acct.plaidAccountId) cardIdMap[acct.plaidAccountId] = acct.id
    }

    for (const { item, addedTxns, modifiedTxns, removedTxns, plaidAccounts } of itemSyncData) {
      const accountInfoMap = {}
      for (const acct of plaidAccounts) {
        accountInfoMap[acct.account_id] = {
          name:            acct.name,
          mask:            acct.mask,
          type:            acct.type,
          subtype:         acct.subtype,
          institutionName: item.institutionName,
        }
      }

      if (addedTxns.length > 0 || modifiedTxns.length > 0 || removedTxns.length > 0) {
        await mergeTransactionsIntoStatements(
          user.orgId, addedTxns, modifiedTxns, removedTxns, accountInfoMap, cardIdMap, user.sub
        )
        totalTxnsSynced  += addedTxns.length + modifiedTxns.length
        totalTxnsRemoved += removedTxns.length
      }
    }

    // Record cooldown for each synced item
    for (const item of items) {
      await recordSyncTime(item.itemId)
    }

    // ── Refresh accounts cache so /plaid/accounts never needs to call Plaid ──
    // We already have the fresh account data from accountsGet() above; persist it.
    // If only a subset of items was synced, we need to merge with the existing
    // cached items for the items we didn't touch in this sync.
    const syncedItemIds = new Set(items.map(i => i.itemId))
    try {
      const existing = await readAccountsCache(user.orgId)
      const existingItems = (existing?.items || []).filter(ci => !syncedItemIds.has(ci.itemId))

      // Build fresh entries for the items we just synced
      const freshItems = itemSyncData.map(({ item, plaidAccounts }) => ({
        itemId:          item.itemId,
        institutionName: item.institutionName,
        institutionId:   item.institutionId,
        connectedBy:     item.connectedBy || null,
        lastSync:        data.plaidMeta.lastSync,
        accounts: plaidAccounts.map(acct => ({
          id:               acct.account_id,
          name:             acct.name,
          officialName:     acct.official_name,
          type:             acct.type,
          subtype:          acct.subtype,
          mask:             acct.mask,
          currentBalance:   acct.balances.current,
          availableBalance: acct.balances.available,
          limit:            acct.balances.limit,
        })),
      }))

      await writeAccountsCache(user.orgId, [...existingItems, ...freshItems])
    } catch (cacheErr) {
      // Non-fatal: cache write failure shouldn't abort the sync response
      const log = createRequestLogger('sync', event)
      log.warn({ err: cacheErr }, 'failed to update accounts cache after sync')
    }

    return ok({
      updated: true,
      accountsUpdated: allAccountUpdates.length,
      transactionsSynced: totalTxnsSynced,
      transactionsRemoved: totalTxnsRemoved,
      accounts: allAccountUpdates,
      data,  // return full updated data so frontend can apply it
    })
  } catch (error) {
    // Return 429 for budget errors so the frontend can show a clear message
    const log = createRequestLogger('sync', event)
    if (error instanceof PlaidBudgetExceededError) {
      log.warn({ err: error }, 'budget exceeded during sync')
      return err(429, error.message)
    }
    const plaidError = error.response?.data
    log.error({ err: error, plaidError }, 'sync failed')
    const detail = plaidError
      ? `Plaid error: ${plaidError.error_code} — ${plaidError.error_message}`
      : (error.message || 'An internal error occurred')
    return err(plaidError ? 400 : 500, detail)
  }
}
