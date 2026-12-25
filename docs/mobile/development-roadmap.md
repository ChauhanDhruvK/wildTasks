# Mobile development roadmap

[Report](phase-01-report.md) · [Architecture](mobile-architecture.md) · [Feature inventory](feature-mapping.md) · [Offline design](offline-sync-design.md)

This is a proposal for the mobile track, separate from the web roadmap. Only Mobile 01 has been analyzed. No later phase is authorized. Sequence reflects dependencies rather than delivery dates.

## Decision register

| Decision owner | Question | Recommended starting position | Needed before |
|---|---|---|---|
| Product and repository owner | Can the mobile client use TypeScript and device SQLite while web and backend stay JavaScript? | Approve a narrow mobile-only rule and sibling folder, no root package conversion. | 02 implementation |
| Product and field operations | Which Android and iOS versions, devices, languages, accessibility needs, shift lengths and shared-device patterns? | Include low-memory Android and a supported iPhone, intermittent connectivity and readable daylight UI in acceptance. | 02 test plan |
| IT and product | Public listing or managed access, publisher, identifiers, domains and Google organization? | Plan for public review until a managed path is approved. Establish a staging owner and two role-specific test accounts. | 03–04 |
| Security and privacy | Offline lease duration, data allowed on shared devices, wipe, deletion, retention and residency? | Start with no persistent sensitive cache. Permit an encrypted worker subset after review. Keep administration online. | 04–05 |
| Data owner and backend lead | Expected peak users, rows, concurrent editors, service targets and authoritative write path? | Benchmark Sheets. Require single-writer control plus recoverable operations or approve a different server persistence plan separately. | 03 capacity trial and 08 write gate |
| Field lead | Location accuracy and maximum age, manual fallback, photo count, size, offline storage budget and evidence requirements? | Foreground opt-in, manual fallback, one sanitized private photo. Decide whether original evidence must be retained before stripping metadata. | 10–11 |
| Product and operations | Which pushes, recipients, quiet hours, time zone, consent and providers? | Start with generic assignment alerts. No automatic task scheduling. | 12 |
| Release owner | Hosting region, operating budget, support SLA, backup targets, incident owner and review access? | Establish service ownership and a rehearsed rollback plan. | Staging budget before 03, release before 14 |

## Proposed phases and acceptance gates

| Mobile phase | Scope and deliverable | Exit evidence |
|---|---|---|
| 01 · Analysis | Map repository, access, contracts, delivery risks and gaps. | Review these five documents and record owner decisions. |
| 02 · Foundation | After approval, isolate an Expo TypeScript project, lock compatible versions, create typed stacks, branded shell, environment boundaries and CI. Trial native plugins with synthetic fixtures. | Both platforms build and boot. Verify safe areas, text scaling, navigation, no embedded secrets, unchanged web tests and branding. |
| 03 · Staging and contracts | Define versioned API, error and authorization contracts, controlled HTTPS staging, observability and quota budget. Assess durable sync feasibility before committing to storage. | Contract fixtures match server behavior. Validate redaction, access denial, latency and read cost with representative synthetic loads. Choose server strategy. |
| 04 · Native identity | Prove provider exchange, session rotation, device logout, account switching, role changes and current profile. Resolve Apple login eligibility. | Real authorized Android and iOS staging sign-in. Negative checks for replay, expired credentials, wrong client, inactive identity and revoked role. Existing browser login still works. |
| 05 · Local data | Implement approved encrypted SQLite, migrations, lifecycle lock, draft isolation, scoped read snapshots and sync visibility. | Restart and upgrade preserve drafts. Wrong account cannot see prior data. Verify reduced permissions, offline expiry, deletion and disk failure. |
| 06 · Projects and users | Role-aware project read and admin CRUD, protected directory, activation, profile, settings and health. | Compare search, filters, ordering, pages, changed-only edits, relationship errors and last-admin guard to web. Verify no regular directory data reaches device. |
| 07 · Tasks | Admin planning, assignment selectors, progress-only member flows and shared deadlines. | Date limits, percentage transitions, shared progress, pending/empty/error cases and removal of assignment verified online. |
| 08 · Durable sync | Implement approved server receipts, versions, removal feed and web writer participation. Add pull, queue, reconciliation and visible conflict resolution. | Crash, reconnect, replay, two-device and web races pass [sync scenarios](offline-sync-design.md). Block automatic replay if atomic recovery remains unproven. |
| 09 · Field logs | Full manual capture, search, location/category filters, ownership, draft recovery and queued submissions. | One record per accepted operation. Zero coordinates, leading zeros, paired clears, legacy logs and delete restrictions match web. |
| 10 · Location | Foreground GPS capture, precision preview, permission recovery and manual entry. | Physical devices pass offline, stale fix, disabled location, approximate accuracy, denial and explicit clear tests. |
| 11 · Private photos | Camera, private staging, upload grants, integrity checks, attachment retry, web-compatible retrieval and cleanup. | Large file, interrupted upload, revoked access, unauthorized download, orphan cleanup and EXIF decisions verified. |
| 12 · Notifications | Consent, installation lifecycle, server events, delivery receipts, routing and user preferences. | Test APNs and FCM on real devices across foreground, background and cold start. Verify logout, token rotation, duplicate events and stale links. |
| 13 · Analytics parity | Global and personal dashboard panels, filters, refresh age and offline snapshot policy. | Compare identical role-specific fixtures with web at UTC boundaries, including empty and missing data. Verify artwork and accessible text equivalents. |
| 14 · Hardening and pilot | Full parity audit, accessibility, privacy, external security review, resource usage, load and recovery drills. | Signed internal builds pass field trial. Document supported OS range, measured service budgets, consent flows and all resolved high risks. |
| 15 · Distribution | Submit reviewed builds to TestFlight and Play tracks, then requested production channels with monitoring. | Publisher approval, current policy checks, reviewed listing and privacy forms, tested rollback and support coverage. Store approval is external. |

## Standing gates

- Each implementation phase requires a separate approval, scoped change review and evidence. Maintain the existing website regression baseline, update contracts deliberately and keep the original welcome banner visible.
- Use synthetic data and isolated repositories in CI. Only authorized operators may use approved staging data. Never use production Sheets for destructive tests or real wildlife observations in screenshots.
- From 02 onward run TypeScript checks, unit tests and component accessibility checks. Add API contract and permission tests before authenticated integration. Add physical-device end-to-end tests before accepting native features.
- Test at least two accounts, two devices and one web session. Include intermittent internet, captive portal, suspended process, clock change, low disk, denied permissions, lost device, scope downgrade and app upgrade. Record evidence without personal information.
- Stop rollout on an access leak, duplicate mutation, unexplained data loss or irreversible upgrade. Disable affected writes, preserve pending work, investigate using redacted operation IDs and recover under an approved runbook.

**Current decision:** Phase 02 can be considered for a bounded foundation after owner approval. Live auth, durable synchronization and distribution have independent gates. No timeline or production readiness is implied.
