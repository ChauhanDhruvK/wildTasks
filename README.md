# wildTasks

wildTasks is a project and field operations management system for projects, tasks, users, and field logs.

## Phase 3 — repositories and CRUD

The backend now provides four repositories for internal use. The default is **read-only**. The existing home page, `GET /api/health` and `GET /api/health/database` remain independent of repository writes. No entity routes or frontend features were added.

The user verified the Phase 2 connection and header checks on Windows. The Phase 3 Cloud tests use offline data. See the [Phase 1 report](docs/phase-01-report.md), [Phase 2 report](docs/phase-02-report.md) and [Phase 3 report](docs/phase-03-report.md) for the separate results.

## Technology and architecture

- **Frontend** uses React, JavaScript ES modules, Vite, and Tailwind CSS 4. The Tailwind Vite plugin processes the CSS import in `src/index.css`. React Router, Axios, and Lucide React are installed.
- **Backend** uses Node.js, CommonJS, Express, Helmet, CORS, dotenv, and Zod. `app.js` configures middleware and the health route. `server.js` starts the listener. Tests exercise the app on an ephemeral loopback port.
- **Data layer** uses `googleapis` with GoogleAuth, a lazy, cached service account client and a scope selected by access mode. The health controller calls `backend/database/connection.js`. Schema definitions live in `backend/database/schemas/sheetSchemas.js`.

The backend follows layered architecture. Future services can depend on the repository contract without handling Google clients, tab IDs or row coordinates. Keep all Google authentication and API calls inside `backend/database/`. Never put credentials in frontend code or in `VITE_*` variables.

## Installation

Use Node.js 24 and npm 11 to match the tested setup. Run the following commands from the project root. The copy commands preserve existing local settings.

**Linux**

```sh
npm ci --prefix frontend
npm ci --prefix backend
test -f frontend/.env || cp frontend/.env.example frontend/.env
test -f backend/.env || cp backend/.env.example backend/.env
```

**Windows PowerShell**

```powershell
npm ci --include=dev --prefix frontend
npm ci --include=dev --prefix backend
if (-not (Test-Path frontend/.env)) { Copy-Item frontend/.env.example frontend/.env }
if (-not (Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

The two applications have separate lockfiles. Git ignores local environment files, credentials, dependencies, and build artifacts.

## Run the frontend

From the project root, run the following commands.

```sh
cd frontend
npm run dev
```

Open <http://localhost:5173>. Use this exact origin for the backend's default CORS policy. The frontend configuration reserves `http://localhost:5000/api` as the API base URL.

To build and inspect the production bundle, run these commands in `frontend/`.

```sh
npm run build
npm run preview
```

## Run the backend

In a separate terminal, start from the project root.

```sh
cd backend
npm run dev
```

Use `npm start` to run without automatic restarts. The default listener is `127.0.0.1:5000`. Run `npm test` in `backend/` to run the HTTP tests without a separate server.

Check the running server from another terminal. On Windows PowerShell, use `curl.exe` in the command below.

```sh
curl -i http://127.0.0.1:5000/api/health
```

A healthy server returns HTTP 200 with this JSON body.

```json
{
  "success": true,
  "message": "wildTasks backend is running"
}
```

## Configure and verify Google Sheets

Follow the [Google Sheets setup guide](docs/google-sheets-setup.md) for Windows PowerShell or Linux. Enable Google Sheets API, create a service account, and share the existing wildTasks spreadsheet with that account as a **Viewer**. Store its approved JSON key privately as `backend/credentials.json`. In `backend/.env`, set `SPREADSHEET_ID` to the spreadsheet ID from its URL and `GOOGLE_APPLICATION_CREDENTIALS=./credentials.json`. Relative key paths resolve from `backend/`. Restart after changing the settings.

Run the following from the project root. No running server is required for these commands.

```sh
npm test --prefix backend
npm run build --prefix frontend
npm run db:check --prefix backend
npm run db:repositories --prefix backend
```

Tests use mocks. The separate `db:check` command requests live metadata and the first row of each expected tab. The separate `db:repositories` command maps existing rows and checks record counts and blank-ID exclusion. It prints only counts and safe status messages. Both commands always use read-only access and exit with 0 on success or 1 on failure.

With the backend running, open <http://127.0.0.1:5000/api/health/database>. HTTP 200 confirms connectivity and matching headers. HTTP 503 with `connected: false` indicates an unavailable database. HTTP 503 with `connected: true` indicates missing tabs or mismatched headers. The application endpoint at <http://127.0.0.1:5000/api/health> stays independent.

## Repository contract

Use the CommonJS factory from the backend. This read example returns up to ten matching tasks.

```js
const { createRepositories } = require('./database/repositories');

async function readTasks(projectId) {
  const { tasks } = createRepositories();
  return tasks.getAll({ filter: { projectId }, sortBy: 'startDate', limit: 10 });
}
```

The factory supplies `projects`, `tasks`, `users` and `logs` (the `log` tab). Each extends `SheetRepository` and uses a shared client provider and schema validator. Tests can inject a client and connection or explicitly construct `new InMemoryRepository({ schema, records })` with logical fixtures. The memory adapter returns independent copies. Production never falls back to it.

All seven methods return promises. Records use primary IDs, independent of their physical location.

| Method | Result and behavior |
| --- | --- |
| `getAll(options = {})` | Returns an array, empty when no records match. All `filter` fields must match. Optional scalar `sortBy` and `direction` (`asc` or `desc`, blanks last) precede nonnegative integer `offset` and `limit`. |
| `getById(id)` | Returns the record or `null`. IDs are compared as trimmed strings. Duplicate IDs fail the read. |
| `create(data)` | Generates a server-side ID via `crypto.randomUUID()` and returns the complete record. Supplying the primary key is rejected. |
| `update(id, data)` | Returns the updated record. Only supplied fields change. The ID is immutable. |
| `delete(id)` | Returns `{ id, deleted: true }`. No relationship checks or cascade deletion. |
| `findByField(field, value)` | Returns all matches. Uses strict, case-sensitive scalar equality or exact array membership for `userIds`, as does `filter`. |
| `count()` | Returns the number of application records, excluding headers, empty rows and reference rows. |

Supply at least one managed non-ID field for a create or patch. Missing fields on creation default to an empty string or an empty array. Unknown or immutable fields raise `INVALID_FIELD`. Invalid input, query options or malformed data raise `INVALID_RECORD`. Missing update or delete targets raise `RECORD_NOT_FOUND`. Duplicate IDs and schema drift fail with `DUPLICATE_PRIMARY_ID` and `SCHEMA_MISMATCH`.

## Mapping and write safety

- Header names are trimmed in memory only. The mapper follows the validated column order, skips blank primary IDs before parsing and never rewrites the frequency, status or role reference rows. Missing trailing cells, zero, empty strings and supported booleans are preserved.
- Mobile and survey numbers are strings. Store them as text in Sheets to preserve leading zeros. `userIds` occupies one cell as a JSON array of strings. An empty cell reads as `[]`. Invalid JSON is rejected.
- Write dates as `YYYY-MM-DD`. Native Sheets dates are read as whole serial days. ISO text and unambiguous numeric calendar text are supported. Ambiguous dates and malformed numbers fail explicitly. See the [mapping guide](docs/google-sheets-setup.md#16-mapping-existing-rows).
- `GOOGLE_SHEETS_ACCESS_MODE=readonly` is the default. Mutations fail with `DATABASE_READ_ONLY`. For authorized writes, change the service account's file permission from Viewer to Editor, set `GOOGLE_SHEETS_ACCESS_MODE=readwrite` in `backend/.env`, and restart the backend. See [access mode instructions](docs/google-sheets-setup.md#15-select-the-access-mode).
- A single process queues mutations. Each operation checks the current schema and resolves physical positions afresh. Updates touch only supplied cells. Deletes recheck the current ID and refuse rows containing unmanaged values or formulas. Sheets has no full relational transactions. Other editors and processes can still change a row between the last check and the write.
- Retryable reads have at most three attempts. Writes are sent once. If a write returns `AMBIGUOUS_WRITE_RESULT`, use `error.attemptedId` internally to re-read and reconcile before deciding whether to act. See [safe recovery](docs/google-sheets-setup.md#17-recover-from-an-uncertain-write).

## Current limitations

Filtering, sorting and pagination run in memory after reading the managed range. A malformed application record can prevent a scan even if that record would be filtered out. The database health check validates headers only. Counts require the separate repository command. Business rules, relationship checks, entity HTTP endpoints and user authentication remain outside this phase.
