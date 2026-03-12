import { requireOrg } from '../lib/auth.mjs'
import { updateOrgName } from '../lib/orgs.mjs'
import { ok, err } from '../lib/response.mjs'
import { createRequestLogger } from '../lib/logger.mjs'

/**
 * PATCH /api/org
 * Headers: Authorization: Bearer <token>
 * Body: { name: string }
 *
 * Updates the organization friendly name. Owner only.
 */
export async function handler(event) {
  try {
    const { user: tokenUser, error: authErr } = requireOrg(event)
    if (authErr) return err(authErr.statusCode, authErr.message)

    if (tokenUser.orgRole !== 'owner') {
      return err(403, 'Only the organization owner can rename the household')
    }

    const body = typeof event.body === 'string' ? JSON.parse(event.body) : event.body || {}
    const name = (body.name || '').trim()

    if (!name) return err(400, 'Organization name is required')
    if (name.length > 100) return err(400, 'Organization name must be 100 characters or fewer')

    await updateOrgName(tokenUser.orgId, name)

    return ok({ name })
  } catch (error) {
    const log = createRequestLogger('orgUpdateName', event)
    log.error({ err: error }, 'failed to update org name')
    return err(500, 'Failed to update organization name')
  }
}
