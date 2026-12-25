# Offline storage and synchronization design

[Report](phase-01-report.md) · [Service boundaries](mobile-architecture.md) · [Parity matrix](feature-mapping.md)

**Proposed design only.** No database was created. Existing endpoints have no documented idempotency receipts, revision checks, consistent snapshot, change cursor or tombstones. A device cannot safely implement automatic replay by itself.

## Service promise and release gates

| Stage | Offline capability | When connectivity returns |
|---|---|---|
| Current API plus a future authorized native client | Encrypted drafts and approved read cache, clearly labeled partial. Explicit online submissions only. | Refresh identity and reads automatically. Prompt to review drafts. Never replay an uncertain legacy write. |
| Target after durable sync support | Read current authorized working set. Create observations, change owned observations, capture media and update assigned progress. | Automatically reconcile and transmit eligible queued operations with durable receipts. Show actionable exceptions. |
| High-impact workflows | Admin account, role, assignment, structural project/task edits, all deletes and bootstrap remain online by recommendation. | Re-fetch before confirmation and enforce existing guards. Expand offline scope only with an approved conflict policy. |

This narrower offline write scope needs product approval. All allowed web capabilities remain online requirements. Only the second stage satisfies automatic offline write synchronization.

## Device data model

Use Expo SQLite with a tested SQLCipher-enabled development build or equivalent approved encryption. Standard SQLite alone provides no such protection. Keep one isolated database and media directory per environment and verified account. Use random opaque filenames. SecureStore holds a device-bound key reference or small key material and rotating refresh credential, never bulk rows. Use prepared statements, transactions, foreign keys, bounded indexes and sequential migrations via user_version. Test journal, temporary file, backup, uninstall and device-transfer behavior. If encryption cannot open, fail closed. Do not silently rebuild over pending work.

| Proposed table | Key and minimum data |
|---|---|
| scope | Single environment and server account UUID, role, authorization epoch, last verified server time, lease expiry and schema version. No Google subject. |
| projects | server UUID, name, status, ISO day range, revision. Cache permitted subset only. |
| tasks | server UUID, project UUID, visible task fields, status, integer percent, revision. Index project, due day and status. |
| task_assignees | Task UUID + visible user UUID. Members store self only. No foreign key requiring a full directory. |
| logs | Stable local UUID, optional unique server UUID, authorized fields, revision, nullable coordinate pair and file reference. Preserve zero. No owner chosen by a client. |
| snapshots | Account scope, query fingerprint, server time, expiry and approved aggregate projection. Avoid caching admin workload PII by default. |
| drafts | Local ID, entity, changed fields, base revision and minimal original values, edit time and state. Keep separate from confirmed rows. |
| outbox | Unique operation UUID, local ID, target, verb, immutable payload, fingerprint, expected revision, dependency, attempt, next retry, state, worker lease and safe error code. Index state and next retry. |
| media | Local ID, parent local ID, encrypted relative path, digest, MIME, bytes, upload state, server object ID and expiry. No signed URLs. |
| sync_state | Account/scope, collection, opaque cursor, snapshot generation, last complete sync and retry floor. |
| conflicts | Operation ID, reason and minimal authorized differences. Never keep another user's inaccessible payload. |

Use text for mobile, survey numbers and UUIDs. Convert a pair of absent coordinates to local nulls and back to two empty strings for explicit clears. Omitted patch keys stay omitted. Preserve date-only days, UTC instants and user arrays. Enforce pair, uniqueness and progress invariants before queueing. Backend validation remains authoritative. Record time captured separately from time accepted only if a future API field is approved.

## Offline authorization

1. First login requires the network. Request a server-issued, time-bounded offline entitlement for the account, device and data scope. This capability does not exist yet. Until policy approval, default to no persistent sensitive cache or offline unlock.
2. Proposed pilot allows an explicitly approved shift-length lease for field workers with device lock and local unlock. Agree the exact maximum duration, shared-device policy and data classes with the owner. A local biometric check only unlocks protected material. It cannot establish server rights.
3. On expiry, clock rollback, uncertain time after reboot or failed local unlock, seal the cache until verified online. On network loss revocation cannot be instant. Never extend a lease from device time alone.
4. On reconnect, verify the same account, role and scope before displaying refreshed data or sending writes. A 401 pauses work for reauthentication. Confirmed deactivation, ownership loss or role downgrade invalidates affected data, previews, search indexes and queued permissions. Purge or securely quarantine pending items according to approved retention policy. No cross-account replay.
5. On logout explain unsent drafts, offer online sync or explicit local discard, then revoke remotely when possible, cancel workers and erase credentials, encryption keys, rows and media. Do not require network access to lock or erase. Offline logout cannot guarantee remote revocation. Use short token lifetimes and server device revocation. Never place a reusable secret in a logout job.

## Server contract required before replay

All routes below are proposals. Use a versioned namespace. The same mutation path must cover web, mobile and trusted operator changes, or require authoritative reconciliation and disable automatic writes.

- Bootstrap returns a stable, actor-scoped snapshot generation, authorization epoch, page token and high-water cursor. Stage pages separately, then atomically switch generations. A missing ordinary page cannot establish deletion. Current page-number APIs can shift while a user scrolls.
- Pull returns bounded ordered changes after an opaque, actor-bound cursor, including removals when assignments or permissions change. Send minimal IDs and revision for deletions. Increment the scope epoch and require a fresh snapshot when the visible set changes materially. Expired cursor (proposed 410) rebuilds confirmed data while retaining still-authorized drafts.
- Push takes an installation-scoped operation ID, entity, target or local correlation ID, expected revision and allowed patch. Authenticate each operation. Derive owner and permitted fields on the server. Do not forward local IDs as POST primary keys. The server generates canonical UUIDs.
- Atomically reserve a unique (account, installation, operation) key and bind it to the payload fingerprint. Reject key reuse with different content. Check authorization before returning any existing receipt. A receipt includes status, canonical ID, resulting revision and change cursor. Expose an authenticated lookup for lost responses. Retain keys longer than the maximum permitted offline and retry window. Expired or unknown outcomes require reconciliation.
- Require a conditional revision on updates and deletes. Resolve the revision, relationship checks, mutation, change record, notification event and receipt under a consistent commit protocol. All clients must participate. Return a scoped current version on conflict only if still authorized. Never send sensitive record bodies in push messages.

### Why Sheets needs a decision

[SheetRepository](../../backend/database/repositories/sheetRepository.js) reads validated snapshots and serializes writes inside one process. An append can succeed before a network failure. A separate receipt written afterward leaves a crash window. Individual log timestamps cannot describe assignment loss, direct edits or physical deletes. Page scans and device clocks cannot supply a reliable cursor.

For a small Sheets pilot, keep a single controlled writer, prohibit external editing, reconcile versioned snapshots and freeze uncertain operations for inspection. A durable operation log alone cannot prove a Sheets append. Before enabling unattended retry, demonstrate recoverable atomic attribution of each write including crash recovery, or obtain explicit approval for a transactional server authority with Sheets as a managed projection. Preserve the existing database rules until a separate decision. No additional tabs, columns, replacement database or dual writes are authorized here.

## Worker algorithm

1. In one local transaction save the draft overlay and operation. Display Pending. Never display synchronized success before acknowledgment. Freeze the payload on first dispatch. Order operations per entity and express dependencies explicitly.
2. Trigger on verified sign-in, foreground, network restoration, manual refresh and permitted background opportunities. Debounce network flapping. Use a single worker lease per account, bounded batches and a cancellation generation. Reachability is a hint. Verify TLS, server health and actor. Avoid repeated database-health polling.
3. Pull access changes first. Apply each committed page and next cursor in one transaction. Compare server revisions against draft bases. Revalidate ownership and dependencies before upload. Refreshing a list must never erase pending drafts.
4. Push eligible jobs in order. A create receipt maps the local ID to the canonical UUID and unlocks dependent patches. For a log with a photo, create the text log first, upload private bytes, then finalize attachment after rechecking ownership. Present partial success explicitly. Do not create a second log for an upload failure.
5. Persist acknowledgments and confirmed rows atomically. Pull again until caught up or budget exhausted. On restart reconcile abandoned in-flight jobs by receipt first. An expired lease is not evidence of failure.
6. Report last complete sync, pending count, blocked items and next step. Resume automatically while execution is allowed. Mobile operating systems can delay background work indefinitely, especially after force quit or battery restrictions. Guarantee a foreground retry path.

| Outcome | Action |
|---|---|
| Offline, captive portal, timeout or transport loss | Keep draft. Retry safe reads with exponential backoff and jitter. Reconcile sent writes by receipt before retrying the same key under the approved protocol. |
| 429, rate-limited 503 | Honor Retry-After, cap attempts, pause the affected queue and avoid a reconnect storm. |
| 400, relationship conflict, revision conflict | Block the operation and dependent jobs. Explain invalid fields. Compare authorized server and local changes and require a fresh explicit decision. |
| 401, 403, inaccessible 404 | Pause, verify session and scope. Remove inaccessible data. Differentiate readonly, assignment loss and authentication failure. Never recreate a missing record implicitly. |
| Schema mismatch or unknown mutation result | Stop affected writes. Inspect receipt and server state. If unresolved, show “May have saved” and require operator reconciliation. |
| Disk full, corrupted migration, missing media | Report unsaved changes immediately. Preserve the last valid database. Allow storage recovery or recapture without duplicate submissions. |

## Acceptance scenarios

Two assignees change one task from revision 7. One completes it online. The returning device must show the conflict rather than reopen it. A removed assignee must see neither the task nor its private project if no other assignment remains. An offline log uploaded immediately before process death must reconcile to one UUID and one private photo. Simulate a second device, web edits, cursor expiry, deletion, account switching, partial snapshot, revoked lease, duplicate wakeups, force quit, OS upgrade, storage exhaustion and loss after server commit. Verify no lost confirmed drafts, duplicate effects, cross-user reads or unauthorized retries before pilot approval.
