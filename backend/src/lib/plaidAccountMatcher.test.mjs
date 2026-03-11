import { describe, it, expect } from 'vitest'
import { matchAccounts, applyMatchResults } from './plaidAccountMatcher.mjs'

function makePlaidAcct(overrides = {}) {
  return {
    account_id: 'plaid_acct_1',
    name: 'Checking',
    official_name: 'Plaid Checking',
    type: 'depository',
    subtype: 'checking',
    mask: '1234',
    balances: { current: 1000, available: 900, limit: null },
    ...overrides,
  }
}

function makeState(savings = [], cards = []) {
  return { savingsAccounts: savings, creditCards: cards }
}

describe('matchAccounts', () => {
  it('returns exact match by plaidAccountId', () => {
    const plaidAccts = [makePlaidAcct({ account_id: 'abc123' })]
    const state = makeState([
      { id: 1, name: 'My Checking', plaidAccountId: 'abc123', plaidMask: '1234', plaidSubtype: 'checking' },
    ])

    const results = matchAccounts(plaidAccts, state, 'ins_1')
    const match = results.get('abc123')
    expect(match.isNew).toBe(false)
    expect(match.appAccount.id).toBe(1)
    expect(match.oldPlaidAccountId).toBeNull()
  })

  it('matches by mask + subtype + institution when plaidAccountId changes', () => {
    const plaidAccts = [makePlaidAcct({ account_id: 'new_id', mask: '5678', subtype: 'checking' })]
    const staleIds = new Set(['old_id'])
    const state = makeState([
      {
        id: 1, name: 'CHARTWAY (checking)', plaidAccountId: 'old_id',
        plaidMask: '5678', plaidSubtype: 'checking', plaidInstitutionId: 'ins_1',
      },
    ])

    const results = matchAccounts(plaidAccts, state, 'ins_1', staleIds)
    const match = results.get('new_id')
    expect(match.isNew).toBe(false)
    expect(match.appAccount.id).toBe(1)
    expect(match.oldPlaidAccountId).toBe('old_id')
  })

  it('creates new entry when no match found', () => {
    const plaidAccts = [makePlaidAcct({ account_id: 'totally_new', mask: '9999', subtype: 'savings' })]
    const state = makeState([
      { id: 1, name: 'Checking', plaidAccountId: 'other_id', plaidMask: '1234', plaidSubtype: 'checking' },
    ])

    const results = matchAccounts(plaidAccts, state, 'ins_1')
    const match = results.get('totally_new')
    expect(match.isNew).toBe(true)
    expect(match.appAccount).toBeNull()
  })

  it('matches credit cards by mask and stale institution', () => {
    const plaidAccts = [makePlaidAcct({
      account_id: 'new_cc',
      type: 'credit',
      subtype: 'credit card',
      mask: '4567',
    })]
    const staleIds = new Set(['old_cc_id'])
    const state = makeState([], [
      {
        id: 2, name: 'Prime Visa', plaidAccountId: 'old_cc_id',
        plaidMask: '4567', plaidInstitutionId: 'ins_2',
      },
    ])

    const results = matchAccounts(plaidAccts, state, 'ins_2', staleIds)
    const match = results.get('new_cc')
    expect(match.isNew).toBe(false)
    expect(match.appAccount.id).toBe(2)
    expect(match.oldPlaidAccountId).toBe('old_cc_id')
  })

  it('does not double-claim accounts', () => {
    const plaidAccts = [
      makePlaidAcct({ account_id: 'acct_a', mask: '1111', subtype: 'checking' }),
      makePlaidAcct({ account_id: 'acct_b', mask: '2222', subtype: 'savings' }),
    ]
    const staleIds = new Set(['old_a', 'old_b'])
    const state = makeState([
      { id: 1, name: 'Checking', plaidAccountId: 'old_a', plaidMask: '1111', plaidSubtype: 'checking', plaidInstitutionId: 'ins_1' },
      { id: 2, name: 'Savings', plaidAccountId: 'old_b', plaidMask: '2222', plaidSubtype: 'savings', plaidInstitutionId: 'ins_1' },
    ])

    const results = matchAccounts(plaidAccts, state, 'ins_1', staleIds)
    const matchA = results.get('acct_a')
    const matchB = results.get('acct_b')

    expect(matchA.isNew).toBe(false)
    expect(matchB.isNew).toBe(false)
    expect(matchA.appAccount.id).not.toBe(matchB.appAccount.id)
  })

  it('does not match depository accounts to credit cards', () => {
    const plaidAccts = [makePlaidAcct({ account_id: 'dep_1', type: 'depository' })]
    const state = makeState([], [
      { id: 1, name: 'Checking', plaidAccountId: null, plaidMask: '1234' },
    ])

    const results = matchAccounts(plaidAccts, state, 'ins_1')
    const match = results.get('dep_1')
    expect(match.isNew).toBe(true)
  })

  it('matches accounts with cleared plaidAccountId by institutionId', () => {
    const plaidAccts = [makePlaidAcct({ account_id: 'new_id', mask: '5678', subtype: 'checking' })]
    const state = makeState([
      {
        id: 1, name: 'CHARTWAY (checking)', plaidAccountId: null,
        plaidMask: '5678', plaidSubtype: 'checking', plaidInstitutionId: 'ins_1',
      },
    ])

    const results = matchAccounts(plaidAccts, state, 'ins_1')
    const match = results.get('new_id')
    expect(match.isNew).toBe(false)
    expect(match.appAccount.id).toBe(1)
  })
})

describe('applyMatchResults', () => {
  it('updates existing accounts with new plaidAccountId and metadata', () => {
    const plaidAccts = [makePlaidAcct({ account_id: 'new_id', mask: '5678' })]
    const state = makeState([
      { id: 1, name: 'Checking', plaidAccountId: 'old_id', amount: 500 },
    ])

    const results = new Map([
      ['new_id', { appAccount: state.savingsAccounts[0], isNew: false, oldPlaidAccountId: 'old_id' }],
    ])

    applyMatchResults(results, plaidAccts, state, 'ins_1')

    expect(state.savingsAccounts[0].plaidAccountId).toBe('new_id')
    expect(state.savingsAccounts[0].amount).toBe(900) // available balance
    expect(state.savingsAccounts[0].plaidInstitutionId).toBe('ins_1')
    expect(state.savingsAccounts[0].plaidMask).toBe('5678')
  })

  it('creates new entries for unmatched accounts', () => {
    const plaidAccts = [makePlaidAcct({ account_id: 'brand_new' })]
    const state = makeState([], [])

    const results = new Map([
      ['brand_new', { appAccount: null, isNew: true, oldPlaidAccountId: null }],
    ])

    applyMatchResults(results, plaidAccts, state, 'ins_1')

    expect(state.savingsAccounts).toHaveLength(1)
    expect(state.savingsAccounts[0].plaidAccountId).toBe('brand_new')
    expect(state.savingsAccounts[0].plaidInstitutionId).toBe('ins_1')
  })

  it('creates new credit card entries', () => {
    const plaidAccts = [makePlaidAcct({
      account_id: 'cc_new',
      type: 'credit',
      subtype: 'credit card',
      balances: { current: -250, available: null, limit: 5000 },
    })]
    const state = makeState([], [])

    const results = new Map([
      ['cc_new', { appAccount: null, isNew: true, oldPlaidAccountId: null }],
    ])

    applyMatchResults(results, plaidAccts, state, 'ins_1')

    expect(state.creditCards).toHaveLength(1)
    expect(state.creditCards[0].plaidAccountId).toBe('cc_new')
    expect(state.creditCards[0].balance).toBe(250) // absolute value
    expect(state.creditCards[0].creditLimit).toBe(5000)
  })
})
