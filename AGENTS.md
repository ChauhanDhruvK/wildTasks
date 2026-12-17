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
