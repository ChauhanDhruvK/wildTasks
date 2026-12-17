# wildTasks

wildTasks is a project and field operations management system for projects, tasks, users, and field logs.

## Phase 1

This phase provides a temporary home page and an Express health check. Each app runs independently. The page confirms that the frontend loaded. It does not poll the API. The health check verifies the HTTP server only.

Google Sheets access, data operations, user authentication, and dashboard pages are outside this phase. No Google credentials are needed. See the [Phase 1 report](docs/phase-01-report.md) for verification results.

## Technology and architecture

- **Frontend** uses React, JavaScript ES modules, Vite, and Tailwind CSS 4. The Tailwind Vite plugin processes the CSS import in `src/index.css`. React Router, Axios, and Lucide React are installed.
- **Backend** uses Node.js, CommonJS, Express, Helmet, CORS, dotenv, and Zod. `app.js` configures middleware and the health route. `server.js` starts the listener. Tests exercise the app on an ephemeral loopback port.
- **Data layer** is reserved for Google Sheets API v4. The existing entities are `projects`, `tasks`, `users`, and `log`. The `googleapis` package is installed and unused in Phase 1.

Future features will follow layered architecture and the repository pattern. Routes will pass requests to controllers, services will handle business rules, and repositories will handle persistence. Keep all Google authentication and API calls inside `backend/database/`. Never put credentials in frontend code or in `VITE_*` variables.

## Installation

Use Node.js 24 and npm 11 to match the tested setup. Run these commands from the project root. The last two commands create local configuration files only if missing.

```sh
npm ci --prefix frontend
npm ci --prefix backend
test -f frontend/.env || cp frontend/.env.example frontend/.env
test -f backend/.env || cp backend/.env.example backend/.env
```

The two applications have separate lockfiles. Git ignores local environment files, credentials, dependencies, and build artifacts. Do not create a credentials file for Phase 1.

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

Check the running server from another terminal.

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
