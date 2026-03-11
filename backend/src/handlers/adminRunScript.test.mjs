import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../lib/auth.mjs', () => ({
  requireSuperAdmin: vi.fn(),
}))

vi.mock('../lib/s3.mjs', () => ({
  readDataJson: vi.fn(),
  writeDataJson: vi.fn(),
  readStatementIndex: vi.fn().mockResolvedValue({ version: 1, statements: [] }),
  writeStatementIndex: vi.fn(),
  readStatement: vi.fn(),
  writeStatement: vi.fn(),
  deleteStatement: vi.fn(),
}))

vi.mock('../lib/logger.mjs', () => ({
  createRequestLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
  createAuditLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

vi.mock('../lib/response.mjs', () => ({
  ok: (body) => ({ statusCode: 200, body: JSON.stringify(body) }),
  err: (code, msg) => ({ statusCode: code, body: JSON.stringify({ error: msg }) }),
}))

vi.mock('../lib/dedupScript.mjs', () => ({
  runDedupAccounts: vi.fn(),
}))

import { handler } from './adminRunScript.mjs'
import { requireSuperAdmin } from '../lib/auth.mjs'
import { runDedupAccounts } from '../lib/dedupScript.mjs'

beforeEach(() => {
  vi.clearAllMocks()
})

function makeEvent(body) {
  return { body: JSON.stringify(body) }
}

describe('adminRunScript handler', () => {
  it('returns 403 for non-superadmin', async () => {
    requireSuperAdmin.mockReturnValue({
      error: { statusCode: 403, message: 'Superadmin access required' },
    })

    const res = await handler(makeEvent({ scriptId: 'dedup-accounts', orgId: 'org1' }))
    expect(res.statusCode).toBe(403)
  })

  it('returns 400 for missing scriptId', async () => {
    requireSuperAdmin.mockReturnValue({
      user: { sub: 'admin@test.com', isSuperAdmin: true },
      error: null,
    })

    const res = await handler(makeEvent({ orgId: 'org1' }))
    expect(res.statusCode).toBe(400)
    expect(JSON.parse(res.body).error).toContain('scriptId')
  })

  it('returns 400 for missing orgId', async () => {
    requireSuperAdmin.mockReturnValue({
      user: { sub: 'admin@test.com', isSuperAdmin: true },
      error: null,
    })

    const res = await handler(makeEvent({ scriptId: 'dedup-accounts' }))
    expect(res.statusCode).toBe(400)
    expect(JSON.parse(res.body).error).toContain('orgId')
  })

  it('returns 400 for unknown scriptId', async () => {
    requireSuperAdmin.mockReturnValue({
      user: { sub: 'admin@test.com', isSuperAdmin: true },
      error: null,
    })

    const res = await handler(makeEvent({ scriptId: 'unknown-script', orgId: 'org1' }))
    expect(res.statusCode).toBe(400)
    expect(JSON.parse(res.body).error).toContain('Unknown script')
  })

  it('calls dedup script and returns results', async () => {
    requireSuperAdmin.mockReturnValue({
      user: { sub: 'admin@test.com', isSuperAdmin: true },
      error: null,
    })

    const mockResults = {
      duplicateAccountsMerged: 2,
      duplicateTransactionsRemoved: 5,
      statementsRebuilt: 1,
      indexEntriesCleaned: 0,
      details: ['Merged savings "Checking"'],
    }
    runDedupAccounts.mockResolvedValue(mockResults)

    const res = await handler(makeEvent({
      scriptId: 'dedup-accounts',
      orgId: 'org1',
      dryRun: false,
    }))

    expect(res.statusCode).toBe(200)
    const body = JSON.parse(res.body)
    expect(body.scriptId).toBe('dedup-accounts')
    expect(body.orgId).toBe('org1')
    expect(body.dryRun).toBe(false)
    expect(body.results.duplicateAccountsMerged).toBe(2)
    expect(body.results.duplicateTransactionsRemoved).toBe(5)
    expect(runDedupAccounts).toHaveBeenCalledWith('org1', false, expect.any(Object))
  })

  it('defaults dryRun to true', async () => {
    requireSuperAdmin.mockReturnValue({
      user: { sub: 'admin@test.com', isSuperAdmin: true },
      error: null,
    })

    runDedupAccounts.mockResolvedValue({
      duplicateAccountsMerged: 0,
      duplicateTransactionsRemoved: 0,
      statementsRebuilt: 0,
      indexEntriesCleaned: 0,
      details: [],
    })

    const res = await handler(makeEvent({
      scriptId: 'dedup-accounts',
      orgId: 'org1',
    }))

    expect(res.statusCode).toBe(200)
    const body = JSON.parse(res.body)
    expect(body.dryRun).toBe(true)
    expect(runDedupAccounts).toHaveBeenCalledWith('org1', true, expect.any(Object))
  })
})
