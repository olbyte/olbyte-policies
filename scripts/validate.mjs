import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const SEMVER_RE = /^\d+\.\d+\.\d+$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const LOCALE_RE = /^[a-z]{2}-[A-Z]{2}$/

const errors = []

function fail(msg) {
  errors.push(msg)
}

function readJson(relPath) {
  const full = path.join(ROOT, relPath)
  if (!fs.existsSync(full)) {
    fail(`Missing file: ${relPath}`)
    return null
  }
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'))
  } catch (err) {
    fail(`Invalid JSON in ${relPath}: ${err.message}`)
    return null
  }
}

const manifest = readJson('manifest.json')
if (manifest) {
  if (manifest.schemaVersion !== 1) fail('manifest.schemaVersion must be 1')
  if (!Array.isArray(manifest.supportedLocales) || manifest.supportedLocales.length === 0) {
    fail('manifest.supportedLocales must be a non-empty array')
  }
  if (!manifest.organization?.email || !manifest.organization?.udyamRegistration) {
    fail('manifest.organization must include email and udyamRegistration')
  }
  if (!manifest.documents || typeof manifest.documents !== 'object') {
    fail('manifest.documents must be an object')
  } else {
    for (const [docId, meta] of Object.entries(manifest.documents)) {
      if (!SEMVER_RE.test(meta.version || '')) fail(`${docId}: invalid semver version "${meta.version}"`)
      if (!DATE_RE.test(meta.effectiveDate || '')) fail(`${docId}: invalid effectiveDate "${meta.effectiveDate}"`)
      if (!['core', 'product'].includes(meta.scope)) fail(`${docId}: scope must be "core" or "product"`)
      if (!Array.isArray(meta.appliesTo) || meta.appliesTo.length === 0) {
        fail(`${docId}: appliesTo must be a non-empty array`)
      }
      if (typeof meta.materialChange !== 'boolean') fail(`${docId}: materialChange must be boolean`)
      if (typeof meta.requiresReaccept !== 'boolean') fail(`${docId}: requiresReaccept must be boolean`)
      if (!meta.summary || typeof meta.summary !== 'string') fail(`${docId}: summary is required`)

      const sectionIdsByLocale = {}
      for (const locale of manifest.supportedLocales || []) {
        const docPath = meta.locales?.[locale]
        if (!docPath) {
          fail(`${docId}: missing locale "${locale}" in manifest.json`)
          continue
        }
        const rel = docPath.replace(/^\//, '')
        const doc = readJson(rel)
        if (!doc) continue

        if (doc.id !== docId) fail(`${rel}: id "${doc.id}" does not match manifest key "${docId}"`)
        if (doc.version !== meta.version) fail(`${rel}: version "${doc.version}" !== manifest "${meta.version}"`)
        if (doc.effectiveDate !== meta.effectiveDate) {
          fail(`${rel}: effectiveDate "${doc.effectiveDate}" !== manifest "${meta.effectiveDate}"`)
        }
        if (!LOCALE_RE.test(doc.locale || '')) fail(`${rel}: invalid locale "${doc.locale}"`)
        if (!doc.title) fail(`${rel}: missing title`)
        if (!doc.summaryOfChanges) fail(`${rel}: missing summaryOfChanges`)
        if (!Array.isArray(doc.sections) || doc.sections.length === 0) {
          fail(`${rel}: sections must be a non-empty array`)
        } else {
          doc.sections.forEach((sec, idx) => {
            if (!sec.id) fail(`${rel}: sections[${idx}] missing id`)
            if (!sec.heading) fail(`${rel}: sections[${idx}] missing heading`)
            if (!Array.isArray(sec.paragraphs)) fail(`${rel}: sections[${idx}] paragraphs must be an array`)
          })
          sectionIdsByLocale[locale] = doc.sections.map((sec) => sec.id)
        }
      }

      const defaultLocale = manifest.defaultLocale || 'en'
      const baseline = sectionIdsByLocale[defaultLocale]
      if (baseline) {
        const baselineKey = baseline.join(',')
        for (const [locale, ids] of Object.entries(sectionIdsByLocale)) {
          if (locale === defaultLocale) continue
          if (ids.join(',') !== baselineKey) {
            fail(`${docId} (${locale}): section IDs [${ids.join(', ')}] do not match ${defaultLocale} [${baseline.join(', ')}]`)
          }
        }
      }
    }
  }
}

if (errors.length > 0) {
  console.error(`Validation failed with ${errors.length} error(s):`)
  for (const e of errors) console.error(`  - ${e}`)
  process.exit(1)
}

const docCount = Object.keys(manifest.documents).length
const localeCount = manifest.supportedLocales.length
console.log(`OK: Validated ${docCount} policy documents across ${localeCount} locales (${docCount * localeCount} JSON files).`)
