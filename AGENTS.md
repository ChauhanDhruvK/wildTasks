# wildTasks development instructions

- Implement only the phase the user requests. Preserve working behavior and avoid unrelated changes.
- Use JavaScript throughout. Use ES modules in the React frontend with Vite and Tailwind CSS, and CommonJS in the Node.js and Express backend. Do not introduce TypeScript.
- Follow layered architecture and the repository pattern. Route requests to controllers, keep business logic in services, and put persistence behind repositories.
- Use Google Sheets API v4 for persistence. Keep all Sheets API operations and authentication inside `backend/database/`. Never expose Google credentials to the frontend or commit credential files.
- Preserve the existing `projects`, `tasks`, `users`, and `log` entities, columns, and records. Do not introduce MongoDB or SQL databases.
- Never run destructive tests against the live spreadsheet. Use isolated fixtures or test doubles for data changes.
- Run relevant tests after each implementation phase. For Phase 1, run `npm test` in `backend/` and `npm run build` in `frontend/`.
- Report errors, failed checks, and incomplete work honestly.

## Database rules

- Preserve original tab names, headers, spacing, column order, data and reference rows. Normalize header names with `trim()` in memory only. Report schema mismatches without automatically repairing the spreadsheet.
- When reading records in a repository, ignore rows with empty or whitespace-only primary IDs. Preserve the frequency, status and role reference rows in `tasks` and `users`.
- Keep Google-specific authentication, scopes and Sheets operations inside `backend/database/`. Use Viewer access and only the read-only Sheets scope in Phase 2.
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
- Check project existence and related tasks before deletion. Fail closed if the lookup fails. Return `PROJECT_HAS_TASKS` with HTTP 409 if tasks exist. Never cascade. These checks and writes are separate operations that can race with other writers.
- Return only requested project fields or the documented deletion result on success. Keep error responses and logs free of records, credentials and provider details. Never replay ambiguous writes.
- Keep the unauthenticated API on loopback until authentication and authorization are implemented in Phase 14. Use the [manual guide](docs/project-api-testing.md) and a separate test spreadsheet for any authorized manual write checks. Never run the collection against the live database.

## User API rules from Phase 5

- Route `/api/users` through the existing validation middleware, user controller and injected `createUserService`. Use only the existing `userId`, `email`, `mobile` and `type` columns. Keep the project and user routers lazy and share the repository factory per application.
- Accept only schema-defined types. Default to `user` on creation only. Both `admin` and `user` are metadata. Never use this field as authorization. Keep authentication and authorization reserved for Phase 14. Restrict the development API to localhost and keep contact information out of logs and errors.
- Keep mobiles as strings with their plus signs and leading zeros. Trim and lowercase supplied emails. Compare stored email addresses the same way without rewriting unrelated cells. Reject duplicate addresses with `DUPLICATE_EMAIL`. Exclude the current user on updates. Send only validated supplied fields for a partial PUT.
- Keep the normalized uniqueness check and repository write together in the process-wide email queue for creates and email changes. A rejection must release the queue. Never reacquire the repository's own queue. Other applications, external editors and separate processes can bypass this protection.
- Use `tasks.findByField('userIds', id)` for exact membership before deleting a user. Block deletion on a failed read or an assignment. Preserve all tasks. The lookup and deletion are separate operations and can race with concurrent assignments.
- Keep project and user list defaults and paging behavior aligned using the shared list validators and sorting helper. Exercise user changes with isolated fixtures. Follow the [user API guide](docs/user-api-testing.md) for any separately authorized manual checks on a disposable spreadsheet only.
