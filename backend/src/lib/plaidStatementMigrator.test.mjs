import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('./s3.mjs', () => ({
  readStatement: vi.fn(),
  writeStatement: vi.fn(),
  deleteStatement: vi.fn(),
  readStatementIndex: vi.fn(),
  writeStatementIndex: vi.fn(),
}))

import { migrateStatements } from './plaidStatementMigrator.mjs'
import { readStatement, writeStatement, deleteStatement, readStatementIndex, writeStatementIndex } from './s3.mjs'

beforeEach(() => {
  vi.clearAllMocks()
})

describe('migrateStatements', () => {
  it('returns early if old and new IDs are the same', async () => {
    const result = await migrateStatements('org1', 'same_id', 'same_id', 'card1')
    expect(result).toEqual({ migrated: 0, merged: 0 })
    expect(readStatementIndex).not.toHaveBeenCalled()
  })

  it('returns early if no old ID', async () => {
    const result = await migrateStatements('org1', null, 'new_id', 'card1')
    expect(result).toEqual({ migrated: 0, merged: 0 })
  })

  it('renames statement when no new one exists', async () => {
    readStatementIndex.mockResolvedValue({
      version: 1,
      lastUpdated: null,
      statements: [
        { id: 'plaid_old_acct_2026-01', plaidAccountId: 'old_acct', cardId: 'old_card' },
      ],
    })

    readStatement.mockImplementation(async (_orgId, stmtId) => {
      if (stmtId === 'plaid_old_acct_2026-01') {
        return {
          id: 'plaid_old_acct_2026-01',
          plaidAccountId: 'old_acct',
          cardId: 'old_card',
          transactions: [
            { id: 'txn1', plaidTransactionId: 'ptxn1', date: '2026-01-15' },
          ],
        }
      }
      return null // new statement doesn't exist
    })

    writeStatement.mockResolvedValue()
    deleteStatement.mockResolvedValue()
    writeStatementIndex.mockResolvedValue()

    const result = await migrateStatements('org1', 'old_acct', 'new_acct', 'new_card')

    expect(result).toEqual({ migrated: 1, merged: 0 })
    expect(writeStatement).toHaveBeenCalledWith('org1', 'plaid_new_acct_2026-01', expect.objectContaining({
      id: 'plaid_new_acct_2026-01',
      plaidAccountId: 'new_acct',
      cardId: 'new_card',
    }))
    expect(deleteStatement).toHaveBeenCalledWith('org1', 'plaid_old_acct_2026-01')
  })

  it('merges transactions when new statement already exists', async () => {
    readStatementIndex.mockResolvedValue({
      version: 1,
      lastUpdated: null,
      statements: [
        { id: 'plaid_old_acct_2026-02', plaidAccountId: 'old_acct', cardId: 'old_card' },
      ],
    })

    readStatement.mockImplementation(async (_orgId, stmtId) => {
      if (stmtId === 'plaid_old_acct_2026-02') {
        return {
          id: 'plaid_old_acct_2026-02',
          plaidAccountId: 'old_acct',
          transactions: [
            { id: 'txn1', plaidTransactionId: 'ptxn1', date: '2026-02-10' },
            { id: 'txn2', plaidTransactionId: 'ptxn2', date: '2026-02-05' },
          ],
        }
      }
      if (stmtId === 'plaid_new_acct_2026-02') {
        return {
          id: 'plaid_new_acct_2026-02',
          plaidAccountId: 'new_acct',
          transactions: [
            { id: 'txn1_new', plaidTransactionId: 'ptxn1', date: '2026-02-10' }, // duplicate
            { id: 'txn3', plaidTransactionId: 'ptxn3', date: '2026-02-15' },
          ],
        }
      }
      return null
    })

    writeStatement.mockResolvedValue()
    deleteStatement.mockResolvedValue()
    writeStatementIndex.mockResolvedValue()

    const result = await migrateStatements('org1', 'old_acct', 'new_acct', 'new_card')

    expect(result).toEqual({ migrated: 0, merged: 1 })

    const writtenStmt = writeStatement.mock.calls[0][2]
    // ptxn1 exists in new, so only ptxn2 should be added from old
    const txnIds = writtenStmt.transactions.map(t => t.plaidTransactionId)
    expect(txnIds).toContain('ptxn1')
    expect(txnIds).toContain('ptxn2')
    expect(txnIds).toContain('ptxn3')
    // No duplicates
    expect(new Set(txnIds).size).toBe(txnIds.length)
  })

  it('deduplicates index entries after migration', async () => {
    readStatementIndex.mockResolvedValue({
      version: 1,
      lastUpdated: null,
      statements: [
        { id: 'plaid_old_acct_2026-01', plaidAccountId: 'old_acct', cardId: 'old_card' },
        { id: 'plaid_new_acct_2026-01', plaidAccountId: 'new_acct', cardId: 'new_card' },
      ],
    })

    readStatement.mockImplementation(async (_orgId, stmtId) => {
      if (stmtId === 'plaid_old_acct_2026-01') {
        return { id: 'plaid_old_acct_2026-01', plaidAccountId: 'old_acct', transactions: [] }
      }
      if (stmtId === 'plaid_new_acct_2026-01') {
        return { id: 'plaid_new_acct_2026-01', plaidAccountId: 'new_acct', transactions: [] }
      }
      return null
    })

    writeStatement.mockResolvedValue()
    deleteStatement.mockResolvedValue()
    writeStatementIndex.mockResolvedValue()

    await migrateStatements('org1', 'old_acct', 'new_acct', 'new_card')

    const writtenIndex = writeStatementIndex.mock.calls[0][1]
    const ids = writtenIndex.statements.map(s => s.id)
    // Should only have one entry for plaid_new_acct_2026-01
    expect(ids.filter(id => id === 'plaid_new_acct_2026-01')).toHaveLength(1)
  })

  it('handles no matching statements gracefully', async () => {
    readStatementIndex.mockResolvedValue({
      version: 1,
      lastUpdated: null,
      statements: [
        { id: 'plaid_different_acct_2026-01', plaidAccountId: 'different', cardId: 'c1' },
      ],
    })

    const result = await migrateStatements('org1', 'old_acct', 'new_acct', 'new_card')
    expect(result).toEqual({ migrated: 0, merged: 0 })
    expect(writeStatement).not.toHaveBeenCalled()
  })
})
