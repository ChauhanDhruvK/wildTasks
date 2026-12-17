# wildTasks development instructions

- Implement only the phase the user requests. Preserve working behavior and avoid unrelated changes.
- Use JavaScript throughout. Use ES modules in the React frontend with Vite and Tailwind CSS, and CommonJS in the Node.js and Express backend. Do not introduce TypeScript.
- Follow layered architecture and the repository pattern. Route requests to controllers, keep business logic in services, and put persistence behind repositories.
- Use Google Sheets API v4 for persistence. Keep all Sheets API operations and authentication inside `backend/database/`. Never expose Google credentials to the frontend or commit credential files.
- Preserve the existing `projects`, `tasks`, `users`, and `log` entities, columns, and records. Do not introduce MongoDB or SQL databases.
- Never run destructive tests against the live spreadsheet. Use isolated fixtures or test doubles for data changes.
- Run relevant tests after each implementation phase. For Phase 1, run `npm test` in `backend/` and `npm run build` in `frontend/`.
- Report errors, failed checks, and incomplete work honestly.
