# Backend environments and staging gate

No staging host, certificate, DNS record or spreadsheet was provisioned. All examples are placeholders. Use a fresh process per environment. Set NODE_ENV in the launching process before Node starts. Only development should use backend/.env. Do not switch to staging by editing that file.

| Mode | Inputs and intended behavior |
|---|---|
| development (default) | Existing local dotenv values. HOST defaults 127.0.0.1, PORT 5000, FRONTEND_URL http://localhost:5173. Storage defaults readonly. Preserve the owner's existing disposable wildTasks_TEST configuration. Missing identity denies protected operations. |
| test | Skip dotenv and discard default spreadsheet and key settings. Inject in-memory repositories and fixture Google verification. Use random per-test secrets. The existing regression suite also runs local development configuration cases in isolation. |
| staging | Explicit process settings only. HTTPS on loopback with dedicated TLS material, isolated Viewer credentials and readonly storage. No plaintext fallback. |
| production | Requires HTTPS origin and valid auth settings. Startup then refuses service until durable session, throttling and revocation work is approved. No release command. |

Use a single canonical FRONTEND_URL origin without path, credentials or trailing slash. Local HTTP is limited to loopback. Keep the existing HOST allowlist and exact credentialed CORS. No wildcard, forwarded-header trust or mobile Origin exception. All modes use 100 KiB JSON, Helmet and API no-store. Keep request bodies, full paths, cookies, identifiers, keys, coordinates and contacts out of application and gateway logs. Collect aggregate response class, route template, latency and quota events only. Limit log access and retention.

## Staging preflight for an authorized operator

1. After separate approval, arrange an independent staging spreadsheet with the exact four tab names and ordered Phase 14 headers including original spaces. Use synthetic records only. Give a separate service account Viewer on this file alone, no production access, shared drives or inherited production grants. Independently compare the intended ID and sharing ACL with the owner. An ID format check cannot verify ownership.
2. Use a clean service environment. Leave SPREADSHEET_ID and GOOGLE_APPLICATION_CREDENTIALS unset. Inject STAGING_SPREADSHEET_ID and STAGING_GOOGLE_APPLICATION_CREDENTIALS (absolute path outside Git) through protected configuration. Use GOOGLE_SHEETS_ACCESS_MODE=readonly. Generic storage values or readwrite prevent startup.
3. Set NODE_ENV=staging, HOST=127.0.0.1, PORT=5000 and an actual HTTPS FRONTEND_URL such as https://web.staging.example.org. Provide a staging-only Google web GOOGLE_CLIENT_ID and a securely generated high-entropy SESSION_SECRET (at least 32 characters and 12 distinct characters). Idle minutes range 1–1440 and absolute hours 1–168. Do not share keys or cookies across environments.
4. Provide TLS_CERT_FILE and TLS_KEY_FILE referencing a trusted chain and matching key restricted to the service user. Start with `npm start --prefix backend` only in an authorized private environment. Direct HTTPS uses TLS 1.2 or newer. An eventual approved private gateway must validate upstream TLS and isolate the listener. No forwarded headers are trusted. Do not turn off certificate verification.
5. Test public GET /api/health and denial of anonymous private reads first. The database client remains lazy. Validate headers separately with `npm run db:check --prefix backend` only against the approved staging file. One schema check normally reads metadata and a batch of headers. Avoid repeated polling. Set gateway limits and quota alarms after measuring fixture load. No readiness check should scan business rows publicly.

## Release blockers

The previous production middleware explicitly returned AUTH_UNAVAILABLE for every protected request. It never granted anonymous access. Authentication relies on process-local sessions, challenges, revocation versions and IP limits. Production startup now also stops before binding. Staging is for contract and connectivity checks. A real Google sign-in writes googleSub and lastLoginAt, so it cannot complete on this readonly profile. Do not remove those writes or skip verification. Full staging login needs separately reviewed isolated write permissions and session architecture. Keep the existing development web flow on loopback. No migration or admin bootstrap is part of this procedure.
