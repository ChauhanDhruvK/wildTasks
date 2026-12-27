# wildTasks Mobile Phase 04.1 — Authentication infrastructure integration

## Status

**Phase 04.1 implementation and isolated verification finished. Phase 04 remains open for actual authentication verification.** Owner approval covers PostgreSQL authentication storage and authenticated TLS SMTP. No remote project, external OAuth credentials, hosted mailbox, native build or deployment was created. The original uncommitted Phase 04 work is retained. The infrastructure decisions here supersede the pending-approval notes in the historical Phase 04 report.

## What changed

The Express server now builds the existing mobile service with a PostgreSQL pool, SMTP transport, shared rate limiter and optional Google clients. Activation requires explicit opt-in, valid read-only staging settings, verified migration checksums, a successful SMTP handshake and direct HTTPS on loopback. Ordinary local development stays in preview. Production startup remains blocked. The private LAN listener still provides only GET /api/health. Browser Google sign-in, web frontend, Sheets headers, records and the ordinary wildTasks_TEST configuration are unchanged.

### Changed files relative to the uncommitted Phase 04 work

- New backend files under backend/ — config/mobileInfrastructure.js, database/auth/postgres.js, database/auth/records.js, database/auth/migrations/001_auth.sql, scripts/authInfrastructure.js, services/authMail.js, tests/authInfrastructure.test.js and integration/postgres.js.
- Updated backend files — .env.example, package.json, package-lock.json, server.js, app.js, routes/mobileAuthRoutes.js, services/mobileAuth.js, middleware/errors.js, utils/appError.js. Updated root .gitignore for private staging settings and local key material.
- Mobile — added mobile/eas.json and updated mobile/package.json, mobile/package-lock.json and mobile/README.md.
- New docs/mobile files — this report, postgresql-setup-guide.md, smtp-setup-guide.md and mobile-development-build-guide.md. Updated google-sign-in-setup.md, mobile-authentication-testing.md, mobile-authentication-guide.md, session-security-design.md, api-contracts.md and openapi.yaml. See phase-04-report.md for earlier uncommitted files.

New dependencies are pg 8.23.1, nodemailer 11.4.0 and expo-dev-client 58.0.23. Argon2id and the existing Google verifier are preserved. The temporary PostgreSQL server binary used for verification is outside the project.

## Data model and security

| Relation in wt_auth | Purpose |
|---|---|
| identities | Existing directory UUID and revocation generation |
| credentials | Unique normalized email, Argon2id hash, enrolled name and acknowledgement time |
| sessions | Opaque family identifier, identity snapshot and absolute expiry |
| access_tokens and refresh_tokens | Indexed token digests, family references, expiry and rotation history |
| challenges | Single invitation or reset digest per account and purpose, with expiry and generation |
| oauth | Short-lived state and ticket digests with authorization proof data |
| limits | Shared per-operation request counters keyed by HMAC |
| migrations | Applied SQL filenames and checksums |

Sheets remains authoritative for role, active status, Google binding and business records. All directory changes remain subject to the existing access policy. No SQL business tables. Password signup requires a preapproved active regular account without a linked subject and mailbox proof. No admin self-enrollment. Directory changes outside the application cannot be transactionally coordinated with PostgreSQL.

Parameterized statements, a bounded pool and serializable transactions protect credential changes, single-use codes and refresh rotation. Only database-confirmed serialization failures and deadlocks can retry, with a bound of four retries. Replay revokes the family. Access lasts up to ten minutes. Families last eight hours or 30 days when remembered. Invitation and reset codes last 15 minutes. Periodic cleanup supplements immediate expiry checks. The existing app persists only remembered refresh credentials in SecureStore.

Shared per-IP throttling supplements local limits. Per-address caps are three per minute per mail endpoint and 15 for other email operations. Hosted database connections require verified TLS. SMTP enforces authentication, verified implicit TLS or mandatory STARTTLS, a timeout and generic delivery errors. Mail responses do not reveal eligibility. Background sending has no durable delivery queue. The server needs restricted database access and encrypted backups because OAuth proof material and identity metadata are sensitive. See [security design](session-security-design.md).

## Verification evidence

| Check | Observed result |
|---|---|
| Backend default suite | 577 passed |
| Explicit PostgreSQL integration | 13 passed |
| Web frontend | 296 passed |
| Mobile default | 78 passed |
| Mobile Android | Same 78 passed |
| Distinct total | **964 passed**, 22 beyond 942, zero failed or skipped on final runs |
| TypeScript and ESLint | Passed |
| Expo install check | Compatible |
| Expo Doctor 1.21.9 | 20/20 passed |
| Android and iOS | Both Hermes exports passed |
| Vite production build | Passed |
| OpenAPI 3.1 | Valid, 38 operations, document version 1.1.1 |
| Git whitespace check | Passed |

The first backend run caught a lost TLS_CERT_FILE startup diagnostic. The error path was corrected and the full suite passed without weakening the assertion.

A real temporary PostgreSQL 17.12 instance ran on loopback with SCRAM authentication. Connectivity, first migration, repeatable migrations, persistence in a fresh Node process, duplicate identities, literal SQL input handling, session expiry, invalid credentials, rollback, concurrent rotation and replay, logout, one-time reset, connection refusal and distributed limits were exercised. A local TLS capture server and the real Nodemailer transport verified certificate rejection, SMTP authentication and the HTTPS enrollment, login, recovery and logout flow with a fictional directory. Unit tests also simulated delivery, failure and timeout. The temporary database was stopped. No message reached an external recipient. Google identity responses were mocked. No live Sheets connection, Android device, iPhone, signed native binary or EAS build was verified.

## Manual configuration

1. Follow [PostgreSQL setup](postgresql-setup-guide.md) for a dedicated authentication database, owner and restricted application role. Set DATABASE_URL, optional AUTH_DB_CA_FILE and explicit AUTH_DB_LOCAL_PLAIN only for local loopback if required. AUTH_TEST_DATABASE_URL is reserved for the separate local wildtasks_auth_test database.
2. Follow [SMTP setup](smtp-setup-guide.md) for Mailpit with verified TLS and credentials. Set SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, SMTP_FROM, optional SMTP_CA_FILE and SMTP_TIMEOUT_MS.
3. Follow [isolated staging](mobile-authentication-testing.md#phase-041-isolated-staging-configuration) in a separate ignored backend/.env.auth. Set MOBILE_AUTH_ENABLED=true, NODE_ENV=staging, HOST, PORT, FRONTEND_URL, GOOGLE_CLIENT_ID, SESSION_SECRET, browser session timeouts, TLS_CERT_FILE, TLS_KEY_FILE, STAGING_SPREADSHEET_ID, STAGING_GOOGLE_APPLICATION_CREDENTIALS and GOOGLE_SHEETS_ACCESS_MODE=readonly. Keep ordinary Sheet credentials out of this process.
4. For [Google sign-in](google-sign-in-setup.md), create separate approved Android and iOS broker Web application clients with the exact HTTPS backend callback. Use MOBILE_GOOGLE_ANDROID_CLIENT_ID, MOBILE_GOOGLE_ANDROID_CLIENT_SECRET, MOBILE_GOOGLE_IOS_CLIENT_ID, MOBILE_GOOGLE_IOS_CLIENT_SECRET and MOBILE_GOOGLE_REDIRECT_URI. Keep client secrets on the backend. Native OAuth fingerprints are outside this browser-based flow.
5. Follow [development builds](mobile-development-build-guide.md). Use only EXPO_PUBLIC_API_URL, EXPO_PUBLIC_APP_ENV and EXPO_PUBLIC_MOBILE_AUTH in mobile. Install a native development app for custom scheme callbacks. Test both systems, including cancellation and invalidation. Keep Expo Go for preview and health.

## Windows PowerShell

After the changes are available locally, use Node 24. The real PostgreSQL tests require the dedicated test database first.

```powershell
Set-Location C:\Users\admin\wildTasks
npm ci --include=dev --prefix backend
npm ci --include=dev --prefix frontend
npm ci --include=dev --prefix mobile
npm test --prefix backend
npm test --prefix frontend
npm run build --prefix frontend
Set-Location .\mobile
npm run typecheck
npm run lint
npm test -- --testTimeout=60000
npm run test:android -- --testTimeout=60000
npx expo install --check
npx expo-doctor
npm run export
```

After setting the separate test URL using the secure prompt in the PostgreSQL guide:

```powershell
Set-Location C:\Users\admin\wildTasks\backend
npm run auth:integration
```

With staging values filled in, Mailpit running and the isolated authentication database selected, run each step only after the preceding check succeeds.

```powershell
node --env-file=.env.auth scripts/authInfrastructure.js check
node --env-file=.env.auth scripts/authInfrastructure.js migrate
node --env-file=.env.auth scripts/authInfrastructure.js smtp
npm run auth:serve
```

Use a second terminal for the [Android USB instructions](mobile-authentication-testing.md#phase-041-isolated-staging-configuration). A green health indicator alone cannot verify sign-in.

## Outstanding verification and Git

Real staging credentials and a trusted device route, actual mailbox receipt, Google consent and verified real callback, Android/iOS sign-in, secure storage and device restart tests remain outstanding. Production additionally requires shared website session and revocation infrastructure, operational monitoring, privacy and release review. Never expose the HTTP health port as an authentication proxy.

Repository ChauhanDhruvK/wildTasks, main at 3ca695f. Both phases remain unstaged. No commit, push, public deployment or Phase 05 work.
