# Mobile SQLite design · Phase 05

Google Sheets remains authoritative for business records. Authentication records stay server-side in encrypted test Sheets storage. There is no request, server mutation or background job in this layer. The business endpoints still require server authorization. No authenticated mobile business feed is wired up here.

## Entry and lifetime

The protected route layout mounts DatabaseProvider under AuthProvider. useDatabase() returns locked, loading, error or ready. Only ready carries a LocalStore. The provider closes the handle on background, profile replacement and unmount. The existing session manager checks the profile on resume. A refreshed profile starts a new storage lifetime. An open failure leaves online navigation and logout available. Retry repeats the open without resetting files.

connection.ts serializes opens, derives a scope and opens a private SQLCipher handle. migrations.ts enables foreign keys per connection, memory temporary storage and secure deletion. BEGIN IMMEDIATE serializes migration checks and applies each outstanding step in array order, recording its ordinal and device time alongside PRAGMA user_version. Append steps without editing applied history. Gaps, future versions and failed SQL abort the transaction. No drop-and-recreate recovery. Each LocalStore serializes reads and transactions on that handle. Close rejects further work and drains outstanding operations.

## Local schema

| Table | Columns and purpose |
|---|---|
| projects | projectId primary key, projectName, status, startDate, endDate. Indexed by status and name. |
| tasks | taskId primary key, taskName, desc, taskType, startDate, endDate, taskFreq, taskStatus, projectId foreign key, userIds JSON UUID array, taskCompletedPercentage. Project/status index. |
| users | userId primary key and type only. Profile details remain outside the cache. |
| logs | Sheets log projection with id primary key, div, range, round, beat, village, surveyno, logType, logSubType, desc, lat, long, optional createdBy, createdAt and updatedAt. Owner/type index. Photo references omitted. Empty coordinate pairs use SQL NULL and round-trip as empty strings. |
| sync_metadata | One scope digest, userId, role and device cachedAt for the last bulk replacement, including an empty refresh. No server version or cursor. |
| schema_migrations | Version primary key and appliedAt in device milliseconds. |
| sync_queue | Unique local operationId, entity task, entityId, operation progress, userId linked to metadata, percentage payload, createdAt, status, retryCount and lastError. Owner/status/time index. |

Version 1 creates snapshots, metadata and history. Version 2 adds the queue. Preserve server IDs and ISO date strings. Both status fields accept Yet to start, In progress, Hold and Completed. Task frequencies are Daily, Weekly, Monthly and Yearly. Completion uses the same four status/percentage rules as backend/services/taskProgress.js. Logs are independent observations. The user directory can be incomplete, so assignment and creator IDs are logical references. A draft must survive eviction of its task, so entityId is deliberately independent of the task foreign key.

## Repository use

Only trusted adapters should supply validated, currently authorized API results. Repository methods operate on cache entries. They never grant roles, allocate server IDs, confirm server changes or authorize a request. A complete snapshot replaces all four projections atomically. Never pass a single result page as a complete snapshot. For personal scope import projects and assigned tasks together. A single project upsert requires an existing assignment for regular users.

```ts
// Inside a future authenticated adapter with a decoded full Snapshot
if (database.status !== 'ready') return;
const store = database.store;
await store.replaceSnapshot(snapshot);
const rows = await store.tasks.list({
  filter: { field: 'taskStatus', value: 'In progress' },
  search: 'trail', sort: 'endDate', page: 1, limit: 25,
});
const first = rows[0];
if (first) await store.tasks.find(first.taskId);
```

The four repositories provide find, list, upsert and evict. List uses literal substring matching across stored columns, SQLite lower-case rules, exact filters, column allowlists, deterministic ID tie-breaking and pages of 1–100 rows. Upserts replace the supplied projection by UUID. Eviction only removes cache entries. Remove dependent tasks before evicting their project. No server delete queue exists.

## Draft state machine

queue.draftProgress(operationId, taskId, percentage) takes a fresh local UUID and a whole percentage for a currently assigned task. The payload has one typed field. queue.inspect() lists this owner's drafts. queue.transition(id, 'review') flags a pending draft. Returning to pending requires a current assignment and explicit review. Same-state transitions and duplicate operation IDs fail. Losing the task marks the draft for review. Retry count stays zero. There is no network processing, server idempotency promise, conflict resolution or automatic retry. Phase 08 must address those independently.
