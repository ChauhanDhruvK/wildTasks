# wildTasks Mobile Phase 04 implementation report

**Status — partial, awaiting infrastructure approval.** The client, HTTPS routes, session logic and authorization checks work together with isolated dependencies. The standard backend has no approved persistent authentication store, email transport or Google broker settings. The default mobile app therefore stays in preview. A phone with a green backend indicator has verified liveness only. Real account authentication and Phase 05 readiness are pending.

## 1. Existing architecture

The starting checkout was clean on main at 3ca695f, matching origin/main and containing the Phase 03.1 environment fix. The owner confirmed Android liveness. Browser sign-in uses Google Identity Services, a server challenge, Google token verification, approved active Sheet identities and a cookie-backed in-process session. Browser writes require a trusted Origin and X-WildTasks. There was no password verifier, native token exchange, email delivery, password reset or durable revocation service. The existing users sheet remains unchanged.

## 2. Approach

Mobile uses a distinct native HTTPS protocol on the same Express application, with the existing account UUID, role and access rules. Opaque credentials support server revocation without trusting client claims. The authorization browser returns through an HTTPS backend and an app-bound one-time ticket. No Google secret is available to Expo. The server checks verified Google subject and email against a unique active prelinked identity. No directory insert or automatic linking is performed by mobile.

## 3. Implemented scope

- Gated Login, Registration, invitation request, password recovery, validation, secure text controls, duplicate-submission guards and generic error feedback. The default preview remains explicit.
- Registration enrolls a preapproved active regular member without a linked Google subject. It requires a mailbox challenge and terms acknowledgement. It cannot create an administrator or grant directory access. Existing linked users use Google. New passwords use Argon2id. The service records an enrolled name and acknowledgement time separately.
- SecureStore-backed Remember me, in-memory access, startup gate, foreground validation, serialized refresh, revocation, account switching protections and guarded Expo Router layouts. Profile shows available name, UUID, email, mobile and role. No invented picture. Dashboard has a role-specific heading, Profile and Logout only.
- The existing forest artwork, DM Sans, welcome aim, themes, health probe and Retry remain. Website source, Sheets repositories, schema and private liveness listener are untouched.

## 4. Files

New backend files under backend/ are routes/mobileAuthRoutes.js, services/mobileAuth.js, services/mobileGoogle.js and tests/nativeAuth.test.js. Modified app.js, middleware/auth.js, services/accessPolicy.js, package.json and package-lock.json.

New mobile files under mobile/ are app/(auth)/_layout.tsx, app/(auth)/forgot-password.tsx, app/(auth)/reset-password.tsx, app/google-return.tsx, src/api/auth.ts, src/auth/AuthProvider.tsx, src/auth/session.ts, src/features/auth/Recovery.tsx and tests/session.test.tsx. Modified app/_layout.tsx, app/index.tsx, app/(app)/_layout.tsx, app/(app)/dashboard.tsx, app/(app)/profile.tsx, src/api/client.ts, src/components/ActionButton.tsx, src/features/auth/AuthForm.tsx, src/features/auth/validation.ts, tests/setup.ts, app.json, .env.example, README.md, package.json and package-lock.json.

New documents under docs/mobile/ are this report, [authentication guide](mobile-authentication-guide.md), [Google setup](google-sign-in-setup.md), [tests and device walkthrough](mobile-authentication-testing.md) and [security design](session-security-design.md). Updated api-contracts.md, api-compatibility-matrix.md and openapi.yaml. Added docs/postman/wildTasks-mobile-phase-04.postman_collection.json.

## 5. Dependencies

Backend added @node-rs/argon2 2.2.2 for password hashing and selfsigned 5.5.0 for development-only ephemeral test certificates. Mobile added expo-crypto 58.0.9, expo-secure-store 58.0.4 and expo-web-browser 58.1.0 for proof generation, protected local credentials and the system browser. Both lockfiles updated. Existing Google library reused.

## 6. API

38 explicit operations in the validated OpenAPI document. Under /api/mobile/v1/auth the new POST operations are invitation, register, login, forgot, reset, refresh, logout, challenge and exchange. GET operations are callback and me. Existing protected business routes now accept an independently verified mobile bearer when configured. Browser identity and database health remain cookie-based. See [contract table](api-contracts.md#native-identity) for fields and errors.

## 7. Approval decision

Approve or decline each separately before implementation.

1. Authentication-only PostgreSQL adapter with serializable transactions, expiry and per-user revocation. This requires an explicit exception to the current server persistence rule. Google Sheets stays the directory and business database.
2. Backend-only authenticated TLS SMTP delivery adapter for enrollment and reset codes with an isolated sandbox sender.

No database, migration, provider, cloud resource or live email was created. Test doubles live only in tests. A production-capable adapter and a TLS composition root still need wiring after approval. No environment variable alone enables either.

## 8. Security

Direct TLS is mandatory for credentials. Mobile rejects cookie and Origin mixtures. Missing store, invalid web authentication configuration and production fail closed. The private listener has no authentication routes. Issuance uses generic responses, independent rate limits and password verification work for unknown users. Codes expire in 15 minutes and are stored as digests. A password change revokes old session generations. Each rotation invalidates previous access and detects refresh replay. Access lasts up to ten minutes. Absolute family limits are eight hours or 30 days when remembered. No automatic credential-write retries. No live data, credential files or private environment files were changed.

## 9. Verification

| Check | Result |
|---|---|
| Backend Node suite | 568 passed, including 16 new isolated HTTPS cases |
| Web Vitest | 296 passed |
| Mobile default Jest | 78 passed, including 13 new cases |
| Mobile Android Jest | Same 78 passed |
| Distinct automated tests | 942 passed, 913 previous plus 29 new, zero failed or skipped |
| TypeScript and ESLint | Passed |
| Expo install compatibility | Up to date |
| Expo Doctor 1.21.9 | 20 of 20 passed |
| Frontend production build | Passed |
| OpenAPI 3.1 and Postman 2.1 | Schema validation passed, no collection execution against external services |

The backend tests use real HTTPS on temporary loopback ports, an ephemeral trusted certificate, real Argon2id and isolated repositories, transaction, mail and Google doubles. Mobile tests use mocked networking, browser and device storage. The Google SDK authorization URL was exercised locally. Google signatures against live provider tokens and delivery to a mailbox were not tested.

## 10. Platform builds

Android and iOS Hermes export succeeded. These are JS bundle exports. Native compilation, app signing, real device SecureStore, system browser return, Android and iPhone authentication remain unverified.

## 11. Google Cloud

Two isolated confidential web clients, one per platform broker, need an approved HTTPS callback, test consent configuration and server-side secrets. The app scheme is wildtasks. Install a native debug build with development identifier com.chauhandhruvk.wildtasks. Expo Go cannot verify this custom callback. No OAuth resources registered. Apple guideline 4.8 requires an equivalent private login unless an exception applies. Plan for Sign in with Apple pending confirmation.

## 12. Email

Use a verified sandbox sender and authenticated TLS. Verification proves mailbox control only for eligible members. Delivery failure and unknown addresses must look identical to callers. Acknowledgement does not demonstrate email delivery. Use Google recovery for Google-only accounts.

## 13. Remaining blockers

In addition to adapter approvals, an isolated trusted HTTPS service, provider settings and physical-device checks are outstanding. Production remains intentionally disabled pending durable browser sessions, coordinated revocation, distributed rate limiting and operational review. Offline logout cannot guarantee remote revocation. Sheet reads cannot share a transaction with the proposed store. Approve terms, privacy, retention, deletion and distribution policy before public use.

## 14. Local checks

From Windows PowerShell after obtaining the reviewed files, use Node 24.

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

The [testing guide](mobile-authentication-testing.md) includes server, Expo, Android, macOS/iOS and isolated account commands. Keep the default preview until an approved test service exists.

## 15. Git

ChauhanDhruvK/wildTasks, main, HEAD 3ca695f. Changes remain unstaged for review. No commit or push. Proposed message is `feat(mobile): implement Phase 04 authentication and authorization`.

## 16. Readiness

Phase 04 remains open. Require adapter approval, integration and verification before acceptance. Phase 05 has not started.
