import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager'

const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes

let _cache = null
let _cacheExpiry = 0
let _client = null

/**
 * Returns a single secret value by key name.
 *
 * When SECRETS_ARN is set, fetches secrets from AWS Secrets Manager (cached
 * in-memory for 5 minutes). Otherwise falls back to process.env for local dev.
 *
 * Secret keys match existing env var names:
 *   JWT_SECRET, PLAID_CLIENT_ID, PLAID_SECRET, PLAID_ENCRYPTION_KEY,
 *   SNAPTRADE_CLIENT_ID, SNAPTRADE_API_SECRET, SENDGRID_API_KEY
 */
export async function getSecret(name) {
  const secretsArn = process.env.SECRETS_ARN
  if (!secretsArn) {
    // Local dev fallback — read from env vars
    return process.env[name] || ''
  }

  const bundle = await getSecretBundle(secretsArn)
  return bundle[name] || ''
}

/**
 * Fetches and caches the full secret bundle from Secrets Manager.
 */
async function getSecretBundle(secretsArn) {
  const now = Date.now()
  if (_cache && now < _cacheExpiry) {
    return _cache
  }

  if (!_client) {
    _client = new SecretsManagerClient()
  }

  const resp = await _client.send(
    new GetSecretValueCommand({ SecretId: secretsArn })
  )

  _cache = JSON.parse(resp.SecretString)
  _cacheExpiry = now + CACHE_TTL_MS
  return _cache
}

/**
 * Clears the in-memory secret cache (useful for testing or rotation).
 */
export function clearSecretCache() {
  _cache = null
  _cacheExpiry = 0
}

/** @internal — exposed for testing only */
export function _setClient(client) {
  _client = client
}
