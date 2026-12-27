# Mobile session security design

## Sheets staging storage

[Setup and cutover](auth-sheets-setup.md) supersede Phase 04.1 persistence. The existing users directory controls membership. SMTP stays backend-only.

## Trust boundaries

The browser keeps its GIS challenge, SameSite cookie and Origin plus custom header policy. Mobile requests use separate HTTPS endpoints. No browser cookie, web identity assertion or client role is authoritative on the mobile path. The existing private health listener remains a liveness probe only. Production stays blocked.

The organization must first provision an active account. Email enrollment is restricted to unique, preapproved regular accounts without a linked Google subject. A mailbox challenge proves control before any password can be set. No automatic account creation, admin enrollment or email-only linking of Google accounts. Google access requires a prelinked subject, verified email and active account. Resolve permission scope from the current server record on every protected operation. Reject disabled, removed, relinked, renamed or role-changed identities.

Use opaque random credentials so the server can immediately invalidate access. Keep access in process memory on the phone and persist only the rotating refresh credential in device-only SecureStore when requested. On launch, hold private navigation until server validation completes. Reject expired, missing or revoked identities. Offline startup never grants access. A lost rotation response requires fresh authentication. Never automatically replay a write.

## Adapter contract and lifetimes

One staging process serializes reads and changes to an encrypted snapshot. Each transaction fetches the current image, authenticates it, drops expired entries and publishes changes only after a successful callback. A batch replaces the revision named range and the bounded cell range together. A stale ID is expected to reject the batch. Never replay an uncertain write. The guard needs real API verification and cannot provide distributed isolation. Keep the server clock synchronized. Cleanup runs every ten minutes.

The encrypted map holds directory UUID generations, password metadata, session families, access and refresh digests, challenges, OAuth state and tickets, and limit counters. PKCE verifiers must be recoverable for code exchange and stay inside the encrypted envelope. Invitation and recovery requests publish even when ineligible to avoid a missing network round trip revealing membership.

Rate limiting combines an in-process IP limit with encrypted Sheets counters keyed by HMAC of operation and IP or normalized email. Use one strong stable SESSION_SECRET on the single server. Default maximum is 15 per minute, with three requests per minute per address for each mail operation. Failure to reach the limiter fails closed. Rotate secrets with care as counters change namespace. Do not enable reverse proxy trust without an explicit proxy design.

- Password entries use the immutable account ID, normalized email, enrolled name, acknowledgement timestamp and Argon2id hash (64 MiB, three passes, parallelism one). Unknown identities also perform password verification. A new 256-bit mailbox code replaces the last for that purpose, expires in 15 minutes and is consumed atomically. Store only its SHA-256 digest. Registration and reset advance the account generation and revoke the web session version.
- Each sign-in creates an independent family lasting eight hours or 30 days with Remember me. A 256-bit access credential expires after at most ten minutes. Refresh rotates both credentials. Store digests, retain spent refresh references until family expiry and invalidate the family on replay. Logout removes the family. An offline logout drops local access but cannot guarantee remote invalidation. A failed SecureStore deletion requires device cleanup and server revocation.
- Mobile keys use a digest of environment and API URL. SecureStore holds one remembered refresh value per scope. Android backups exclude this storage. iOS Keychain entries may survive reinstall. Startup always requires successful online rotation. Foreground rechecks identity, 401 can trigger one shared refresh and forbidden identity ends access. Expiry prompts reauthentication on renewal failure.
- Google state and nonce expire in five minutes. Tickets last one minute and require an app-held proof. Use redacted endpoint-only monitoring. Never log query strings on OAuth callbacks, request bodies, email codes, Authorization, Set-Cookie or response data.

## Remaining boundaries

Sheet reads and store transactions cannot be atomic together. Revalidate on each request. Direct Sheet edits bypass application revocation events. Require managed account changes and confirm revocation across disable/re-enable and restoration before release. Shared browser sessions, coordinated revocation, edge abuse controls, bounded hashing concurrency, mail queue reliability, privacy retention, deletion and audited incident response still require work. Do not enable production.
