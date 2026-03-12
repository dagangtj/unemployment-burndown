import { requireSuperAdmin } from '../lib/auth.mjs'
import {
  readDataJson, writeDataJson,
  readStatementIndex, writeStatementIndex,
  readStatement, writeStatement, deleteStatement,
} from '../lib/s3.mjs'
import { ok, err } from '../lib/response.mjs'
import { createRequestLogger, createAuditLogger } from '../lib/logger.mjs'
import { runDedupAccounts } from '../lib/dedupScript.mjs'

const AVAILABLE_SCRIPTS = {
  'dedup-accounts': {
    name: 'Account & Transaction Dedup',
    run: runDedupAccounts,
  },
}

/**
 * POST /api/admin/run-script
 *
 * Superadmin-only: execute a maintenance script against an org's data.
 *
 * Body: { scriptId, orgId, dryRun? }
 */
export async function handler(event) {
  try {
    const { user, error: authErr } = await requireSuperAdmin(event)
    if (authErr) return err(authErr.statusCode, authErr.message)

    const body = JSON.parse(event.body || '{}')
    const { scriptId, orgId, dryRun = true } = body

    if (!scriptId) return err(400, 'scriptId is required')
    if (!orgId) return err(400, 'orgId is required')

    const script = AVAILABLE_SCRIPTS[scriptId]
    if (!script) {
      return err(400, `Unknown script: ${scriptId}. Available: ${Object.keys(AVAILABLE_SCRIPTS).join(', ')}`)
    }

    const audit = createAuditLogger('admin:runScript', event)
    audit.warn(
      { adminUserId: user.sub, scriptId, orgId, dryRun },
      `superadmin ${dryRun ? 'previewed' : 'executed'} script "${scriptId}" on org ${orgId}`
    )

    const s3Ops = {
      readDataJson,
      writeDataJson,
      readStatementIndex,
      writeStatementIndex,
      readStatement,
      writeStatement,
      deleteStatement,
    }

    const results = await script.run(orgId, dryRun, s3Ops)

    return ok({
      scriptId,
      orgId,
      dryRun,
      results,
    })
  } catch (error) {
    const log = createRequestLogger('adminRunScript', event)
    log.error({ err: error }, 'admin run-script failed')
    return err(500, 'An internal error occurred')
  }
}
