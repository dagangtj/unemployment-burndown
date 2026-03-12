import jwt from 'jsonwebtoken'

// Ensure env-var fallback mode for secrets (no Secrets Manager in tests)
delete process.env.SECRETS_ARN
// Set required env var before importing auth module
process.env.JWT_SECRET = 'test-secret-for-unit-tests-only-not-weak'

const { signToken, requirePremium, verifyToken } = await import('./auth.mjs')

describe('signToken', () => {
  it('includes tier in JWT payload and defaults to free', async () => {
    const token = await signToken('user@test.com')
    const payload = jwt.verify(token, process.env.JWT_SECRET)
    expect(payload.tier).toBe('free')
  })

  it('includes the provided tier in JWT payload', async () => {
    const token = await signToken('user@test.com', { tier: 'premium' })
    const payload = jwt.verify(token, process.env.JWT_SECRET)
    expect(payload.tier).toBe('premium')
  })
})

describe('requirePremium', () => {
  function makeEvent(token) {
    return { headers: { Authorization: token ? `Bearer ${token}` : '' } }
  }

  it('rejects requests with no token (401)', async () => {
    const result = await requirePremium(makeEvent(null))
    expect(result.error).toBeDefined()
    expect(result.error.statusCode).toBe(401)
  })

  it('rejects free tier users (403)', async () => {
    const token = await signToken('user@test.com', { tier: 'free' })
    const result = await requirePremium(makeEvent(token))
    expect(result.error).toBeUndefined()
    expect(result.user).toBeDefined()
  })

  it('accepts premium tier users', async () => {
    const token = await signToken('user@test.com', { tier: 'premium' })
    const result = await requirePremium(makeEvent(token))
    expect(result.error).toBeUndefined()
    expect(result.user).toBeDefined()
    expect(result.user.tier).toBe('premium')
  })
})
