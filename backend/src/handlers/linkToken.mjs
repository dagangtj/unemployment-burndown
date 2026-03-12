import { createHash } from 'crypto'
import { CountryCode, Products } from 'plaid'
import { getPlaidClient } from '../lib/plaid.mjs'
import { PlaidBudgetExceededError } from '../lib/plaidBudget.mjs'
import { requireOrg } from '../lib/auth.mjs'
import { ok, err } from '../lib/response.mjs'
import { createRequestLogger } from '../lib/logger.mjs'

/**
 * POST /plaid/link-token
 *
 * Creates a short-lived link_token that the React frontend uses to open
 * Plaid Link. Uses the user's sub as the Plaid client_user_id so each
 * user has their own Plaid items.
 */
export async function handler(event) {
  try {
    const { user, error: authErr } = await requireOrg(event)
    if (authErr) return err(authErr.statusCode, authErr.message)

    const client = await getPlaidClient()

    const params = {
      user:           { client_user_id: createHash('sha256').update(user.sub).digest('hex') },
      client_name:    'Burndown Tracker',
      products:       [Products.Transactions],
      transactions:   { days_requested: 730 },
      country_codes:  [CountryCode.Us],
      language:       'en',
    }

    // Register webhook URL so Plaid pushes real-time transaction updates
    if (process.env.PLAID_WEBHOOK_URL) {
      params.webhook = process.env.PLAID_WEBHOOK_URL
    }

    const response = await client.linkTokenCreate(params)

    return ok({ link_token: response.data.link_token })
  } catch (error) {
    const log = createRequestLogger('linkToken', event)
    if (error instanceof PlaidBudgetExceededError) {
      log.warn({ err: error }, 'budget exceeded during link token creation')
      return err(429, error.message)
    }
    const plaidError = error.response?.data
    log.error({ err: error, plaidError }, 'link token creation failed')
    const detail = plaidError
      ? `Plaid error: ${plaidError.error_code} — ${plaidError.error_message}`
      : (error.message || 'An internal error occurred')
    return err(plaidError ? 400 : 500, detail)
  }
}
