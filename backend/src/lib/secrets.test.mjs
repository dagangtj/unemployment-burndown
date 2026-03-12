import { getSecret, clearSecretCache, _setClient } from './secrets.mjs'

beforeEach(() => {
  clearSecretCache()
  _setClient(null)
})

describe('getSecret', () => {
  it('falls back to process.env when SECRETS_ARN is not set', async () => {
    delete process.env.SECRETS_ARN
    process.env.JWT_SECRET = 'env-jwt-secret'

    const result = await getSecret('JWT_SECRET')
    expect(result).toBe('env-jwt-secret')

    delete process.env.JWT_SECRET
  })

  it('returns empty string for missing env var in fallback mode', async () => {
    delete process.env.SECRETS_ARN
    delete process.env.MISSING_KEY

    const result = await getSecret('MISSING_KEY')
    expect(result).toBe('')
  })

  it('fetches secrets from Secrets Manager when SECRETS_ARN is set', async () => {
    process.env.SECRETS_ARN = 'arn:aws:secretsmanager:us-west-1:123456789:secret:test'

    const mockClient = {
      send: vi.fn().mockResolvedValue({
        SecretString: JSON.stringify({
          JWT_SECRET: 'sm-jwt-secret',
          PLAID_CLIENT_ID: 'sm-plaid-id',
        }),
      }),
    }
    _setClient(mockClient)

    const result = await getSecret('JWT_SECRET')
    expect(result).toBe('sm-jwt-secret')
    expect(mockClient.send).toHaveBeenCalledTimes(1)

    delete process.env.SECRETS_ARN
  })

  it('caches secrets and does not call Secrets Manager again', async () => {
    process.env.SECRETS_ARN = 'arn:aws:secretsmanager:us-west-1:123456789:secret:test'

    const mockClient = {
      send: vi.fn().mockResolvedValue({
        SecretString: JSON.stringify({
          JWT_SECRET: 'cached-secret',
          PLAID_CLIENT_ID: 'cached-plaid',
        }),
      }),
    }
    _setClient(mockClient)

    await getSecret('JWT_SECRET')
    await getSecret('PLAID_CLIENT_ID')

    // Should only have called send once (cached)
    expect(mockClient.send).toHaveBeenCalledTimes(1)

    delete process.env.SECRETS_ARN
  })

  it('returns empty string for missing key in Secrets Manager bundle', async () => {
    process.env.SECRETS_ARN = 'arn:aws:secretsmanager:us-west-1:123456789:secret:test'

    const mockClient = {
      send: vi.fn().mockResolvedValue({
        SecretString: JSON.stringify({ JWT_SECRET: 'present' }),
      }),
    }
    _setClient(mockClient)

    const result = await getSecret('NONEXISTENT_KEY')
    expect(result).toBe('')

    delete process.env.SECRETS_ARN
  })

  it('re-fetches after cache is cleared', async () => {
    process.env.SECRETS_ARN = 'arn:aws:secretsmanager:us-west-1:123456789:secret:test'

    const mockClient = {
      send: vi.fn().mockResolvedValue({
        SecretString: JSON.stringify({ JWT_SECRET: 'refreshed' }),
      }),
    }
    _setClient(mockClient)

    await getSecret('JWT_SECRET')
    clearSecretCache()
    await getSecret('JWT_SECRET')

    expect(mockClient.send).toHaveBeenCalledTimes(2)

    delete process.env.SECRETS_ARN
  })
})
