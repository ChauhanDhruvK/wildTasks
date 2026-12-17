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
- When reading records in a future repository, ignore rows with empty or whitespace-only primary IDs. Preserve the frequency, status and role reference rows in `tasks` and `users`.
- Keep Google-specific authentication, scopes and Sheets operations inside `backend/database/`. Use Viewer access and only the read-only Sheets scope in Phase 2.
- Never expose credentials, private keys, tokens, credential paths, raw provider errors or record contents in logs or HTTP responses. Keep local settings and keys out of Git.
- Never run destructive tests against the live spreadsheet. Automated tests must use mocks. Run `npm test --prefix backend` and `npm run build --prefix frontend` from the root. Use `npm run db:check --prefix backend` separately for read-only verification, and distinguish mock results from live results.
