# olbyte-policies

Centralized, versioned legal policies for **Olbyte™** — served as static JSON for websites (`olbyte.com`, `rateli.olbyte.com`) and mobile apps, with automated CI/CD webhook alerts when policy versions change.

## Architecture

Follows a **hybrid centralized model**:

- **`core/`** — Single Terms of Service, Privacy Policy, and Cookie Policy shared across all Olbyte products.
- **`products/<name>/`** — Short product-specific addenda only for rules unique to that product (for example, Rateli's 15-day trial, Google Play billing, and AI Assistant Beta).
- **`manifest.json`** — Tiny index of current versions, effective dates, change flags (`materialChange`, `requiresReaccept`), and locale paths (`en`, `hi`, `bn`).

## How Web & Mobile Apps Consume It

1. Bundle the current JSON files inside your mobile app as an offline fallback.
2. On startup (or periodically), fetch `https://policies.olbyte.com/manifest.json`.
3. Compare each document's `version` against the user's cached/accepted version.
4. Only download the updated locale JSON if the version changed.

## Updating a Policy

1. Edit the document JSON files across `en`, `hi`, and `bn`.
2. Bump `version` (semver, e.g., `1.0.0` → `1.1.0`) and update `effectiveDate` and `summaryOfChanges` in **both** the JSON files and `manifest.json`.
3. Set `materialChange: true` (and `requiresReaccept: true` if users must explicitly re-accept) for meaningful legal updates. Leave both `false` for minor typo fixes.
4. Open a PR — `validate.yml` verifies schema integrity and version consistency.
5. On merge, `publish-and-notify.yml` detects version bumps and sends HMAC-SHA256 signed webhook alerts to configured product backends.

## CI/CD Secrets & Variables

| Name | Type | Description |
|------|------|-------------|
| `POLICIES_BASE_URL` | Variable | Public base URL (default: `https://policies.olbyte.com`) |
| `LEGAL_WEBHOOK_ENDPOINTS` | Secret | JSON map of product webhook URLs, e.g. `{"rateli":"https://api.rateli.olbyte.com/webhooks/policies"}` |
| `LEGAL_WEBHOOK_SECRET` | Secret | Shared HMAC-SHA256 secret used for `X-Olbyte-Signature` |

## Webhook Payload

```json
{
  "event": "policy.updated",
  "timestamp": "2026-12-29T00:00:00.000Z",
  "organization": "Olbyte™",
  "manifestUrl": "https://policies.olbyte.com/manifest.json",
  "change": {
    "documentId": "core/terms",
    "previousVersion": "1.0.0",
    "version": "1.1.0",
    "effectiveDate": "2027-01-15",
    "scope": "core",
    "appliesTo": ["all"],
    "materialChange": true,
    "requiresReaccept": true,
    "summary": "Clarified account deletion timeline.",
    "urls": {
      "en": "https://policies.olbyte.com/core/terms/en.json",
      "hi": "https://policies.olbyte.com/core/terms/hi.json",
      "bn": "https://policies.olbyte.com/core/terms/bn.json"
    }
  }
}
```

Verify the `X-Olbyte-Signature` header (`sha256=<hex>`) against the raw request body using `LEGAL_WEBHOOK_SECRET` before dispatching in-app banners, push notifications, or emails to users.

## Local Scripts

```bash
npm run validate      # Validate manifest.json and all locale JSON files
npm run notify:dry    # Dry-run webhook diff against HEAD~1
```
