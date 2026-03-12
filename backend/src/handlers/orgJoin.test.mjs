import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../lib/auth.mjs', () => ({
  requireAuth: vi.fn(),
  signToken: vi.fn(() => 'jwt-token'),
}))
vi.mock('../lib/users.mjs', () => ({
  getUser: vi.fn(),
  updateUserOrg: vi.fn(),
}))
vi.mock('../lib/orgs.mjs', () => ({
  getOrgByJoinCode: vi.fn(),
}))
vi.mock('../lib/orgMembers.mjs', () => ({
  addMember: vi.fn(),
  getMember: vi.fn(),
}))
vi.mock('../lib/s3.mjs', () => ({
  readDataJson: vi.fn(),
  writeDataJson: vi.fn(),
}))
vi.mock('../lib/response.mjs', async () => {
  const actual = await vi.importActual('../lib/response.mjs')
  return actual
})
vi.mock('../lib/logger.mjs', () => ({
  createRequestLogger: vi.fn(() => ({ error: vi.fn(), info: vi.fn() })),
  createAuditLogger: vi.fn(() => ({ info: vi.fn(), warn: vi.fn() })),
}))
vi.mock('../lib/rateLimit.mjs', () => ({
  checkRateLimit: vi.fn(),
  getClientIp: vi.fn(() => '1.2.3.4'),
}))

process.env.ALLOWED_ORIGIN = 'https://test.app'

const { handler } = await import('./orgJoin.mjs')
const { requireAuth } = await import('../lib/auth.mjs')
const { getUser } = await import('../lib/users.mjs')
const { getOrgByJoinCode } = await import('../lib/orgs.mjs')
const { getMember } = await import('../lib/orgMembers.mjs')
const { readDataJson } = await import('../lib/s3.mjs')
const { checkRateLimit } = await import('../lib/rateLimit.mjs')

function makeEvent(body = {}) {
  return {
    body: JSON.stringify(body),
    headers: { Authorization: 'Bearer test-token' },
    requestContext: { identity: { sourceIp: '1.2.3.4' } },
  }
}

const mockUser = { userId: 'user_123', email: 'test@example.com', mfaEnabled: false }
const mockOrg = { orgId: 'org_abc', name: 'Test Household', joinCode: 'AABBCCDD' }

describe('orgJoin handler', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    checkRateLimit.mockResolvedValue({ allowed: true, current: 1 })
    requireAuth.mockReturnValue({ user: { sub: 'user_123', mfaVerified: false } })
    getUser.mockResolvedValue({ ...mockUser })
    getOrgByJoinCode.mockResolvedValue(mockOrg)
    getMember.mockResolvedValue(null)
    readDataJson.mockResolvedValue({ state: { people: [{ id: 1, name: 'owner' }] }, savedAt: '2025-01-01' })
  })

  it('returns 429 when rate limited', async () => {
    checkRateLimit.mockResolvedValue({ allowed: false, retryAfter: 45, current: 6 })

    const res = await handler(makeEvent({ joinCode: 'AABBCCDD' }))

    expect(res.statusCode).toBe(429)
    expect(res.headers['Retry-After']).toBe('45')
  })

  it('calls rate limiter with org-join scope and 5 max requests', async () => {
    await handler(makeEvent({ joinCode: 'AABBCCDD' }))

    expect(checkRateLimit).toHaveBeenCalledWith({
      scope: 'org-join',
      key: '1.2.3.4',
      maxRequests: 5,
      windowMs: 60_000,
      event: expect.any(Object),
    })
  })

  it('returns 400 when join code is missing', async () => {
    const res = await handler(makeEvent({}))
    expect(res.statusCode).toBe(400)
  })

  it('returns 404 when join code is invalid', async () => {
    getOrgByJoinCode.mockResolvedValue(null)

    const res = await handler(makeEvent({ joinCode: 'INVALID' }))
    expect(res.statusCode).toBe(404)
  })

  it('returns 409 when user already has an org', async () => {
    getUser.mockResolvedValue({ ...mockUser, orgId: 'org_existing' })

    const res = await handler(makeEvent({ joinCode: 'AABBCCDD' }))
    expect(res.statusCode).toBe(409)
  })

  it('returns 409 when user is already a member', async () => {
    getMember.mockResolvedValue({ userId: 'user_123', role: 'member' })

    const res = await handler(makeEvent({ joinCode: 'AABBCCDD' }))
    expect(res.statusCode).toBe(409)
  })

  it('successfully joins org and returns token', async () => {
    const res = await handler(makeEvent({ joinCode: 'AABBCCDD' }))

    expect(res.statusCode).toBe(200)
    const body = JSON.parse(res.body)
    expect(body.token).toBe('jwt-token')
    expect(body.org.orgId).toBe('org_abc')
    expect(body.user.orgRole).toBe('member')
  })

  it('normalizes join code to uppercase', async () => {
    await handler(makeEvent({ joinCode: 'aabbccdd' }))

    expect(getOrgByJoinCode).toHaveBeenCalledWith('AABBCCDD')
  })
})
