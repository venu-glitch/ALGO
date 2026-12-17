# Security Policy — ALGO DETOX

## Supported Scope
- **Core Product (Local-First):** The `apps/extension` browser extension runs locally in your browser with no account and no hosted API required.
- **Optional / Experimental Server (`apps/api`):** The NestJS API is optional and only needed if you choose to self-host multi-device profile sync or server-side discovery.

## Reporting a Vulnerability
Please report security issues privately rather than opening a public GitHub issue:
- **Email:** [venu@vibesecur.com](mailto:venu@vibesecur.com)
- **Subject:** `[SECURITY] ALGO DETOX — <short summary>`
- Include affected version/commit, reproduction steps, and potential impact. We aim to acknowledge reports within 72 hours.

## Optional API Security Controls
1. **Authentication & Demo Mode:**
   - `JWT_SECRET` must be at least 32 characters; the API fails closed on startup in `NODE_ENV=production` if unset or too short.
   - `POST /v1/auth/demo` is disabled (`403 Forbidden`) in `NODE_ENV=production`. No static demo password is stored in source; if the historical development password from earlier commits was ever reused elsewhere, rotate it immediately.
2. **Bearer Tokens & SSE:**
   - `JwtAuthGuard` accepts bearer tokens via `Authorization: Bearer <token>` only (never in URL query strings).
   - `GET /v1/preferences/stream` uses short-lived (30 s), single-use opaque stream tickets minted via `POST /v1/preferences/stream-token` (or an `Authorization` header), keeping long-lived JWTs out of URLs and access logs.
3. **CORS Allowlist:**
   - Only explicit web origins (`CORS_ORIGINS`) and explicitly listed extension IDs (`ALLOWED_EXTENSION_IDS`) are allowed with credentials. Unknown `chrome-extension://`, `moz-extension://`, and `safari-web-extension://` origins are rejected.
4. **Rate Limiting:**
   - Sliding-window rate limits protect registration, login, demo access, stream-ticket issuance, discovery, classification, and feedback endpoints (`429 Too Many Requests` + `Retry-After`).
5. **External LLM Classification Opt-In:**
   - Titles and channel names are never sent to external LLM providers unless `ENABLE_EXTERNAL_LLM_CLASSIFIER=true` is explicitly configured. Provider keys are passed in HTTP headers (`x-goog-api-key`, `api-key`, `Authorization`), and LLM responses are schema-validated and allow-listed against `@algo/taxonomy` before merging.
6. **PostgreSQL TLS & Fail-Closed Persistence:**
   - Remote PostgreSQL connections enforce TLS certificate verification (`rejectUnauthorized: true`, with optional `PG_SSL_CA`).
   - In `NODE_ENV=production`, PostgreSQL connection failures fail closed instead of silently falling back to local JSON files.

## Persistence Limitation & Relational Migration Plan
The current optional API stores its state as a single JSONB document (`algo_state.id = 'primary'`) in PostgreSQL (or an atomically renamed local JSON file in development). **This design is suitable for local development and small single-instance demos, NOT for multi-instance or high-concurrency production deployments** because concurrent writes can race (last-write-wins) and snapshot serialization scales linearly with total user count.

**Planned relational migration (follow-up):**
1. Normalize into indexed tables: `users`, `profiles`, `active_preferences`, `activation_events`, `idempotency_keys`, `classification_feedback`, `extension_heartbeats`, and `bandit_stats` with foreign keys on `user_id`.
2. Replace `StorageService.persist()` whole-snapshot writes with per-user transactional queries and optimistic concurrency checks on `active_preferences.version`.
3. Provide a one-time idempotent migration script from `algo_state` JSONB into relational tables, verified by integration tests against PostgreSQL.
