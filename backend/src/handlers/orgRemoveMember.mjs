import { requireOrg } from '../lib/auth.mjs'
import { getMember, removeMember } from '../lib/orgMembers.mjs'
import { updateUserOrg } from '../lib/users.mjs'
import { ok, err } from '../lib/response.mjs'
import { createRequestLogger, createAuditLogger } from '../lib/logger.mjs'

/**
 * DELETE /api/org/members/{userId}
 * Headers: Authorization: Bearer <token>
 *
 * Removes a member from the household. Only owners can remove members.
 * Cannot remove yourself or another owner.
 */
export async function handler(event) {
  try {
    const { user: tokenUser, error: authErr } = await requireOrg(event)
    if (authErr) return err(authErr.statusCode, authErr.message)

    if (tokenUser.orgRole !== 'owner') {
      return err(403, 'Only household owners can remove members')
    }

    const targetUserId = event.pathParameters?.userId
    if (!targetUserId) return err(400, 'User ID is required')

    if (targetUserId === tokenUser.sub) {
      return err(400, 'You cannot remove yourself from the household')
    }

    const targetMember = await getMember(tokenUser.orgId, targetUserId)
    if (!targetMember) return err(404, 'Member not found')

    if (targetMember.role === 'owner') {
      return err(403, 'Cannot remove the household owner')
    }

    await removeMember(tokenUser.orgId, targetUserId)
    await updateUserOrg(targetUserId, null, null)

    const audit = createAuditLogger('orgRemoveMember', event)
    audit.info({ targetUserId, orgId: tokenUser.orgId }, 'member removed from org')

    return ok({ message: 'Member removed' })
  } catch (error) {
    const log = createRequestLogger('orgRemoveMember', event)
    log.error({ err: error }, 'org remove member failed')
    return err(500, 'Failed to remove member')
  }
}
