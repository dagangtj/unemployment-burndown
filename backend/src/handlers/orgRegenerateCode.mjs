import { requireOrg } from '../lib/auth.mjs'
import { regenerateJoinCode } from '../lib/orgs.mjs'
import { ok, err } from '../lib/response.mjs'
import { createRequestLogger } from '../lib/logger.mjs'

/**
 * POST /api/org/regenerate-code
 * Headers: Authorization: Bearer <token>
 *
 * Regenerates the join code for the org. Owner only.
 */
export async function handler(event) {
  try {
    const { user: tokenUser, error: authErr } = await requireOrg(event)
    if (authErr) return err(authErr.statusCode, authErr.message)

    if (tokenUser.orgRole !== 'owner') {
      return err(403, 'Only the organization owner can regenerate the join code')
    }

    const newCode = await regenerateJoinCode(tokenUser.orgId)

    return ok({ joinCode: newCode })
  } catch (error) {
    const log = createRequestLogger('orgRegenerateCode', event)
    log.error({ err: error }, 'failed to regenerate join code')
    return err(500, 'Failed to regenerate join code')
  }
}
