import crypto from 'node:crypto'
import { execSync } from 'node:child_process'
import fs from 'node:fs'

const DRY_RUN = process.env.DRY_RUN === 'true'
const BASE_REF = process.env.BASE_REF || 'HEAD~1'
const BASE_URL = (process.env.POLICIES_BASE_URL || 'https://policies.olbyte.com').replace(/\/$/, '')
const WEBHOOK_SECRET = process.env.LEGAL_WEBHOOK_SECRET || ''

// Expected JSON map in secret LEGAL_WEBHOOK_ENDPOINTS, e.g.:
// { "all": "https://api.olbyte.com/webhooks/policies", "rateli": "https://api.rateli.olbyte.com/webhooks/policies" }
let endpoints = {}
if (process.env.LEGAL_WEBHOOK_ENDPOINTS) {
  try {
    endpoints = JSON.parse(process.env.LEGAL_WEBHOOK_ENDPOINTS)
  } catch (err) {
    console.error('Invalid JSON in LEGAL_WEBHOOK_ENDPOINTS:', err.message)
    process.exit(1)
  }
}

const current = JSON.parse(fs.readFileSync('manifest.json', 'utf8'))

let previous = null
try {
  const prevRaw = execSync(`git show ${BASE_REF}:manifest.json`, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  previous = JSON.parse(prevRaw)
} catch {
  console.log(`No previous manifest found at ${BASE_REF} — skipping alert diff.`)
  process.exit(0)
}

const changes = []
for (const [docId, meta] of Object.entries(current.documents)) {
  const prevMeta = previous.documents?.[docId]
  if (!prevMeta || prevMeta.version !== meta.version) {
    changes.push({
      documentId: docId,
      previousVersion: prevMeta?.version || null,
      version: meta.version,
      effectiveDate: meta.effectiveDate,
      scope: meta.scope,
      appliesTo: meta.appliesTo,
      materialChange: meta.materialChange,
      requiresReaccept: meta.requiresReaccept,
      summary: meta.summary,
      urls: Object.fromEntries(
        Object.entries(meta.locales).map(([locale, rel]) => [locale, `${BASE_URL}${rel}`]),
      ),
    })
  }
}

if (changes.length === 0) {
  console.log('No policy version changes detected — no alerts triggered.')
  process.exit(0)
}

console.log(`Detected ${changes.length} policy version update(s):`)
for (const change of changes) {
  console.log(`  - ${change.documentId}: ${change.previousVersion ?? 'new'} -> ${change.version} (material=${change.materialChange}, reaccept=${change.requiresReaccept})`)
}

function resolveTargets(appliesTo) {
  const urls = new Set()
  if (appliesTo.includes('all')) {
    for (const url of Object.values(endpoints)) {
      if (url) urls.add(url)
    }
  } else {
    for (const product of appliesTo) {
      if (endpoints[product]) urls.add(endpoints[product])
    }
    if (endpoints.all) urls.add(endpoints.all)
  }
  return [...urls]
}

async function sendWebhook(url, payload) {
  const body = JSON.stringify(payload)
  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': 'olbyte-policies-notifier/1.0',
    'X-Olbyte-Event': 'policy.updated',
  }
  if (WEBHOOK_SECRET) {
    const sig = crypto.createHmac('sha256', WEBHOOK_SECRET).update(body).digest('hex')
    headers['X-Olbyte-Signature'] = `sha256=${sig}`
  }

  if (DRY_RUN) {
    console.log(`[DRY_RUN] Would POST to ${url}:`, body)
    return
  }

  const res = await fetch(url, { method: 'POST', headers, body })
  if (!res.ok) {
    throw new Error(`Webhook ${url} responded with HTTP ${res.status}`)
  }
  console.log(`Sent alert webhook to ${url} (HTTP ${res.status})`)
}

let failed = false
for (const change of changes) {
  const targets = resolveTargets(change.appliesTo)
  if (targets.length === 0) {
    console.log(`No webhook endpoints configured for ${change.documentId} (appliesTo: ${change.appliesTo.join(', ')}).`)
    continue
  }

  const payload = {
    event: 'policy.updated',
    timestamp: new Date().toISOString(),
    organization: current.organization.name,
    manifestUrl: `${BASE_URL}/manifest.json`,
    change,
  }

  for (const url of targets) {
    try {
      await sendWebhook(url, payload)
    } catch (err) {
      console.error(`Failed to notify ${url}: ${err.message}`)
      failed = true
    }
  }
}

if (failed) process.exit(1)
