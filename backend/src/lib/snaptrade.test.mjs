import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { isSnapTradeConfigured } from './snaptrade.mjs'

describe('isSnapTradeConfigured', () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    delete process.env.SECRETS_ARN
  })

  afterEach(() => {
    process.env = { ...originalEnv }
  })

  it('returns true when both env vars are set', async () => {
    process.env.SNAPTRADE_CLIENT_ID = 'test-client-id'
    process.env.SNAPTRADE_API_SECRET = 'test-api-secret'
    expect(await isSnapTradeConfigured()).toBe(true)
  })

  it('returns false when SNAPTRADE_CLIENT_ID is missing', async () => {
    delete process.env.SNAPTRADE_CLIENT_ID
    process.env.SNAPTRADE_API_SECRET = 'test-api-secret'
    expect(await isSnapTradeConfigured()).toBe(false)
  })

  it('returns false when SNAPTRADE_API_SECRET is missing', async () => {
    process.env.SNAPTRADE_CLIENT_ID = 'test-client-id'
    delete process.env.SNAPTRADE_API_SECRET
    expect(await isSnapTradeConfigured()).toBe(false)
  })

  it('returns false when both env vars are missing', async () => {
    delete process.env.SNAPTRADE_CLIENT_ID
    delete process.env.SNAPTRADE_API_SECRET
    expect(await isSnapTradeConfigured()).toBe(false)
  })

  it('returns false when env vars are empty strings', async () => {
    process.env.SNAPTRADE_CLIENT_ID = ''
    process.env.SNAPTRADE_API_SECRET = ''
    expect(await isSnapTradeConfigured()).toBe(false)
  })
})
