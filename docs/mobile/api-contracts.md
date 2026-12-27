# wildTasks API contracts · Mobile 04

[Matrix](api-compatibility-matrix.md) · [OpenAPI 3.1](openapi.yaml) · [Staging](staging-backend-guide.md)

Version 1.1.1 covers 27 existing operations and 11 gated native operations. Only the new mobile routes use a version segment. Audited backend/app.js, routes, middleware/auth.js, controllers, validators, accessPolicy, services, repository results and frontend services. The website includes cookies, rejects redirects and sends the write header. The mobile preview sends no identity.

## Wire rules

Use JSON with the existing 100 KiB Express parser limit. Responses under /api use no-store. Successful replies have success true and a message, with data except liveness and logout. Deletion data is { "id": "UUID", "deleted": true } for every entity. Example list response follows.

```json
{"success":true,"message":"Projects retrieved successfully","data":{"items":[],"pagination":{"page":1,"limit":10,"totalItems":0,"totalPages":0}}}
```

An invalid input can return the following HTTP 400 body.

```json
{"success":false,"message":"Request validation failed","code":"VALIDATION_ERROR","errors":[{"field":"email","message":"Enter a valid email address."}]}
```

Errors always use success false and message in application JSON. Code and errors are optional. Parser failures and unknown routes can omit code. Database health has a special 503 body. A proxy can return non-JSON. Status 400 also covers TASK_PROGRESS_CONFLICT and TASK_DATE_OUTSIDE_PROJECT. 401 covers AUTH_REQUIRED and IDENTITY_REJECTED. 403 covers FORBIDDEN, ACCOUNT_DENIED, DATABASE_READ_ONLY and PERMISSION_DENIED. Missing or out-of-scope records give 404. Conflict 409 includes PROJECT_HAS_TASKS, PROJECT_DATE_CONFLICT, DUPLICATE_EMAIL, USER_ASSIGNED_TO_TASKS, USER_HAS_LOGS, IDENTITY_LOCKED and LAST_ADMIN. Login limits give 429 LOGIN_LIMIT. The API uses 400 for validation, with 422 handled defensively by mobile. 500 can mean INVALID_RECORD, DUPLICATE_PRIMARY_ID or AMBIGUOUS_WRITE_RESULT. 503 includes AUTH_UNAVAILABLE, RATE_LIMIT_EXCEEDED, SCHEMA_MISMATCH and DATABASE_UNAVAILABLE. Verify state after uncertain writes. Never replay automatically.

## Identity and readiness

GET health returns exactly success true and message “wildTasks backend is running”. This proves liveness only. GET health/database requires a session. Check HTTP 200, success, data.connected and data.schemaValid together. Data includes provider and sheets with logical name and schemaValid. Schema mismatch gives connected true with 503, connection failure false with 503. Anonymous denial has no storage data. Keep this check off the public screen.

The browser sends its exact configured Origin and X-WildTasks header value 1 on every write. Any supplied foreign Origin is rejected by auth middleware. Browser challenge and Google exchange each allow 15 requests per IP per minute by default. Challenge nonce expires in five minutes and is consumed once. The credential is 1–10000 characters and the sole allowed login field. Google verification checks signature, issuer, audience, expiry, nonce, subject and verified email. An active unique preapproved account is required. Third-party email requires prebinding unless Google is authoritative. Login writes subject and lastLoginAt and rotates the HttpOnly SameSite Strict cookie scoped to /api. Secure applies with HTTPS. The server checks active identity, expiry, role and revocation on protected calls. Default idle is 30 minutes, absolute eight hours. Profile exposes only userId, email, mobile and type. Logout clears the session. Browser sign-in remains Google-only.

## Lists and records

Scope precedes filtering, paging and aggregation. GET lists accept optional trimmed search, page (positive integer default 1), limit (1–100 default 10), sortBy and sortOrder (asc default or desc). Use decimal integer strings for numeric query values. Unknown or repeated query fields fail. Total pages round up, zero matches give zero pages. Sorting uses English base comparison or numeric order, then ascending UUID. Each sort list below starts with the default. Detail, delete and create accept no query. All IDs are UUIDs. POST omits generated IDs. PUT requires a nonempty partial object, no new defaults. Writable bodies reject unknown fields. Text lengths apply after trimming. Dates are real YYYY-MM-DD inclusive ranges validated after merge.

- **Projects** require projectName 1–150 and startDate/endDate. Optional status defaults to Yet to start. Other choices are In progress, Hold and Completed. Search name by case-insensitive substring and filter exact status. Sort projectName, status, startDate, endDate. Child task dates must fit and children block deletion.
- **Tasks** require taskName 1–150, taskType 1–100, dates inside an existing projectId and taskFreq Daily, Weekly, Monthly or Yearly. Optional desc up to 2000 defaults empty. userIds defaults to an empty array, replaces membership as a whole and permits up to 100 distinct existing UUIDs. Member results expose self only. taskStatus uses project choices. taskCompletedPercentage is integer 0–100. Initially Yet to start at 0. Completed requires 100, Yet to start requires 0, Hold and In progress allow 0–99. Setting either terminal status alone derives its percentage. Setting 100 completes, lowering from Completed derives Yet to start at zero or In progress otherwise. Reopening to Hold or In progress needs an explicit lower percentage. Members can send only these two progress fields. Search name, description and type by case-insensitive substring. Filter projectId, userId membership, taskStatus, taskFreq, exact taskType and inclusive minPercentage/maxPercentage in order. Sort taskName, startDate, endDate, taskType, taskFreq, taskStatus, taskCompletedPercentage.
- **Users** require normalized lowercase unique email up to 254 and mobile string of ten digits starting 6–9 or plus followed by 8–15 digits. type defaults user, also accepts admin. isActive defaults false. Activation and promotion need admin review. lastLoginAt may be absent. googleSub never leaves this controller. Linked email is locked, last active linked administrator protected, assignments or owned logs block removal. Search normalized email or partial mobile and filter exact type. Sort email, mobile, type.
- **Logs** require div, range, round, beat (1–150), logType (1–100) and desc (1–2000). Optional village up to 150, surveyno and logSubType up to 100, photo up to 2048 HTTP(S) without embedded credentials. Preserve survey zeros. Supply lat and long together as numbers within ±90 and ±180 or clear with two empty strings. Optional values default empty. Server supplies createdBy, createdAt and updatedAt, with historical metadata potentially absent. Unowned records are admin only. The eight text filters are div, range, round, beat, village, surveyno, logType, logSubType. Match trimmed case-insensitive exact values. Search these and desc by partial match. hasLocation and hasPhoto take true or false. Sort logType, remaining text filters, lat or long. Blanks last.
- **Dashboard** accepts only projectId, userId and taskStatus. Members cannot filter tasks or summary by another user. Filters affect task analytics, project progress and user workload within scope. Totals and independent logs remain scoped but unfiltered. UTC today, overdue and next seven days exclude completed tasks. Previews cap at five. Empty rate denominators give null. OpenAPI lists all nested metrics.

## Future offline boundary

The existing UUIDs remain stable, but create assigns them on the server. Log timestamps alone cannot order all changes. No general revision, conditional write, deletion history, durable idempotency receipt, scope-change signal or cursor exists. Full-sheet reads, shifting page offsets, per-process queues and external edits make blind retries unsafe. No transactional multi-sheet commit exists.

Before replay, approve a versioned companion protocol alongside current web routes. Require all writers to advance revisions, condition edits on the observed revision, return a safe conflict for review, and record tombstones and permission withdrawals with an ordered account-scoped cursor. Bind each account/device/operation UUID to its payload and durable result. Reconcile interrupted commits before accepting duplicates. Recheck authorization on pull and push. Expired cursors require a fresh scoped snapshot. Keep administration and deletes online. If atomic receipt and change recording cannot be proved, retain drafts only pending a storage decision. See [offline design](offline-sync-design.md). No storage or schema changes here.

## Native identity

Base path `/api/mobile/v1/auth` on direct TLS only. Requires isolated read-only staging, valid web settings, a migrated authentication database and authenticated SMTP. See [Phase 04.1](phase-04-1-report.md). No Origin or Cookie on app calls. No Authorization or query parameters on POST. Use JSON, strict fields, no redirects on fetch, and no automatic write retries. The callback runs in the system browser.

| Method and suffix | Input | Success |
|---|---|---|
| POST invitation | email | Generic acknowledgement |
| POST register | email, name, code, password, confirm, terms true | Acknowledgement, sign in separately |
| POST login | email, password, remember? | Session |
| POST forgot | email | Generic acknowledgement |
| POST reset | email, code, password, confirm | Acknowledgement, all old sessions revoked |
| POST challenge | platform android or ios, proof | Google URL and state |
| GET callback | state and Google code or error | 303 to app with state and ticket or denial |
| POST exchange | ticket, secret, remember? | Session |
| POST refresh | refreshToken | Replacement session |
| POST logout | refreshToken | Acknowledgement even for unknown token |
| GET me | Authorization header with Bearer and access token | Native user |

HTTP 200 JSON has success true, message and data for payload responses. Acknowledgements omit data. Native user contains userId, email, mobile, type and optional enrolled name. Session contains user, accessToken, refreshToken and expiresIn in seconds. Bearer authentication also applies to dashboard, projects, users, tasks and logs with the same [permissions](../authorization-matrix.md). Never send a browser cookie alongside a bearer. Member projects derive from assignments, task updates are limited to status and completion, logs are scoped by owner, and users are admin-only.

Trim and lowercase email (254 maximum), trim name (1–150). Passwords for enrollment and reset require 15 or more Unicode code points, at most 128 UTF-16 units, six distinct characters and exact confirmation. Codes and opaque tokens use 43 base64url characters. Google secret is 32 random bytes encoded in lowercase hex. Proof is lowercase hex SHA-256 of the secret string. Remember defaults false. See [lifetimes and replay rules](session-security-design.md).

Malformed input gives 400 VALIDATION_ERROR. Invalid credentials or verification give 401 IDENTITY_REJECTED. Missing or stale identity gives 401 AUTH_REQUIRED. Access policy or mixed credentials give 403 FORBIDDEN. POST and callback limits default to 15 per IP per endpoint per minute with 429 LOGIN_LIMIT. Shared address limits are 15 per minute per operation, reduced to three each for invitation and forgot. Unavailable configuration gives 503 AUTH_UNAVAILABLE. Handle 413, 500 and storage outages as in the wire rules above. Never show raw provider messages.
