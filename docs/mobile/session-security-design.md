# Mobile session security design

## Phase 04.1 approved scope

PostgreSQL stores authentication records only. Google Sheets remains the authoritative directory and business database. SMTP delivery is backend-only. Use isolated infrastructure and protect backup encryption keys separately. No hosted resource was provisioned.

## Trust boundaries

The browser keeps its GIS challenge, SameSite cookie and Origin plus custom header policy. Mobile requests use separate HTTPS endpoints. No browser cookie, web identity assertion or client role is authoritative on the mobile path. The existing private health listener remains a liveness probe only. Production stays blocked.

The organization must first provision an active account. Email enrollment is restricted to unique, preapproved regular accounts without a linked Google subject. A mailbox challenge proves control before any password can be set. No automatic account creation, admin enrollment or email-only linking of Google accounts. Google access requires a prelinked subject, verified email and active account. Resolve permission scope from the current server record on every protected operation. Reject disabled, removed, relinked, renamed or role-changed identities.

Use opaque random credentials so the server can immediately invalidate access. Keep access in process memory on the phone and persist only the rotating refresh credential in device-only SecureStore when requested. On launch, hold private navigation until server validation completes. Reject expired, missing or revoked identities. Offline startup never grants access. A lost rotation response requires fresh authentication. Never automatically replay a write.

## Adapter contract and lifetimes

The pg pool supports eight concurrent connections per process, timeouts and serializable transactions. Bound parameters carry all input. The checksum ledger serializes explicit migration runs. Only transactions aborted by PostgreSQL for serialization conflict or deadlock are retried, at most four retries. No uncertain commit, network call, delivery or Sheets operation is replayed. Indexed expiration is enforced on reads, with ten-minute background cleanup. Server and database clocks must be synchronized.

The wt_auth schema contains identities (directory UUID and revocation generation), credentials (unique email and password metadata), sessions (family and identity snapshot), access_tokens and refresh_tokens (digest references cascading on family deletion), challenges (one register or reset row per identity and purpose), oauth (one-use state or ticket) and limits (shared request counters). migrations records applied SQL checksums. The Google subject and access role originate only from Sheets. The session snapshot is compared with the active directory on protected requests. The short-lived server-side PKCE verifier must remain available for code exchange, so restrict database, log and backup access.

Rate limiting combines an in-process IP limit with atomic PostgreSQL windows keyed by HMAC of operation and IP or normalized email. All participating instances must share the same strong SESSION_SECRET. Default maximum is 15 per minute, with three requests per minute per address for each mail operation. Failure to reach the limiter fails closed. Rotate secrets with care as counters change namespace. Do not enable reverse proxy trust without an explicit proxy design.

- Password entries use the immutable account ID, normalized email, enrolled name, acknowledgement timestamp and Argon2id hash (64 MiB, three passes, parallelism one). Unknown identities also perform password verification. A new 256-bit mailbox code replaces the last for that purpose, expires in 15 minutes and is consumed atomically. Store only its SHA-256 digest. Registration and reset advance the account generation and revoke the web session version.
- Each sign-in creates an independent family lasting eight hours or 30 days with Remember me. A 256-bit access credential expires after at most ten minutes. Refresh rotates both credentials. Store digests, retain spent refresh references until family expiry and invalidate the family on replay. Logout removes the family. An offline logout drops local access but cannot guarantee remote invalidation. A failed SecureStore deletion requires device cleanup and server revocation.
- Mobile keys use a digest of environment and API URL. SecureStore holds one remembered refresh value per scope. Android backups exclude this storage. iOS Keychain entries may survive reinstall. Startup always requires successful online rotation. Foreground rechecks identity, 401 can trigger one shared refresh and forbidden identity ends access. Expiry prompts reauthentication on renewal failure.
- Google state and nonce expire in five minutes. Tickets last one minute and require an app-held proof. Use redacted endpoint-only monitoring. Never log query strings on OAuth callbacks, request bodies, email codes, Authorization, Set-Cookie or response data.

## Remaining boundaries

Sheet reads and store transactions cannot be atomic together. Revalidate on each request. Direct Sheet edits bypass application revocation events. Require managed account changes and confirm revocation across disable/re-enable and restoration before release. Shared browser sessions, coordinated revocation, edge abuse controls, bounded hashing concurrency, mail queue reliability, privacy retention, deletion and audited incident response still require work. Do not enable production.
