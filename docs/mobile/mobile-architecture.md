# Proposed wildTasks mobile architecture

[Report](phase-01-report.md) · [Web parity](feature-mapping.md) · [Sync protocol](offline-sync-design.md) · [Delivery gates](development-roadmap.md)

## Boundaries

Propose an independent `mobile/` Expo application using React Native and strict TypeScript. Leave React/Vite and CommonJS intact. The existing [contributor rules](../../AGENTS.md) specify JavaScript and prohibit alternate databases. Before scaffolding, explicitly scope TypeScript and device-only SQLite to the mobile client. Any server persistence change requires separate review. No project scaffolding or dependencies were added.

```text
Mobile screens → typed use cases → account-scoped repositories → encrypted SQLite
                      │                       │
         device permission adapters      outbox / sync worker
                                              │ TLS
Web → existing browser session ───→ Express ← native session adapter (proposed)
                                      │
                           common authorization and services
                                      │
                           existing Sheets repositories
                                      └─ future media and delivery adapters
```

Keep routing in a future mobile/app directory, feature screens under src/features, design tokens and native primitives under src/ui, contract parsers under src/api, auth and device integrations under src/platform, and migrations, repositories and sync under src/data. Inject clocks, connectivity, file and transport adapters. React reads account-scoped state. One writer owns queue transitions. Keep UI state ephemeral. Do not introduce a second persistent cache.

Use Expo Router or equivalent native stacks with Dashboard, Projects, Tasks, Field Logs and More. More contains profile, sync status and permitted administration. Require session resolution before deep links. Bring back native Back behavior, accessible confirmation dialogs, unsaved draft protection, dynamic text, screen reader announcements, landscape/safe areas and large touch targets. Retain local pine.svg, forest.webp, forest-portrait.webp, DM Sans and tokens from [index.css](../../frontend/src/index.css) including green #166b46, forest #104c34 and surface #f6f8f7. Verify asset licensing, contrast and cropping on devices.

Select a mutually supported Expo SDK, React Native version and native plugins during the foundation gate. Pin a lockfile. Use physical-device development builds for native sign-in, encrypted SQLite and remote push. Expo Go alone cannot demonstrate those combinations. Validate the native build after every config plugin change.

## Authentication and trusted hosting

**Current evidence.** [Login](../../frontend/src/services/authService.js) injects the Google web script. [Auth middleware](../../backend/middleware/auth.js) checks exact Origin and X-WildTasks on writes, signed HttpOnly SameSite Strict cookies, rolling idle and absolute lifetime, in-memory revocations, and rate limits. [Identity verification](../../backend/services/authService.js) checks the ID token, nonce, verified address, registered active record and unique subject. The actor is rechecked against Sheets. Last login is a write. The default readonly setting cannot complete login. Vite's local proxy does not provide a reachable phone API. The backend only binds loopback and deliberately returns AUTH_UNAVAILABLE for production configuration.

**Proposed native session.** Keep the browser cookie and CSRF path unchanged. Use a distinct versioned native identity exchange. Never spoof a browser Origin, embed a WebView login, expose a Google client secret, copy a web cookie or use a Google ID token as an ongoing API credential.

1. Register separate development and release OAuth clients for platform package/signing fingerprints and iOS bundle IDs. Prove the selected Google-supported native flow with a real server challenge and audience on both platforms. Prefer an external system authorization session with authorization code, PKCE S256, state and OIDC nonce where supported. Verify provider support and callback constraints before choosing the SDK. Reject a flow that cannot protect against login replay.
2. The backend binds a one-use, short-lived challenge to the transaction and approved client. Verify issuer, audience, authorized party where applicable, signature, nonce and expiry using supported libraries. Reuse existing email eligibility, independently reviewed prelink, active registration, unique Google subject and last-admin rules. No public self-enrollment. Never link an Apple identity by email alone.
3. Issue short-lived opaque access credentials and rotating, per-installation refresh credentials with replay detection, server-side hashed references and idle/absolute expiration. Keep access in memory, refresh material in OS-protected SecureStore. Keep provider tokens out of databases, deep links, crash reports and logs. Serialize refresh attempts. Use registered redirects, verified app links where supported and no arbitrary return URLs.
4. Resolve both authentication modes to the same server actor and [policy](../../backend/services/accessPolicy.js). Reject mixed credentials. Reevaluate role, activation, ownership and assignments on every protected operation. Revoke all affected sessions on account changes, invalidate the current installation on logout, unbind push registration and clear local state. Do not weaken browser CSRF or rely on CORS for native authorization.
5. Use a durable shared session/revocation and rate-limit store before production. Require explicit review of the existing production refusal, proxy trust, secure cookies, TLS termination and restart behavior. A production flag flip alone is unsafe.

## API work, all proposed unless identified as existing

| Priority | Interface | Required behavior |
|---|---|---|
| Reuse | Existing health, scoped dashboard, profile, projects, users, tasks and logs | Keep existing JSON and validation. Introduce native authentication at an adapter boundary. Contract-test browser and native requests against the same permission matrix. |
| Blocking | `/api/mobile/v1/auth/{challenge,exchange,refresh,logout}` | POST operations with throttling, one-use challenges, rotation and revocation. Return safe account, session lifetime and scope epoch. Use existing GET me semantics. |
| Blocking offline writes | GET snapshot, GET changes, POST operations, GET operations/:operationId under the mobile prefix | Actor-specific cursors, removals, expected revisions, durable deduplication and safe error handling. All writers must participate. See sync design. |
| Required media | POST upload intent, POST finalize, GET authorized download grant, DELETE authorized attachment | Validate actor, record, size and content. Bind stable object reference to one log. Authorize each retrieval and cleanup. |
| Required push | PUT/DELETE installations/:id, PATCH preferences, delivery worker | Bind and rotate device tokens for the current subject, enforce ownership, invalidate stale devices and deduplicate events. |
| Operational | Contract version, minimum supported client, request IDs, readiness and audit events | Redact PII. Keep old web payloads compatible. Return meaningful error codes and backoff guidance. |

Use HTTPS-only environment-specific base URLs. Cancel stale reads. Validate envelopes before persistence. Keep retry policy in one layer. The existing API client depends on window events, cookies and browser configuration. Its safe messages and response checks provide specifications for native adapters.

## Device features

**Location.** Use expo-location for one foreground fix after an explicit “Use current location” action. Explain why before permission. Display accuracy, age and preview, allow correction or manual entry, reject stale fixes and support disabled services, approximate location, denial and a timeout. No continuous tracking, background location or requirement to reveal location. Keep a pair of numeric values including zero. Accuracy and capture time stay local unless separately approved. Restrict wildlife coordinates in previews and telemetry.

**Camera.** Choose expo-camera for capture or system capture via expo-image-picker after a device trial. Use a system photo picker only if library selection is approved. Avoid broad library, microphone or storage permission. Provide preview, retry and cancel. Strip EXIF including GPS, decode and re-encode, cap dimensions and bytes, keep encrypted private temporary files and delete them by policy. Avoid public gallery writes and unprotected backups. Use short-lived restricted upload grants, a private object bucket, server validation of bytes and ownership, malware screening, checksum verification, expiry and orphan cleanup. Recheck access on finalize and download. Keep one photo initially. A permanent public URL or expiring signed URL in Sheets is unsafe. Agree on a protected stable HTTPS resource reference compatible with the existing photo field and web access, or an approved media registry. Never auto-fetch arbitrary legacy URLs. Validate web display and snapshot counts.

**Push.** Use expo-notifications with Expo Push Service if processor review permits, otherwise APNs and FCM adapters. Use separate credentials per environment in managed secrets. Ask for permissions contextually, configure Android channels and iOS capabilities, handle token changes and opt-out. Begin with confirmed assignment and material progress events subject to product approval. Task frequency currently implies no scheduler. Generate events after confirmed writes, recheck recipients before sending, store delivery receipts and disable invalid tokens. Use generic lock-screen text and opaque event IDs. On open authenticate, reauthorize and fetch fresh data. Denial, delay, duplicate delivery and process termination must not break sync.

## Production and distribution checklist

- Deploy a private staging environment first with approved synthetic data, a stable HTTPS domain, reverse proxy, isolated secrets, restricted outbound integrations, managed runtime patches and redacted metrics. Loopback behind a same-host proxy can remain private. Never expose the development server or tunnel live data. Separate environments, consent screens, test sheets, media, signing keys and delivery tokens.
- Maintain the single-writer restriction until durable coordination exists. Monitor Sheets request volume, latency, 429s, queue age, storage growth, login denials and push failures. Load-test realistic row counts, simultaneous reconnects and web activity. Agree peak users, latency targets, backup frequency, recovery time and maximum acceptable data loss, then demonstrate restore and rollback. Do not horizontally scale process-local queues.
- Choose public stores versus managed workforce distribution with the owner. For public release prepare organization accounts, verified publisher identity, unique bundle/package IDs, signing custody and recovery, privacy policy, support URL, content rating, screenshots, reviewer instructions and isolated review accounts with both roles. No review bypass. Provide deletion and retention procedures compatible with log history and store requirements. Obtain review of applicable laws, data residency, field safety, consent, third-party processors and incident response.
- **Android:** Play Console registration and verification, Play App Signing and protected upload key, signed AAB, current target API and any account-specific closed-testing requirements, internal track, permission justification, Data safety and app access declarations. Test release signing fingerprints for Google login.
- **iOS:** Apple Developer and App Store Connect registration, distribution signing, provisioning, APNs, TestFlight, current SDK requirements, camera/location purpose strings, privacy disclosures, SDK privacy manifests and export compliance. Evaluate App Review Guideline 4.8 for Google login. Document an applicable existing-account exception or plan an equivalent privacy-preserving login option before submission. Resolve deletion obligations if the app supports account creation.
- Use EAS Build/Submit or equivalent signed CI with restricted access, dependency scanning, staged rollout and crash monitoring scrubbed of tokens and observation details. Pin runtime compatibility for updates. Roll back native changes through store releases and keep API compatibility through the support window.

## Reference checks for implementation

These are official review points. SDK versions, deadlines, quotas and eligibility must be checked against the release account at submission.

[Google native OAuth](https://developers.google.com/identity/protocols/oauth2/native-app) · [Sheets quotas](https://developers.google.com/workspace/sheets/api/limits) · [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/) · [SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/) · [SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/) · [Background tasks](https://docs.expo.dev/versions/latest/sdk/background-task/) · [Location](https://docs.expo.dev/versions/latest/sdk/location/) · [Camera](https://docs.expo.dev/versions/latest/sdk/camera/) · [Push](https://docs.expo.dev/push-notifications/overview/) · [Apple review](https://developer.apple.com/app-store/review/guidelines/) · [Apple submission](https://developer.apple.com/news/upcoming-requirements/) · [Play policies](https://play.google.com/about/developer-content-policy/) · [Android target levels](https://developer.android.com/google/play/requirements/target-sdk)
