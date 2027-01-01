# olbyte-policies

Centralized, versioned legal policies **and** responsive static website for **Olbyte™** — served as static JSON for websites (`olbyte.com`, `rateli.olbyte.com`) and mobile apps, with automated CI/CD webhook alerts when policy versions change.

## What's Inside

- **Centralized Policies Website (`index.html`, `styles.css`, `app.js`)** — zero-build, responsive, print/PDF-friendly legal portal with hash routing (`#/core/terms`, `#/core/privacy`, `#/products/rateli/terms`, etc.), multilingual UI (`EN` / `हिन्दी` / `বাংলা`), inline table of contents, version/change callouts, and Raw JSON links.
- **`core/`** — Single Terms of Service, Privacy Policy, and Cookie Policy shared across all Olbyte products.
- **`products/<name>/`** — Short product-specific addenda only for rules unique to that product (for example, Rateli's 15-day trial, Google Play billing, and AI Assistant Beta).
- **`manifest.json`** — Tiny index of current versions, effective dates, change flags (`materialChange`, `requiresReaccept`), and locale paths (`en`, `hi`, `bn`).

## Hosting (Cloudflare Pages / GitHub Pages)

Deploy the repository root (`.`) with **no build command**:

- **Build command:** *(empty)*
- **Output directory:** `.`
- **Custom domain:** `policies.olbyte.com`

Both the human-readable website (`https://policies.olbyte.com/`) and the machine-readable JSON API (`https://policies.olbyte.com/manifest.json`, `/core/terms/en.json`, etc.) are served from the exact same deployment.

## How Web & Mobile Apps Consume It

1. Bundle the current JSON files inside your mobile app as an offline fallback.
2. On startup (or periodically), fetch `https://policies.olbyte.com/manifest.json`.
3. Compare each document's `version` against the user's cached/accepted version.
4. Only download the updated locale JSON if the version changed.

To open a policy page instead, link to `https://policies.olbyte.com/?lang=hi#/products/rateli/privacy`. With `?lang=hi&view=app` the page comes without the site's header, menu, and footer, for a phone app's in-app browser.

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

## Local Preview & Validation

```bash
python3 -m http.server 4175   # Preview website & JSON locally
npm run validate              # Validate manifest.json and all locale JSON files
npm run notify:dry            # Dry-run webhook diff against HEAD~1
```
