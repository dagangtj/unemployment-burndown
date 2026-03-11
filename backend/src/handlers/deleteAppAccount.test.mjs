import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../lib/auth.mjs', () => ({
  requireOrg: vi.fn(),
}))

vi.mock('../lib/s3.mjs', () => ({
  readDataJson: vi.fn(),
  writeDataJson: vi.fn(),
  readStatementIndex: vi.fn(),
  writeStatementIndex: vi.fn(),
  deleteStatement: vi.fn(),
}))

vi.mock('../lib/logger.mjs', () => ({
  createRequestLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

vi.mock('../lib/response.mjs', () => ({
  ok: (body) => ({ statusCode: 200, body: JSON.stringify(body) }),
  err: (code, msg) => ({ statusCode: code, body: JSON.stringify({ error: msg }) }),
}))

import { handler } from './deleteAppAccount.mjs'
import { requireOrg } from '../lib/auth.mjs'
import { readDataJson, writeDataJson, readStatementIndex, writeStatementIndex, deleteStatement } from '../lib/s3.mjs'

beforeEach(() => {
  vi.clearAllMocks()
  requireOrg.mockReturnValue({
    user: { sub: 'user1', orgId: 'org1' },
    error: null,
  })
})

function makeEvent(body) {
  return { body: JSON.stringify(body) }
}

describe('deleteAppAccount handler', () => {
  it('deletes a savings account', async () => {
    readDataJson.mockResolvedValue({
      state: {
        savingsAccounts: [
          { id: 'sa_1', name: 'Checking', plaidAccountId: 'pacct_1' },
          { id: 'sa_2', name: 'Savings', plaidAccountId: 'pacct_2' },
        ],
        creditCards: [],
        accountCustomizations: { sa_1: { hidden: true } },
      },
    })
    writeDataJson.mockResolvedValue()

    const res = await handler(makeEvent({
      accountId: 'sa_1',
      accountType: 'savings',
      deleteStatements: false,
    }))

    expect(res.statusCode).toBe(200)
    const body = JSON.parse(res.body)
    expect(body.success).toBe(true)

    // Verify the account was removed from state before writing
    const writtenData = writeDataJson.mock.calls[0][0]
    expect(writtenData.state.savingsAccounts).toHaveLength(1)
    expect(writtenData.state.savingsAccounts[0].id).toBe('sa_2')
    expect(writtenData.state.accountCustomizations.sa_1).toBeUndefined()
  })

  it('deletes a credit card', async () => {
    readDataJson.mockResolvedValue({
      state: {
        savingsAccounts: [],
        creditCards: [
          { id: 'cc_1', name: 'Visa', plaidAccountId: 'pacct_cc' },
        ],
        accountCustomizations: {},
      },
    })
    writeDataJson.mockResolvedValue()

    const res = await handler(makeEvent({
      accountId: 'cc_1',
      accountType: 'credit',
      deleteStatements: false,
    }))

    expect(res.statusCode).toBe(200)
    const writtenData = writeDataJson.mock.calls[0][0]
    expect(writtenData.state.creditCards).toHaveLength(0)
  })

  it('deletes associated statements when requested', async () => {
    readDataJson.mockResolvedValue({
      state: {
        savingsAccounts: [
          { id: 'sa_1', name: 'Checking', plaidAccountId: 'pacct_1' },
        ],
        creditCards: [],
        accountCustomizations: {},
      },
    })
    writeDataJson.mockResolvedValue()
    readStatementIndex.mockResolvedValue({
      version: 1,
      statements: [
        { id: 'plaid_pacct_1_2026-01', plaidAccountId: 'pacct_1' },
        { id: 'plaid_pacct_1_2026-02', plaidAccountId: 'pacct_1' },
        { id: 'plaid_other_2026-01', plaidAccountId: 'other' },
      ],
    })
    writeStatementIndex.mockResolvedValue()
    deleteStatement.mockResolvedValue()

    const res = await handler(makeEvent({
      accountId: 'sa_1',
      accountType: 'savings',
      deleteStatements: true,
    }))

    expect(res.statusCode).toBe(200)
    const body = JSON.parse(res.body)
    expect(body.statementsDeleted).toBe(2)
    expect(deleteStatement).toHaveBeenCalledTimes(2)

    const writtenIndex = writeStatementIndex.mock.calls[0][1]
    expect(writtenIndex.statements).toHaveLength(1)
    expect(writtenIndex.statements[0].id).toBe('plaid_other_2026-01')
  })

  it('returns 404 if account not found', async () => {
    readDataJson.mockResolvedValue({
      state: {
        savingsAccounts: [],
        creditCards: [],
        accountCustomizations: {},
      },
    })

    const res = await handler(makeEvent({
      accountId: 'nonexistent',
      accountType: 'savings',
      deleteStatements: false,
    }))

    expect(res.statusCode).toBe(404)
  })

  it('returns 400 for invalid accountType', async () => {
    const res = await handler(makeEvent({
      accountId: 'x',
      accountType: 'investment',
      deleteStatements: false,
    }))

    expect(res.statusCode).toBe(400)
  })
})
