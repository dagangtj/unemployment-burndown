import Snaptrade from 'snaptrade-typescript-sdk'
import { checkBudget, incrementCallCount, SnapTradeBudgetExceededError } from './snaptradeBudget.mjs'
import { getSecret } from './secrets.mjs'

let _client = null

/**
 * Returns true if the SnapTrade secrets are configured.
 */
export async function isSnapTradeConfigured() {
  const [clientId, apiSecret] = await Promise.all([
    getSecret('SNAPTRADE_CLIENT_ID'),
    getSecret('SNAPTRADE_API_SECRET'),
  ])
  return !!(clientId && apiSecret)
}

/**
 * Returns a budget-guarded SnapTrade client.
 *
 * The SnapTrade SDK uses namespaced methods (e.g. client.authentication.registerSnapTradeUser).
 * The Proxy wraps each namespace object so that every async method call:
 *   1. Checks the monthly API call budget BEFORE the call
 *   2. Increments the counter AFTER a successful call
 *   3. Throws SnapTradeBudgetExceededError if the budget is exhausted
 */
export async function getSnapTradeClient() {
  if (_client) return _client

  const [apiSecret, clientId] = await Promise.all([
    getSecret('SNAPTRADE_API_SECRET'),
    getSecret('SNAPTRADE_CLIENT_ID'),
  ])

  const rawClient = new Snaptrade({
    consumerKey: apiSecret,
    clientId: clientId,
  })

  _client = createGuardedClient(rawClient)
  return _client
}

function createGuardedClient(client) {
  return new Proxy(client, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver)

      // Wrap namespace objects (authentication, connections, accountInformation, etc.)
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        return new Proxy(value, {
          get(nsTarget, nsProp, nsReceiver) {
            const nsValue = Reflect.get(nsTarget, nsProp, nsReceiver)
            if (typeof nsValue !== 'function') return nsValue

            return async function guardedCall(...args) {
              const budget = await checkBudget()
              if (!budget.allowed) {
                throw new SnapTradeBudgetExceededError(budget)
              }

              const result = await nsValue.apply(nsTarget, args)

              await incrementCallCount()

              return result
            }
          },
        })
      }

      return value
    },
  })
}
