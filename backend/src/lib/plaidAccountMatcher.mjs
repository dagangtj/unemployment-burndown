/**
 * Multi-signal account matcher for Plaid reconnection scenarios.
 *
 * When a user disconnects and reconnects a bank, the Plaid account_id may
 * change. This module scores existing app accounts against incoming Plaid
 * accounts using multiple signals (mask, type, subtype, name, institution)
 * to find the best match and avoid creating duplicates.
 */

const AUTO_MATCH_THRESHOLD = 55

/**
 * Normalize a string for comparison: lowercase, trim, collapse whitespace.
 */
function normalize(s) {
  return (s || '').toLowerCase().trim().replace(/\s+/g, ' ')
}

/**
 * Simple name similarity: checks if either string contains the other.
 */
function nameContains(a, b) {
  const na = normalize(a)
  const nb = normalize(b)
  if (!na || !nb) return false
  return na.includes(nb) || nb.includes(na)
}

/**
 * Score a single Plaid account against a single app account.
 *
 * @param {object} plaidAcct       - { account_id, name, official_name, type, subtype, mask }
 * @param {object} appAcct         - savingsAccount or creditCard entry from data.json
 * @param {string} expectedType    - 'depository' or 'credit'
 * @param {string} institutionId   - institution ID from the Plaid item
 * @param {Set<string>} staleAccountIds - plaidAccountIds that belonged to stale items from same institution
 * @returns {number} score (0 if type mismatch)
 */
function scoreMatch(plaidAcct, appAcct, expectedType, institutionId, staleAccountIds) {
  // Type is mandatory — depository accounts can only match savingsAccounts, credit only creditCards.
  // The caller already filters by type, so this is a safety check.
  if (expectedType === 'depository' && appAcct.plaidSubtype === undefined && appAcct.balance !== undefined) {
    return 0 // This is a credit card entry, not a savings entry
  }

  let score = 0

  // Same mask (last 4 digits) — strongest reconnection signal
  const plaidMask = plaidAcct.mask
  const appMask = appAcct.plaidMask || null
  if (plaidMask && appMask && plaidMask === appMask) {
    score += 30
  }

  // Same subtype (checking vs savings, credit card, etc.)
  const plaidSubtype = normalize(plaidAcct.subtype)
  const appSubtype = normalize(appAcct.plaidSubtype || appAcct.subtype || '')
  if (plaidSubtype && appSubtype && plaidSubtype === appSubtype) {
    score += 15
  }

  // Name similarity
  const plaidName = plaidAcct.official_name || plaidAcct.name || ''
  const appName = appAcct.name || ''
  if (nameContains(plaidName, appName)) {
    score += 10
  }

  // Previously linked to a stale item from the same institution
  if (appAcct.plaidAccountId && staleAccountIds.has(appAcct.plaidAccountId)) {
    score += 25
  } else if (!appAcct.plaidAccountId && appAcct.plaidInstitutionId === institutionId) {
    // Account was cleared (plaidAccountId nulled) but still tagged with this institution
    score += 25
  }

  return score
}

/**
 * Match incoming Plaid accounts to existing app accounts using multi-signal scoring.
 *
 * @param {object[]} plaidAccounts  - Plaid account objects from accountsGet()
 * @param {object}   state          - The state portion of data.json { savingsAccounts, creditCards }
 * @param {string}   institutionId  - Institution ID for this Plaid item
 * @param {Set<string>} staleAccountIds - plaidAccountIds from stale items that were cleaned up
 * @returns {Map<string, { appAccount: object|null, isNew: boolean, oldPlaidAccountId: string|null }>}
 */
export function matchAccounts(plaidAccounts, state, institutionId, staleAccountIds = new Set()) {
  const results = new Map()
  const claimedSavings = new Set()
  const claimedCards = new Set()

  for (const plaidAcct of plaidAccounts) {
    const plaidId = plaidAcct.account_id

    if (plaidAcct.type === 'depository') {
      // Fast path: exact plaidAccountId match
      const exactMatch = state.savingsAccounts.find(
        a => a.plaidAccountId === plaidId && !claimedSavings.has(a.id)
      )
      if (exactMatch) {
        claimedSavings.add(exactMatch.id)
        results.set(plaidId, { appAccount: exactMatch, isNew: false, oldPlaidAccountId: null })
        continue
      }

      // Multi-signal scoring against unclaimed, unlinked or stale-linked savings accounts
      let bestScore = 0
      let bestMatch = null
      for (const sa of state.savingsAccounts) {
        if (claimedSavings.has(sa.id)) continue
        // Only consider accounts that don't have a valid active plaidAccountId
        // (i.e., they're unlinked, or their plaidAccountId is stale)
        if (sa.plaidAccountId && !staleAccountIds.has(sa.plaidAccountId) && sa.plaidInstitutionId !== institutionId) {
          continue
        }
        // If the account has an active plaidAccountId that isn't stale and belongs to this institution,
        // it might be a different account at the same institution — skip unless it's stale
        if (sa.plaidAccountId && !staleAccountIds.has(sa.plaidAccountId) && sa.plaidInstitutionId === institutionId) {
          // This account is already actively linked to a different plaid account at the same institution
          continue
        }

        const s = scoreMatch(plaidAcct, sa, 'depository', institutionId, staleAccountIds)
        if (s > bestScore) {
          bestScore = s
          bestMatch = sa
        }
      }

      if (bestMatch && bestScore >= AUTO_MATCH_THRESHOLD) {
        const oldId = bestMatch.plaidAccountId || null
        claimedSavings.add(bestMatch.id)
        results.set(plaidId, {
          appAccount: bestMatch,
          isNew: false,
          oldPlaidAccountId: oldId !== plaidId ? oldId : null,
        })
      } else {
        results.set(plaidId, { appAccount: null, isNew: true, oldPlaidAccountId: null })
      }

    } else if (plaidAcct.type === 'credit') {
      // Fast path: exact match
      const exactMatch = state.creditCards.find(
        c => c.plaidAccountId === plaidId && !claimedCards.has(c.id)
      )
      if (exactMatch) {
        claimedCards.add(exactMatch.id)
        results.set(plaidId, { appAccount: exactMatch, isNew: false, oldPlaidAccountId: null })
        continue
      }

      // Multi-signal scoring
      let bestScore = 0
      let bestMatch = null
      for (const cc of state.creditCards) {
        if (claimedCards.has(cc.id)) continue
        if (cc.plaidAccountId && !staleAccountIds.has(cc.plaidAccountId) && cc.plaidInstitutionId !== institutionId) {
          continue
        }
        if (cc.plaidAccountId && !staleAccountIds.has(cc.plaidAccountId) && cc.plaidInstitutionId === institutionId) {
          continue
        }

        const s = scoreMatch(plaidAcct, cc, 'credit', institutionId, staleAccountIds)
        if (s > bestScore) {
          bestScore = s
          bestMatch = cc
        }
      }

      if (bestMatch && bestScore >= AUTO_MATCH_THRESHOLD) {
        const oldId = bestMatch.plaidAccountId || null
        claimedCards.add(bestMatch.id)
        results.set(plaidId, {
          appAccount: bestMatch,
          isNew: false,
          oldPlaidAccountId: oldId !== plaidId ? oldId : null,
        })
      } else {
        results.set(plaidId, { appAccount: null, isNew: true, oldPlaidAccountId: null })
      }

    } else {
      // investment, loan, etc. — not handled here
      results.set(plaidId, { appAccount: null, isNew: true, oldPlaidAccountId: null })
    }
  }

  return results
}

/**
 * Apply match results: update existing accounts or create new ones.
 * Mutates state.savingsAccounts and state.creditCards in place.
 *
 * @param {Map} matchResults - From matchAccounts()
 * @param {object[]} plaidAccounts - Plaid account objects
 * @param {object} state - data.json state
 * @param {string} institutionId - institution ID
 */
export function applyMatchResults(matchResults, plaidAccounts, state, institutionId) {
  for (const plaidAcct of plaidAccounts) {
    const plaidId = plaidAcct.account_id
    const match = matchResults.get(plaidId)
    if (!match) continue

    if (plaidAcct.type === 'depository') {
      const balance = plaidAcct.balances.available ?? plaidAcct.balances.current ?? 0

      if (!match.isNew && match.appAccount) {
        // Update existing account
        const existing = match.appAccount
        existing.amount = Math.round(balance * 100) / 100
        existing.plaidAccountId = plaidId
        existing.plaidLastSync = new Date().toISOString()
        existing.plaidInstitutionId = institutionId
        existing.plaidMask = plaidAcct.mask || existing.plaidMask || null
        if (plaidAcct.subtype) existing.plaidSubtype = plaidAcct.subtype
      } else {
        // Create new entry
        const displayName = plaidAcct.official_name || plaidAcct.name || 'Linked Account'
        const subtypeLabel = plaidAcct.subtype
          ? ` (${plaidAcct.subtype.charAt(0).toUpperCase() + plaidAcct.subtype.slice(1)})`
          : ''

        state.savingsAccounts.push({
          id:                 Date.now() + Math.random(),
          name:               `${displayName}${subtypeLabel}`,
          amount:             Math.round(balance * 100) / 100,
          active:             true,
          assignedTo:         null,
          plaidAccountId:     plaidId,
          plaidLastSync:      new Date().toISOString(),
          plaidSubtype:       plaidAcct.subtype || null,
          plaidInstitutionId: institutionId,
          plaidMask:          plaidAcct.mask || null,
        })
      }

    } else if (plaidAcct.type === 'credit') {
      const balance = Math.abs(plaidAcct.balances.current ?? 0)
      const limit = plaidAcct.balances.limit ?? 0

      if (!match.isNew && match.appAccount) {
        const existing = match.appAccount
        existing.balance = Math.round(balance * 100) / 100
        existing.creditLimit = Math.round(limit * 100) / 100
        existing.plaidAccountId = plaidId
        existing.plaidLastSync = new Date().toISOString()
        existing.plaidInstitutionId = institutionId
        existing.plaidMask = plaidAcct.mask || existing.plaidMask || null
      } else {
        const displayName = plaidAcct.official_name || plaidAcct.name || 'Linked Card'
        state.creditCards.push({
          id:                 Date.now() + Math.random(),
          name:               displayName,
          balance:            Math.round(balance * 100) / 100,
          minimumPayment:     0,
          creditLimit:        Math.round(limit * 100) / 100,
          apr:                0,
          statementCloseDay:  '',
          assignedTo:         null,
          plaidAccountId:     plaidId,
          plaidLastSync:      new Date().toISOString(),
          plaidInstitutionId: institutionId,
          plaidMask:          plaidAcct.mask || null,
        })
      }
    }
  }
}
