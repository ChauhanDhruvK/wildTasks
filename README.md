# wildTasks

wildTasks is a project and field operations management system for projects, tasks, users, and field logs.

## Phase 2 — read-only Google Sheets connectivity

The Phase 1 home page and Express health endpoint remain independent. Phase 2 adds a service account connection to Google Sheets API v4 and checks sheet metadata and headers for `projects`, `tasks`, `users`, and `log`. The backend starts without Google credentials. It contacts Google only when a database check is requested.

The integration has passed offline tests. Live connectivity requires a local key and Viewer access. See the [Phase 1 report](docs/phase-01-report.md) and [Phase 2 report](docs/phase-02-report.md).

## Technology and architecture

- **Frontend** uses React, JavaScript ES modules, Vite, and Tailwind CSS 4. The Tailwind Vite plugin processes the CSS import in `src/index.css`. React Router, Axios, and Lucide React are installed.
- **Backend** uses Node.js, CommonJS, Express, Helmet, CORS, dotenv, and Zod. `app.js` configures middleware and the health route. `server.js` starts the listener. Tests exercise the app on an ephemeral loopback port.
- **Data layer** uses `googleapis` with GoogleAuth, a cached service account client and the Sheets read-only scope. The health controller calls `backend/database/connection.js`. Schema definitions live in `backend/database/schemas/sheetSchemas.js`.

Future features will follow layered architecture and the repository pattern. Routes will pass requests to controllers, services will handle business rules, and repositories will handle persistence. Keep all Google authentication and API calls inside `backend/database/`. Never put credentials in frontend code or in `VITE_*` variables.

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
```

Tests use mocks. The separate `db:check` command requests live metadata and the first row of each expected tab. Exit code 0 means all four schemas matched. A nonzero exit means the check failed or could not run.

With the backend running, open <http://127.0.0.1:5000/api/health/database>. HTTP 200 confirms connectivity and matching headers. HTTP 503 with `connected: false` indicates an unavailable database. HTTP 503 with `connected: true` indicates missing tabs or mismatched headers. The application endpoint at <http://127.0.0.1:5000/api/health> stays independent.

## Current limitations

Phase 2 checks structure only. It trims header whitespace in memory, reads no record rows, and makes no repairs or writes. There are no record repositories, login flows or new frontend pages. Future repositories must ignore and preserve blank-ID reference rows in `tasks` and `users`. Store task `userIds` as a JSON array string in one cell when serialization is introduced.
