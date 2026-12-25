# wildTasks development instructions

- Implement only the phase the user requests. Preserve working behavior and avoid unrelated changes.
- Keep the React web frontend in JavaScript with ES modules, Vite and Tailwind CSS, and the Node.js and Express backend in JavaScript with CommonJS.
- Only inside `mobile/`, use strict TypeScript, React Native, Expo and Expo Router with an independent package and lockfile. Future approved offline work may use encrypted device-local SQLite there only. Keep Sheets access on the backend and do not change server persistence.
- Follow layered architecture and the repository pattern. Route requests to controllers, keep business logic in services, and put persistence behind repositories.
- Use Google Sheets API v4 for persistence. Keep all Sheets API operations and service account authentication inside `backend/database/`. Never expose Google credentials to the frontend or commit credential files.
- Preserve the existing `projects`, `tasks`, `users`, and `log` entities, columns, and records. Do not introduce MongoDB or SQL databases.
- Never run destructive tests against the live spreadsheet. Use isolated fixtures or test doubles for data changes.
- Run relevant tests after each implementation phase. For Phase 1, run `npm test` in `backend/` and `npm run build` in `frontend/`.
- Report errors, failed checks, and incomplete work honestly.

## Database rules

- Preserve original tab names, headers, spacing, column order, data and reference rows. Normalize header names with `trim()` in memory only. Report schema mismatches without automatically repairing the spreadsheet.
- When reading records in a repository, ignore rows with empty or whitespace-only primary IDs. Preserve the frequency, status and role reference rows in `tasks` and `users`.
- Keep Sheets service account authentication, scopes and Sheets operations inside `backend/database/`. Use Viewer access and only the read-only Sheets scope in Phase 2.
- Never expose credentials, private keys, tokens, credential paths, raw provider errors or record contents in logs or HTTP responses. Keep local settings and keys out of Git.
- Never run destructive tests against the live spreadsheet. Automated tests must use mocks. Run `npm test --prefix backend` and `npm run build --prefix frontend` from the root. Use `npm run db:check --prefix backend` separately for read-only verification, and distinguish mock results from live results.

## Phase 3 repository rules

- Use `createRepositories()` and the [seven-method contract](README.md#repository-contract) for persistence. Keep tab IDs, physical rows, OAuth settings and Google clients in the database layer. Use the in-memory implementation explicitly for tests only.
- Default to `GOOGLE_SHEETS_ACCESS_MODE=readonly`. Authorized writes require `readwrite`, Editor sharing and a restart. Keep the real spreadsheet ID in ignored local settings and the placeholder in the tracked example.
- Validate the current tab and exact normalized headers before writes. Generate primary IDs with `crypto.randomUUID()`. Reject supplied IDs, duplicate IDs and unknown fields. Map by validated order, preserve original physical row positions across gaps and recheck the target ID before updating or deleting.
- Preserve text identifiers, mobile and survey numbers. Use ISO dates and JSON arrays of strings in the single `userIds` cell. Reject ambiguous or malformed values. Do not invent additional columns or legacy formats.
- Use RAW inputs with INSERT_ROWS for appends. Limit patches to supplied cells. Never delete headers, references or rows with unmanaged values. Do not cascade deletes.
- Serialize mutations locally. This queue cannot protect against external edits or other processes. Apply bounded backoff only to reads. Reconcile `AMBIGUOUS_WRITE_RESULT` by primary ID before any further write.
- Run `npm run db:repositories --prefix backend` separately from the offline tests and header check. Both verification commands must stay read-only. Report counts only and keep private data out of logs.

## Project API rules from Phase 4

- Keep `GET /api/projects`, `GET /api/projects/:id`, `POST /api/projects`, `PUT /api/projects/:id` and `DELETE /api/projects/:id` behind the project router. Use reusable Zod middleware and `res.locals.validated` for Express 5. Reject unknown fields and query parameters. Keep controllers limited to service calls and response formatting.
- Use `createProjectService` with injected project and task repositories. Keep the production repository factory and Sheets client lazy. Tests must explicitly inject isolated repositories or mocks. Preserve both health endpoints, the 404 response and safe centralized errors.
- Validate UUID parameters. Trim project names to 1–150 characters and draw allowed statuses from the centralized schema. Default to `Yet to start` only on creation. Reject client IDs. Validate real ISO dates and allow equal dates. PUT is a nonempty partial update. Validate merged dates and pass only the patch to the repository.
- Filter by case-insensitive name and exact status before paging. Default to name ascending and use ascending UUID as the final tie-breaker. Return totals from the same scan.
- Check project existence and related tasks before deletion. Fail closed if the lookup fails. Return `PROJECT_HAS_TASKS` with HTTP 409 if tasks exist. Never cascade. Coordinate the checks and writes with task operations through the Phase 6 relationship queue. External writers can still race them.
- Return only requested project fields or the documented deletion result on success. Keep error responses and logs free of records, credentials and provider details. Never replay ambiguous writes.
- Keep the authenticated API on loopback. Use the [manual guide](docs/project-api-testing.md) and a separate test spreadsheet for any authorized manual write checks. Never run the collection against the live database.

## User API rules from Phase 5

- Route `/api/users` through the existing validation middleware, user controller and injected `createUserService`. Use only the existing `userId`, `email`, `mobile` and `type` columns. Keep the project and user routers lazy and share the repository factory per application.
- Accept only schema-defined types. Default to `user` on creation only. Authorize using the active server-verified account only. Restrict the development API to localhost and keep contact information out of logs and errors.
- Keep mobiles as strings with their plus signs and leading zeros. Trim and lowercase supplied emails. Compare stored email addresses the same way without rewriting unrelated cells. Reject duplicate addresses with `DUPLICATE_EMAIL`. Exclude the current user on updates. Send only validated supplied fields for a partial PUT.
- Keep the normalized uniqueness check and repository write together in the process-wide email queue for creates and email changes. A rejection must release the queue. Never reacquire the repository's own queue. Other applications, external editors and separate processes can bypass this protection.
- Use `tasks.findByField('userIds', id)` for exact membership before deleting a user. Block deletion on a failed read or an assignment. Preserve all tasks. Keep the lookup and deletion together in the Phase 6 relationship queue to coordinate with local assignments.
- Keep project and user list defaults and paging behavior aligned using the shared list validators and sorting helper. Exercise user changes with isolated fixtures. Follow the [user API guide](docs/user-api-testing.md) for any separately authorized manual checks on a disposable spreadsheet only.

## Task API rules from Phase 6

- Route `/api/tasks` through the shared validation middleware, task controller and `createTaskService` with injected task, project and user repositories. Keep routing lazy. Preserve the 11 managed fields, physical `taskFreq ` spacing, blank-ID options and unrelated records. Keep `log` independent.
- On creation trim names, descriptions and free-text types, apply defaults, and use the central frequency and status options. Allow repeated names. Frequency is metadata only. Keep the status and percentage [transition rules](README.md#status-and-completion) in `services/taskProgress.js`. Validate partial PUT against the latest merged record and persist only supplied and derived changes.
- Validate a real project, inclusive dates and up to 100 distinct real user UUIDs. Read users in one scan when needed. Keep `userIds` an array in the API and JSON text in one cell. Reject malformed assignments. Preserve numeric integer percentages. Search and filter before pagination, with numeric percentage sorting and ascending task UUID as tie-breaker.
- Block project date changes that would exclude an existing task with `PROJECT_DATE_CONFLICT`. Preserve project and user deletion conflicts. Reject writes if a relationship read fails. Never silently adjust dates, remove assignments or cascade deletes.
- Use `services/relationshipMutations.js` once around the checks and write for every task mutation, project date change, project deletion and user deletion. Keep standalone reads outside. Never nest service queues. Acquire either this queue or the email queue before the repository write queue, never in reverse. Release on failure. External writers, other processes and ambiguous outcomes remain outside these guarantees.
- Exercise concurrent mutations using deterministic synchronization and isolated fixtures. Keep the tracked default readonly. The user chose to retain readwrite on the disposable `wildTasks_TEST` file locally. Follow the [task guide](docs/task-api-testing.md) for manual testing. Never run live mutations from Cloud. Keep the original file protected. Keep field log edits independent of task relationships.

## Field log API rules from Phase 7

- Route `/api/logs` through the shared validation middleware, log controller and `createLogService`. Lazily inject only `repositories.logs`. Use the existing independent `log` tab and 13 columns. Preserve the physical `round ` header and blank-ID rows. Never infer project, task or user references.
- Keep field log responses private with `Cache-Control: no-store` even on errors. Avoid logging locations, survey data, descriptions or URLs. Use fictional observations only for tests. Do not fetch photo references or add uploads.
- Apply the [field validation rules](README.md#log-fields-and-storage). Keep survey values as strings and coordinates as finite numbers. Require both coordinates in one edit. Distinguish zero from the two empty strings used to clear a location. Reject embedded URL credentials, unknown fields and caller IDs.
- Use one scan for partial search, exact case-insensitive text filters, availability flags and totals. Sort coordinates numerically with blanks last and ascending UUID ties. Validate the merged record and persist only supplied fields.
- Queue log edits and deletions across service instances using their own `createMutationQueue()` instance before the repository write. Keep standalone reads independent. Never nest service queues. External edits and other processes remain outside this protection.
- Run the offline backend suite and frontend build from the root. Keep prior collections intact. Follow the [Phase 7 guide](docs/log-api-testing.md) for separately authorized manual checks using `wildTasks_TEST` only. Preserve the current run marker, verify ownership before changes and show a specific reason for every skipped Postman request. The tracked default stays readonly.

## Frontend foundation from Phase 8

- Keep the React shell in `frontend/src/components/layout/`. Register nested pages in `routes/AppRoutes.jsx` and maintain navigation labels, paths and icons in `config/navigation.js`. Keep titles, breadcrumbs, active links, the skip link and focus after navigation working for direct URLs and browser history.
- Use functional components and hooks apart from React's error boundary lifecycle. Reuse the Tailwind theme, bundled font and artwork, Lucide icons, common page headers and UI controls. Keep visible focus, accessible names, keyboard dismissal, focus return and mobile drawer behavior. Test common mobile, tablet and desktop sizes. Reuse `config/statusConfig.js` and keep the backend's original status strings.
- Use `services/apiClient.js` from frontend services. Read only public browser configuration. Prefer `VITE_API_URL` and preserve `VITE_API_BASE_URL` as a fallback. Keep credentials and database configuration in the backend. Pass AbortSignals, handle timeouts and safe validation details and discard stale results. Never retry writes automatically.
- Keep health checks in one shared layout hook. Only `GET /api/health` and `GET /api/health/database` are integrated in Phase 8. Distinguish an offline API from a database failure. Require both connection and schema success. Use manual refresh and avoid polling. Keep navigation usable offline. Do not present the placeholder profile or user type as authentication.
- Run `npm test --prefix frontend`, `npm test --prefix backend` and `npm run build --prefix frontend` from the root. Keep HTTP mocks isolated and use the [Windows guide](docs/frontend-layout-testing.md) for local browser checks. No spreadsheet mutation is needed for layout verification.

## Project frontend rules from Phase 9

- Keep `/projects` in the existing layout. Route project requests through `frontend/src/services/projectService.js` and the shared API client. Render actual API results. Use fixtures only in tests. Do not expose database configuration to the browser.
- Keep search debounced, pass supported filters, sort and pagination to Express and reset page when criteria change. Cancel obsolete reads, ignore stale responses and keep previous records only for the same query on refresh failure. Use project UUIDs as keys.
- Fetch the latest project for View and Edit. Share creation and editing validation. Preserve exact statuses, trimmed 1–150 character names and date-only ISO values. Same-day ranges are valid. Send only changed writable fields to partial PUT. Never supply or edit the ID.
- Require explicit named deletion confirmation. Preserve the draft on date conflicts. Leave all associated tasks alone. Await confirmation before updating the list, prevent duplicate submissions and never replay uncertain writes. Explain how to refresh and verify. Keep success, error and pending states accessible.
- Reuse the existing dialogs, status badges, table and pagination. Verify keyboard operation, long names and stacked mobile rows. Run the frontend and backend tests plus frontend build. Use the [Phase 9 guide](docs/project-frontend-testing.md) for manual Windows checks on `wildTasks_TEST` only. Do not run Cloud writes against Sheets. Phase 10 requires separate approval.

## User frontend rules from Phase 10

- Keep `/users` in the existing shell. Use `services/userService.js` and the shared API client with no-store requests. Display only `userId`, `email`, `mobile` `type`, `isActive` and `lastLoginAt` from the REST API. Never log contacts or search terms, persist records in browser storage or add client-side credentials. Keep the app on loopback.
- Preserve the shared `usePagedList`, `useRecordDialog` and response checks for Projects and Users. Keep search, type, sort, totals and paging server-driven. Cancel superseded reads. Retry reads only on request. Use UUID keys, fresh details before editing and explicit email-labelled delete confirmation with initial Cancel focus.
- Match the backend email and mobile validators. Normalize email, keep mobile strings intact, use lowercase type values and default to `user` only when creating. Never submit a UUID in a body. Skip unchanged PUTs and send only changed fields. Retain drafts on duplicate email. Leave tasks untouched on an assignment conflict. Never replay a write. Keep uncertainty guidance visible after closing the dialog.
- Verify both frontend modules, keyboard navigation, long emails and stacked mobile rows. Run both test suites and the frontend build. Use fictional contacts and isolated repositories in Cloud. Follow the [Windows guide](docs/user-frontend-testing.md) for manual tests on `wildTasks_TEST` only. Preserve the tracked readonly default. Begin Phase 11 only on a separate request.

## Task frontend rules from Phase 11

- Keep `/tasks` in the existing shell. Use the five task REST calls in `services/taskService.js`, the shared API client, response checks, `usePagedList` and `useRecordDialog`. Keep filtering, sorting and pagination server-driven. Preserve zero bounds and cancel obsolete reads.
- Resolve project names and user emails from complete paginated lookups shared by the page. Keep records in memory only. Never log or persist contacts, tasks or searches. Preserve selected IDs during search, refresh and failed lookups. Require an available project. Keep assignments distinct and limited to 100. Only send a replacement array when membership changes, including an explicit `[]` to clear.
- Fetch fresh task details before editing. Mirror the [Phase 6 rules](README.md#task-rest-api) for inclusive project dates, free-text type, optional description and progress transitions. Keep entered dates when changing the project. Reopening a completed task as Hold or In progress requires an explicit 0–99. Frequency is metadata only.
- Submit changed writable fields only. Require task-specific confirmation and verify the returned ID on deletion. Never cascade or automatically replay writes. Preserve drafts on correctable errors and keep ambiguous outcome guidance after dismissal.
- Preserve the accessible table and cards, progress values, keyboard controls and focus management. Run both test suites and the frontend build. Use the [Phase 11 Windows guide](docs/task-frontend-testing.md) only on the disposable `wildTasks_TEST` file. Cloud tests must stay isolated. Start Phase 12 only after separate approval.

## Field Log frontend rules from Phase 12

- Keep `/logs` independent of projects, users and tasks. Use `services/logService.js`, shared API and response checks, `usePagedList` and `useRecordDialog`. Preserve the existing 13 fields and the original spreadsheet headers. Field log IDs are immutable.
- Match the Phase 7 validators. Keep administrative areas and types free text, survey numbers as strings and coordinates as a numeric pair or two empty strings. Preserve zeros. Send changed fields only and both coordinates for any location change. Preserve explicit false availability filters.
- Request a single position only after the user chooses capture. Keep manual entry, permission feedback and draft review. Never track location, embed third-party photos or store field data in browser storage or logs. Validate photo URLs and use opener and referrer protections. Keep no-store behavior.
- Fetch fresh details for View and Edit. Require explicit named deletion, initial Cancel focus and response ID confirmation. Never replay a write automatically. Keep uncertain write warnings after dismissal.
- Run both test suites and the frontend build. Use fictional observations and synthetic coordinates in isolated Cloud checks. Follow the [Windows guide](docs/log-frontend-testing.md) on the disposable test file. Keep the app on loopback and await separate approval before Phase 13.

## Phase 13 dashboard rules

- Keep `/dashboard` and `GET /api/dashboard/summary` read-only and private to trusted local development. Use the shared API client and a lazy controller/service with one full scan per repository. Never cache snapshots in browser storage or expose raw observations, phone numbers or photo URLs.
- Keep filters scoped to task analytics, project task progress and user assignment counts. Keep global totals and independent logs clearly labeled. Use one injectable UTC date, include held deadlines, exclude completed deadlines and preserve the day 1–7 window.
- Distinguish completion rate from average task progress. Preserve zero and missing values, text chart equivalents and safe handling of missing links. Never present a failed read as zero activity. Do not infer history from row order.
- Run both test suites and the production build. Use isolated repositories in Cloud and follow [the dashboard guide](docs/dashboard-testing.md) for local checks.

## Permanent dashboard design preservation

Preserve the original wildTasks dashboard welcome banner, application aim, forest background artwork, logo and forest-green visual identity during future development unless the user explicitly requests their modification or removal. Integrate future functionality around these existing design elements.

## Phase 14 — identity and access

- Apply [the permission matrix](docs/authorization-matrix.md) to every new operation. Use authenticated server identity, scope before filtering or aggregation, and test direct API denial as well as the UI. Never trust browser roles or resource owners.
- Keep official Google verification, single-use challenges, session rotation, expiry, revocation, origin and custom header checks, no-store and rate limits. Never add bypass flags. Inject test identities only in isolated fixtures. Never log or persist tokens in browser storage.
- Preserve appended account and log metadata. No automatic migrations, self-registration, automatic promotion, ownership guessing or subject reassignment. Protect the last linked active admin and require explicit review for activation. See [migration](docs/phase-14-migration.md).
- Preserve global administrator analytics, personal scope, shared task progress rules and the original forest welcome design. Keep development on trusted loopback. Wait for approval before Phase 15.
