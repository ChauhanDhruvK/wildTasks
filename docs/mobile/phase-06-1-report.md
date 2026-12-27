# wildTasks Mobile · Phase 06.1 · Option B

Based on main at 4640bc5. Approved for development and isolated staging only. No deployment, live Sheet access, native build or Phase 07 work.

## Implementation

- Removed the pg driver, SQL migration and PostgreSQL adapter from the backend. No installed database or data on the Windows computer has been touched. There is no fallback to PostgreSQL, plaintext or memory.
- Retained the same mobile HTTP API, Google browser flow, invitation-based password enrollment, email verification, recovery, session rotation, revocation and access rules. The web Google session flow and existing four business tabs remain unchanged. Registration activates a password for an eligible existing regular directory identity. It cannot assign roles or create arbitrary users.
- The dedicated staging writer requires an independent credential path, a separately pinned ID matching the staging directory and the exact title wildTasks_TEST. A separate Viewer reads business data. Google Editor permissions extend beyond a single tab. Restrict sharing and protect business ranges before testing.
- The explicit migration adds a hidden wildtasks_auth_v1 tab and a revision named range. Each write uses one atomic Sheets batch. A fresh IV and AES-256-GCM protect the serialized records with the spreadsheet ID, tab, sheet ID and revision name as associated data. Passwords use Argon2id before encryption. Token and code references use digests. Account eligibility checks follow the same number of storage round trips for both mail outcomes.
- Missing, unreadable, oversized or unauthenticated state fails closed. A serialized single-process queue protects competing operations. Verify stale revision rejection against the real Sheets API before acceptance. This provides no distributed lock or rollback protection against an editor restoring a complete old revision. Quotas, latency, size limits and exposure of previous ciphertext in revision history rule out production use. Production remains disabled.

## Files

- backend/database/auth/sheets.js replaces postgres.js, records.js and migrations/001_auth.sql.
- backend/config/mobileInfrastructure.js, services/mobileAuth.js, scripts/authInfrastructure.js, .env.example, package.json and package-lock.json wire and configure the adapter.
- backend/tests/authInfrastructure.test.js and backend/integration/{sheets.js,sheetFixture.js} replace PostgreSQL checks and integration/postgres.js.
- docs/mobile updates include this report, auth-sheets-setup, mobile-authentication-guide, mobile-authentication-testing, session-security-design, phase-06-testing-guide, role-permission-matrix, sqlite-database-design, sqlite-testing-guide and the archived instructions in postgresql-setup-guide.

## Verification

| Executed check | Result |
| --- | --- |
| Backend Node tests | 579 passed |
| Separate auth integration | 18 passed |
| Web Vitest | 296 passed |
| Mobile Jest | 128 passed |
| Android Jest preset | Same 128 passed, counted once |
| Distinct tests | 1,021 passed |
| Frontend production build, mobile typecheck and lint | Passed |
| Git whitespace review | Passed |

The integration suite uses a Sheets double with synthetic records, an isolated loopback HTTPS server, TLS SMTP capture and mocked Google identity. It covers initialization, simulated restarts including a child process reading a copied encrypted snapshot, rotation and replay, expiry, password reset reuse, logout, durable counters, callback tickets, wrong keys, tampering, stale writes, rollback and capacity. No Google service, public SMTP delivery, Android compilation, device or production verification was performed.

Expo dependency compatibility passed. Expo Doctor passed 20/20 after retrying through the configured HTTPS proxy. Android and iOS JavaScript exports succeeded. These checks do not verify a native build.

An additional isolated review exercised 128 concurrent read-modify-write increments with a yield between read and write. All were retained. The initialization and writes generated 129 different random IVs in this sample. A simulated response loss after commit produced AUTH_UNAVAILABLE, no automatic retry, and a successful fresh read of the committed value. These checks are outside the distinct test count. A queued transaction serializes one process only. Google Sheets provides no general compare-and-swap across reads and writes. File permissions and business tab protections still require owner verification.

## Phase 06 status

[Project and User Management](phase-06-report.md) remains separately pending authenticated acceptance. Automated tests cover protected lists, details, admin forms, permissions, assignment-scoped reads, query controls, conflicts, cache isolation and account changes. No project or user UI or API contract changed here. Read-only staging cannot accept business mutations.

## Before enabling

Follow the [Windows setup guide](auth-sheets-setup.md). Obtain owner approval before adding the test tab. Stop prior auth processes and protect old backups. PostgreSQL identities and sessions are not copied. Eligible testers must enroll again and Google testers must sign in again. Check test permissions, quotas, recovery, storage across actual backend restarts, callback handling and device sign-in before acceptance.
