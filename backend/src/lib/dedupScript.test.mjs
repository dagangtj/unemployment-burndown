import { describe, it, expect, vi } from 'vitest'
import { runDedupAccounts } from './dedupScript.mjs'

function makeMockS3(data = null, index = null, statements = {}) {
  return {
    readDataJson: vi.fn().mockResolvedValue(data),
    writeDataJson: vi.fn().mockResolvedValue(),
    readStatementIndex: vi.fn().mockResolvedValue(index || { version: 1, statements: [] }),
    writeStatementIndex: vi.fn().mockResolvedValue(),
    readStatement: vi.fn().mockImplementation((_orgId, id) => {
      return Promise.resolve(statements[id] || null)
    }),
    writeStatement: vi.fn().mockResolvedValue(),
    deleteStatement: vi.fn().mockResolvedValue(),
  }
}

describe('runDedupAccounts', () => {
  it('returns no-op for org with no data', async () => {
    const s3 = makeMockS3(null)
    const result = await runDedupAccounts('org1', false, s3)
    expect(result.duplicateAccountsMerged).toBe(0)
    expect(result.duplicateTransactionsRemoved).toBe(0)
    expect(result.details[0]).toContain('No data.json found')
  })

  it('returns no-op for org with no duplicates', async () => {
    const s3 = makeMockS3({
      state: {
        savingsAccounts: [
          { id: 'sa_1', name: 'Checking', plaidAccountId: 'p1', plaidLastSync: '2026-01-01' },
        ],
        creditCards: [
          { id: 'cc_1', name: 'Visa', plaidAccountId: 'p2', plaidLastSync: '2026-01-01' },
        ],
        accountCustomizations: {},
      },
    })
    const result = await runDedupAccounts('org1', false, s3)
    expect(result.duplicateAccountsMerged).toBe(0)
    expect(result.duplicateTransactionsRemoved).toBe(0)
    expect(s3.writeDataJson).not.toHaveBeenCalled()
  })

  it('merges duplicate savings accounts sharing same plaidAccountId', async () => {
    const data = {
      state: {
        savingsAccounts: [
          { id: 'sa_1', name: 'Checking', plaidAccountId: 'p1', plaidLastSync: '2026-01-01' },
          { id: 'sa_2', name: 'Checking (Checking)', plaidAccountId: 'p1', plaidLastSync: '2026-02-01' },
          { id: 'sa_3', name: 'Savings', plaidAccountId: 'p3', plaidLastSync: '2026-01-01' },
        ],
        creditCards: [],
        accountCustomizations: { sa_1: { hidden: true }, sa_3: { color: 'blue' } },
      },
    }
    const s3 = makeMockS3(data)
    const result = await runDedupAccounts('org1', false, s3)

    expect(result.duplicateAccountsMerged).toBe(1)
    expect(result.details.length).toBeGreaterThan(0)
    expect(result.details[0]).toContain('plaidAccountId: p1')

    // Verify the write — the kept account should be sa_2 (more recent plaidLastSync)
    expect(s3.writeDataJson).toHaveBeenCalledOnce()
    const written = s3.writeDataJson.mock.calls[0][0]
    expect(written.state.savingsAccounts).toHaveLength(2)
    expect(written.state.savingsAccounts.find(a => a.id === 'sa_2')).toBeTruthy()
    expect(written.state.savingsAccounts.find(a => a.id === 'sa_1')).toBeUndefined()
  })

  it('merges duplicate credit cards sharing same plaidAccountId', async () => {
    const data = {
      state: {
        savingsAccounts: [],
        creditCards: [
          { id: 'cc_1', name: 'Visa', plaidAccountId: 'pc1', plaidLastSync: '2026-01-01' },
          { id: 'cc_2', name: 'Visa Card', plaidAccountId: 'pc1', plaidLastSync: '2026-03-01' },
        ],
        accountCustomizations: {},
      },
    }
    const s3 = makeMockS3(data)
    const result = await runDedupAccounts('org1', false, s3)

    expect(result.duplicateAccountsMerged).toBe(1)
    const written = s3.writeDataJson.mock.calls[0][0]
    expect(written.state.creditCards).toHaveLength(1)
    expect(written.state.creditCards[0].id).toBe('cc_2') // newer one kept
  })

  it('deduplicates transactions within a statement by plaidTransactionId', async () => {
    const data = {
      state: { savingsAccounts: [], creditCards: [], accountCustomizations: {} },
    }
    const index = {
      version: 1,
      statements: [
        { id: 'plaid_p1_2026-01', plaidAccountId: 'p1' },
      ],
    }
    const statements = {
      'plaid_p1_2026-01': {
        id: 'plaid_p1_2026-01',
        transactions: [
          { id: 't1', plaidTransactionId: 'ptx_1', amount: -50 },
          { id: 't2', plaidTransactionId: 'ptx_1', amount: -50 }, // duplicate
          { id: 't3', plaidTransactionId: 'ptx_2', amount: -30 },
        ],
      },
    }
    const s3 = makeMockS3(data, index, statements)
    const result = await runDedupAccounts('org1', false, s3)

    expect(result.duplicateTransactionsRemoved).toBe(1)
    expect(result.statementsRebuilt).toBe(1)
    expect(s3.writeStatement).toHaveBeenCalledOnce()

    const writtenStmt = s3.writeStatement.mock.calls[0][2]
    expect(writtenStmt.transactions).toHaveLength(2)
    expect(writtenStmt.transactionCount).toBe(2)
  })

  it('preserves user-modified transactions during dedup', async () => {
    const data = {
      state: { savingsAccounts: [], creditCards: [], accountCustomizations: {} },
    }
    const index = {
      version: 1,
      statements: [
        { id: 'plaid_p1_2026-02', plaidAccountId: 'p1' },
      ],
    }
    const statements = {
      'plaid_p1_2026-02': {
        id: 'plaid_p1_2026-02',
        transactions: [
          { id: 't1', plaidTransactionId: 'ptx_1', amount: -50, userModified: false },
          { id: 't2', plaidTransactionId: 'ptx_1', amount: -55, userModified: true, customNote: 'adjusted' },
        ],
      },
    }
    const s3 = makeMockS3(data, index, statements)
    const result = await runDedupAccounts('org1', false, s3)

    expect(result.duplicateTransactionsRemoved).toBe(1)
    const writtenStmt = s3.writeStatement.mock.calls[0][2]
    expect(writtenStmt.transactions).toHaveLength(1)
    // User-modified version should be kept
    expect(writtenStmt.transactions[0].userModified).toBe(true)
    expect(writtenStmt.transactions[0].customNote).toBe('adjusted')
  })

  it('dry run returns results without writing', async () => {
    const data = {
      state: {
        savingsAccounts: [
          { id: 'sa_1', name: 'A', plaidAccountId: 'p1', plaidLastSync: '2026-01-01' },
          { id: 'sa_2', name: 'B', plaidAccountId: 'p1', plaidLastSync: '2026-02-01' },
        ],
        creditCards: [],
        accountCustomizations: {},
      },
    }
    const s3 = makeMockS3(data)
    const result = await runDedupAccounts('org1', true, s3)

    expect(result.duplicateAccountsMerged).toBe(1)
    // Should NOT write anything
    expect(s3.writeDataJson).not.toHaveBeenCalled()
    expect(s3.writeStatementIndex).not.toHaveBeenCalled()
    expect(s3.writeStatement).not.toHaveBeenCalled()
  })

  it('cleans orphaned accountCustomizations', async () => {
    const data = {
      state: {
        savingsAccounts: [
          { id: 'sa_1', name: 'A', plaidAccountId: 'p1' },
        ],
        creditCards: [],
        accountCustomizations: {
          sa_1: { color: 'blue' },
          sa_deleted: { hidden: true }, // orphaned — account no longer exists
          cc_gone: { color: 'red' }, // orphaned
        },
      },
    }
    const s3 = makeMockS3(data)
    const result = await runDedupAccounts('org1', false, s3)

    expect(result.details).toEqual(
      expect.arrayContaining([expect.stringContaining('orphaned accountCustomization')])
    )
    const written = s3.writeDataJson.mock.calls[0][0]
    expect(written.state.accountCustomizations).toEqual({ sa_1: { color: 'blue' } })
  })

  it('deduplicates statement index entries', async () => {
    const data = {
      state: { savingsAccounts: [], creditCards: [], accountCustomizations: {} },
    }
    const index = {
      version: 1,
      statements: [
        { id: 'plaid_p1_2026-01', plaidAccountId: 'p1' },
        { id: 'plaid_p1_2026-01', plaidAccountId: 'p1' }, // duplicate
        { id: 'plaid_p1_2026-02', plaidAccountId: 'p1' },
      ],
    }
    const s3 = makeMockS3(data, index)
    const result = await runDedupAccounts('org1', false, s3)

    expect(result.indexEntriesCleaned).toBe(1)
    expect(s3.writeStatementIndex).toHaveBeenCalledOnce()
    const writtenIndex = s3.writeStatementIndex.mock.calls[0][1]
    expect(writtenIndex.statements).toHaveLength(2)
  })
})
