# wildTasks Mobile — Phase 01 system analysis and architecture

**Status — analysis complete.** The existing application provides a strong business and UI reference. Recommend a conditional go for an isolated mobile foundation after approval. Production connectivity, unattended offline writes and store distribution are blocked pending the decisions below. Mobile Phase 02 has not started.

## Deliverables

| Document | Use |
|---|---|
| [Feature mapping](feature-mapping.md) | Route, component, permission, REST and validation inventory with mobile acceptance criteria |
| [Mobile architecture](mobile-architecture.md) | Native boundaries, identity, device integrations, API changes, hosting and store checklist |
| [Offline and synchronization](offline-sync-design.md) | SQLite schema, privacy, loss recovery, queue ordering and conflict scenarios |
| [Development roadmap](development-roadmap.md) | Decision owners, dependencies, milestones, test gates and stop conditions |
| This report | Evidence, recommendations, constraints and readiness |

## Evidence and limits

Reviewed the main branch at `9bf7a976a1f70deecd5c41a87bdaa7ef46141ac4`. The starting tree was clean. Inventory comprised 303 tracked files, including 131 frontend, 97 backend, 72 documentation and three root files. The review followed the current source and [Phase 14 report](../phase-14-report.md) where older milestone descriptions differ. The repository contains the web and API applications, fixtures, tests, screenshots, Postman collections and operator guides. It contains no existing Android/iOS application, Expo manifest, mobile release workflow or mobile sync service.

| Area reviewed | Finding |
|---|---|
| [Frontend](../../frontend/src) | React 19, Vite 8, JavaScript, Tailwind 4, React Router, Lucide and DM Sans. Nine page files, protected nested routes and an inline denial view. Shared lists, dialogs, analytics and auth are browser-oriented. |
| [Backend](../../backend/app.js) | Node, CommonJS, Express 5, Zod, injected services and repositories. Four CRUD resources, dashboard summary, two health reads and four authentication operations. 27 business/health/auth method-path combinations excluding implicit HEAD and OPTIONS. |
| [Authentication](../../backend/middleware/auth.js) | Browser challenge and signed session, rate limits, exact Origin and custom write header. Unavailable authentication fails closed. Active user rechecked per protected request. Local-only design. |
| [Authorization](../../backend/services/accessPolicy.js) | Admin and personal views scoped server-side before service filtering and summary calculations. Assigned progress is shared. Field log ownership is server-set. Linked subjects stay out of directory responses. |
| [Database](../../backend/database) | Sheets v4 behind lazy repositories, service account on server, generated UUIDs, validated headers, mapping, process queues and controlled write errors. No durable cross-device transaction protocol. |
| [Operations](../authentication-setup.md) | Existing Web client, manual backup, schema migration, first administrator and trusted loopback environment. Real credential setup, deployed configuration, developer accounts and device fleet were not established by repository inspection. |

The existing local development preference is wildTasks_TEST in readwrite mode. Tracked configuration defaults to readonly. The existing service account and test spreadsheet were neither accessed nor changed. The state of a real spreadsheet, its sharing permissions, deployed headers, current user roles and live login success cannot be inferred from tests.

## Data model and integrity

Expected header order from [sheetSchemas](../../backend/database/schemas/sheetSchemas.js). These are server storage fields, not a mobile download contract.

| Tab | Ordered columns | Constraints and consequences |
|---|---|---|
| projects A:E | projectId, projectName, status, startDate, endDate | UUID, text status and date-only interval. Tasks protect deletion and constrain date changes. |
| tasks A:K | taskId, taskName, desc, taskType, startDate, endDate, taskFreq, taskStatus, projectId, userIds, taskCompletedPercentage | References project and multiple users. JSON string array in one cell, array in REST. Progress and status form one conflict unit. |
| users A:G | userId, email, mobile, type, googleSub, isActive, lastLoginAt | Normalized unique email, mobile string, subject text, strict activation and UTC metadata. Missing activation is inactive. Never replicate googleSub or the full directory to members. |
| log A:P | id, div, range, round, beat, village, surveyno, logType, logSubType, desc, lat, long, photo, createdBy, createdAt, updatedAt | Independent observations with owner and UTC stamps, optional paired numbers and one URL. No photo blob or assignment relationship. No ownership inference on legacy rows. |

The [migration specification](../phase-14-migration.md) is separate from this analysis. The [mapper](../../backend/database/utils/rowMapper.js) trims headers internally including trailing spaces on taskFreq and round. Blank primary IDs skip option rows. Never use physical row numbers as identifiers, change headers from a device or overwrite reference data. Preserve raw strings, leading zeros, true zero coordinates and empty values.

[Repository reads](../../backend/database/repositories/sheetRepository.js) validate metadata, fetch a tab snapshot and detect duplicate IDs. Even a detail lookup may require a scan. Pagination limits response size while Sheets work can still grow with total rows. Authentication adds a user lookup on protected requests and a login write. Dashboard composition and relationship checks add further reads. [Request handling](../../backend/database/utils/sheetRequests.js) bounds transient read retries and disables automatic write retries. A lost response can represent a committed append. No server-wide revision exists, physical deletes remove evidence and process-local serialization excludes other writers. Do not estimate supported concurrent devices without measurement.

## Recommended direction

1. Preserve the React website. Build a sibling Expo/React Native TypeScript client only after permission. Share business contracts, branding and tests. Use native screens and device adapters. Keep the backend as the only authority for identity, relationships, ownership and reporting.
2. Establish HTTPS staging and a reviewed native login adapter before connecting a physical phone to business data. Preserve existing web security. Test both roles on both platforms with synthetic records.
3. Introduce encrypted, account-isolated SQLite as a device cache and draft store. Start with automatic scoped read refresh and recovery of drafts. Require durable server deduplication, conflict detection and visibility removals before promising unattended replay. Keep admin actions and deletes online unless explicitly approved otherwise.
4. Add opt-in foreground GPS, camera capture with private media delivery and revocable push registrations. Existing coordinate fields, URL references and in-app notices cover only part of the need.
5. Prove capacity, access controls, recovery and store eligibility before public release. Never use a service account file, OAuth secret or signing secret in the mobile bundle.

## Risk register

| Priority | Exposure | Required evidence for closure |
|---|---|---|
| Release blocker | The phone cannot use browser localhost, and production mode currently disables auth. | Separate staged HTTPS service with verified native tokens, durable sessions, revocation, web regression and no browser bypass. |
| Release blocker | Web edits and offline retries can duplicate observations or overwrite shared progress. | Atomic attribution or approved authoritative store, conditional versions, removals and failure-injection tests covering all writers. |
| High | GPS, forest observations, contacts and photos can survive device loss or account changes. | Approved retention and offline lease, encrypted files and cache, scope purge, redacted telemetry and lost-device drills. |
| High | Administrators with spreadsheet edit rights can bypass app controls. | Restrict editors, audit changes, reconcile out-of-band edits and verify backups. |
| High | Large snapshots and reconnect spikes consume quota. | Representative load and restore tests, measured quotas and throttling, explicit capacity limits. |
| High | OS restrictions can delay background sync or push. | Visible queue, manual recovery, foreground retry and real suspended-device tests. |
| High | Public photo links, leaked push payloads and unsigned callbacks expose sensitive information. | Private object authorization, generic alerts, verified redirects and negative access tests. |
| Release blocker | Reviewers may lack access to a restricted workforce app. Platform login, privacy and deletion obligations need resolution. | Distribution decision, reviewer accounts, applicable Apple login determination, Play and Apple disclosures, approved support and deletion process. |

## Verification in this analysis

| Command | Result |
|---|---|
| `npm test --prefix backend` | 538 passed, none failed or skipped |
| `npm test --prefix frontend` | 296 passed across 15 files |
| `npm run build --prefix frontend` | Successful web production build |

**834 existing automated tests passed.** These are web/backend checks. No mobile runtime, physical device, native identity, store submission, live Google service, background delivery or sync behavior was tested. No mobile code, manifests, dependency updates, backend changes, migrations or deployment were introduced.

## Readiness for Mobile Phase 02

Ready for review of a limited foundation phase. Before authorizing code, confirm the mobile-only TypeScript and SQLite scope, the supported device baseline and who owns app identifiers and staging. Decide offline permissions, sensitive data retention, hosting, media storage and distribution with the relevant owners before the gates in the roadmap. Production readiness remains open. Stop here pending explicit authorization.
