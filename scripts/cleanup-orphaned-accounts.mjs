#!/usr/bin/env node
/**
 * One-time cleanup: remove orphaned accounts from an org's data.json in S3.
 *
 * These accounts appear in the UI but return 404 on delete because they
 * no longer exist (or never existed) in the S3 data blob with matching IDs.
 *
 * Usage:
 *   node scripts/cleanup-orphaned-accounts.mjs --org-id <ORG_ID>              # dry-run
 *   node scripts/cleanup-orphaned-accounts.mjs --org-id <ORG_ID> --confirm    # execute
 *
 * Requires AWS credentials in .env (or AWS_PROFILE / ambient credentials).
 */
import { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { writeFileSync } from 'fs'
import dotenv from 'dotenv'

const __dirname = dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: resolve(__dirname, '..', '.env') })

const args = process.argv.slice(2)
function flag(name) { return args.includes(`--${name}`) }
function opt(name) {
  const idx = args.indexOf(`--${name}`)
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : null
}

const ORG_ID = opt('org-id') || opt('org')
const BUCKET = opt('bucket') || process.env.S3_BUCKET || 'rag-consulting-burndown'
const REGION = opt('region') || process.env.AWS_REGION || process.env.S3_REGION || 'us-west-1'
const CONFIRM = flag('confirm')

if (!ORG_ID) {
  console.error('Usage: node scripts/cleanup-orphaned-accounts.mjs --org-id <ORG_ID> [--confirm]')
  process.exit(1)
}

// ── Accounts to remove ──────────────────────────────────────────────
const ORPHANED_ACCOUNTS = [
  { id: 1772666931486.1594, type: 'credit' },
  { id: 1772667004524.0505, type: 'credit' },
  { id: 1772666692273.9526, type: 'savings' },
  { id: 1772666692273.882,  type: 'savings' },
]

const ORPHANED_IDS = new Set(ORPHANED_ACCOUNTS.map(a => String(a.id)))

// ── S3 helpers ──────────────────────────────────────────────────────
const s3 = new S3Client({ region: REGION })

async function s3Get(key) {
  try {
    const res = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }))
    const body = await res.Body.transformToString()
    return JSON.parse(body)
  } catch (e) {
    if (e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404) return null
    throw e
  }
}

async function s3Put(key, data) {
  await s3.send(new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Body: JSON.stringify(data),
    ContentType: 'application/json',
  }))
}

async function s3Delete(key) {
  await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }))
}

// ── Main ────────────────────────────────────────────────────────────
async function main() {
  console.log(`\n${'='.repeat(60)}`)
  console.log(`  Orphaned Account Cleanup`)
  console.log(`  Org:    ${ORG_ID}`)
  console.log(`  Bucket: ${BUCKET}`)
  console.log(`  Mode:   ${CONFIRM ? '🔴 EXECUTE' : '🟡 DRY RUN'}`)
  console.log(`${'='.repeat(60)}\n`)

  // 1. Fetch data.json
  const dataKey = `orgs/${ORG_ID}/data.json`
  console.log(`Fetching ${dataKey} ...`)
  const data = await s3Get(dataKey)
  if (!data) {
    console.error(`❌ No data.json found at ${dataKey}`)
    process.exit(1)
  }

  const state = data.state
  if (!state) {
    console.error('❌ data.json has no .state property')
    process.exit(1)
  }

  // 2. Backup locally
  const backupPath = resolve(__dirname, `backup-data-${ORG_ID}-${Date.now()}.json`)
  writeFileSync(backupPath, JSON.stringify(data, null, 2))
  console.log(`📦 Backup saved to ${backupPath}\n`)

  // 3. Find & remove orphaned savings accounts
  const savingsBefore = (state.savingsAccounts || []).length
  const removedSavings = []
  state.savingsAccounts = (state.savingsAccounts || []).filter(a => {
    if (ORPHANED_IDS.has(String(a.id))) {
      removedSavings.push(a)
      return false
    }
    return true
  })
  console.log(`Savings accounts: ${savingsBefore} → ${state.savingsAccounts.length}`)
  for (const a of removedSavings) {
    console.log(`  ✂️  Removed: id=${a.id} name="${a.name}" plaidAccountId=${a.plaidAccountId || 'none'}`)
  }

  // 4. Find & remove orphaned credit cards
  const creditBefore = (state.creditCards || []).length
  const removedCredit = []
  state.creditCards = (state.creditCards || []).filter(a => {
    if (ORPHANED_IDS.has(String(a.id))) {
      removedCredit.push(a)
      return false
    }
    return true
  })
  console.log(`Credit cards:     ${creditBefore} → ${state.creditCards.length}`)
  for (const a of removedCredit) {
    console.log(`  ✂️  Removed: id=${a.id} name="${a.name}" plaidAccountId=${a.plaidAccountId || 'none'}`)
  }

  const allRemoved = [...removedSavings, ...removedCredit]
  if (allRemoved.length === 0) {
    console.log('\n⚠️  No matching orphaned accounts found in data.json.')
    console.log('   They may only exist in localStorage on the client.')
    process.exit(0)
  }

  // 5. Clean up accountCustomizations
  const customizations = state.accountCustomizations || {}
  let customizationsRemoved = 0
  for (const id of ORPHANED_IDS) {
    if (customizations[id]) {
      console.log(`  🧹 Removing accountCustomizations[${id}]`)
      delete customizations[id]
      customizationsRemoved++
    }
  }
  if (customizationsRemoved === 0) {
    console.log(`  (no accountCustomizations to clean up)`)
  }

  // 6. Clean up statements
  const plaidAccountIds = allRemoved
    .map(a => a.plaidAccountId)
    .filter(Boolean)

  let statementsRemoved = 0
  let statementFilesToDelete = []

  if (plaidAccountIds.length > 0) {
    const indexKey = `orgs/${ORG_ID}/statements/index.json`
    console.log(`\nFetching ${indexKey} ...`)
    const index = await s3Get(indexKey)

    if (index && index.statements) {
      const prefixes = plaidAccountIds.map(pid => `plaid_${pid}_`)
      const before = index.statements.length

      const toRemove = index.statements.filter(s =>
        prefixes.some(p => s.id?.startsWith(p))
      )
      statementFilesToDelete = toRemove.map(s => `orgs/${ORG_ID}/statements/${s.id}.json`)

      index.statements = index.statements.filter(s =>
        !prefixes.some(p => s.id?.startsWith(p))
      )
      statementsRemoved = before - index.statements.length
      console.log(`Statements index: ${before} → ${index.statements.length} (removing ${statementsRemoved})`)

      for (const s of toRemove) {
        console.log(`  ✂️  Statement: ${s.id}`)
      }

      if (CONFIRM && statementsRemoved > 0) {
        // Delete statement files from S3
        for (const key of statementFilesToDelete) {
          console.log(`  🗑️  Deleting S3: ${key}`)
          await s3Delete(key)
        }
        // Update index
        index.lastUpdated = new Date().toISOString()
        await s3Put(indexKey, index)
        console.log(`  ✅ Updated ${indexKey}`)
      }
    } else {
      console.log('  (no statements index found)')
    }
  } else {
    console.log('\n  (no plaidAccountIds on removed accounts — skipping statements)')
  }

  // 7. Write updated data.json
  if (CONFIRM) {
    data.savedAt = new Date().toISOString()
    await s3Put(dataKey, data)
    console.log(`\n✅ Updated ${dataKey}`)
  }

  // Summary
  console.log(`\n${'─'.repeat(60)}`)
  console.log(`  Summary:`)
  console.log(`    Accounts removed:        ${allRemoved.length}`)
  console.log(`    Customizations removed:  ${customizationsRemoved}`)
  console.log(`    Statements removed:      ${statementsRemoved}`)
  console.log(`    Statement files deleted: ${statementFilesToDelete.length}`)
  console.log(`${'─'.repeat(60)}`)

  if (!CONFIRM) {
    console.log('\n🟡 DRY RUN — no changes written. Run with --confirm to execute.\n')
  } else {
    console.log('\n🟢 Cleanup complete! Refresh the app to verify.\n')
  }
}

main().catch(err => {
  console.error('💥 Fatal error:', err)
  process.exit(1)
})
