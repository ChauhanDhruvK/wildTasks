# wildTasks

wildTasks is a project and field operations management system for projects, tasks, users, and field logs.

## Phase 14 — authentication and authorization

Start with [Windows setup](docs/authentication-setup.md), [backup and migration](docs/phase-14-migration.md), [permissions](docs/authorization-matrix.md) and [verification](docs/authentication-testing.md). See the [implementation report](docs/phase-14-report.md). Earlier phase examples describe their original contracts. Use the current session, permissions and extended schemas for all business requests.

Google Identity Services supplies a credential bound to a one-use challenge. Express verifies it and links an active, pre-registered account. A server session governs the React shell and every protected API. Only application health is public among data and health routes. The login flow uses POST /api/auth/challenge and POST /api/auth/google. GET /api/auth/me restores identity. POST /api/auth/logout ends the session. Writes require the configured Origin and X-WildTasks header set to 1.

Administrators manage accounts and global data. Regular users see assigned tasks and related projects, edit shared progress and manage their own observations without deletion. Analytics follow the same scope. Use trusted loopback only. Never use the production spreadsheet for setup.

## Phase 13 — dashboard and analytics

Open the [dashboard](http://localhost:5173/dashboard) for a read-only snapshot. Select a total to open its management page. Refresh updates the summary independently of connection checks. See the [Windows guide](docs/dashboard-testing.md), [GET-only collection](docs/postman/wildTasks-phase-13.postman_collection.json) and [implementation report](docs/phase-13-report.md). The user confirmed Phase 11 and Phase 12 on Windows. Keep this application on trusted loopback interfaces.

### Dashboard API contract

`GET /api/dashboard/summary` accepts optional `projectId` and `userId` UUIDs and `taskStatus` (Yet to start, In progress, Hold or Completed). All supplied conditions must match the same task. User membership is exact. Omit keys for all. Unknown, repeated or malformed parameters return 400 `VALIDATION_ERROR`. Valid IDs with no matches yield an empty task selection. A required dataset failure rejects the whole request through centralized errors. Responses use `Cache-Control: no-store`.

HTTP 200 returns `success: true`, `message: "Dashboard retrieved successfully"` and `data` as follows. Counts are integers. Distributions are arrays of `{label, count}`. Project and task statuses and task frequencies include zero counts in schema order. Free text is trimmed and grouped case-sensitively, sorted by decreasing count then label. The UI renders a blank label as “Not specified”.

| Key in data | Contents |
| --- | --- |
| `generatedAt`, `asOfDate` | ISO UTC timestamp and its YYYY-MM-DD calendar date |
| `summary` | Global `totalProjects, totalUsers, totalTasks, totalLogs` |
| `projects` | Global `statuses, active, completed, completionRate, withTasks, withoutTasks` and `progress` array |
| `projects.progress[]` | `projectId, projectName, status, startDate, endDate` plus matching `total, completed, pending, averageCompletion` |
| `tasks` | Matching `total, completed, pending, assigned, unassigned, completionRate, averageCompletion`, distributions `statuses, frequencies, types`, `deadlines` and two preview arrays |
| `tasks.deadlines` | Pending counts `overdue, today, upcoming, later` |
| `tasks.overdue[]` and `tasks.upcoming[]` | `taskName, projectName, endDate, days, taskStatus, progress`. Absolute days and stored percentage. First five per list by earliest date then name |
| `users` | Global `admins, regular, withTasks, withoutTasks` and `workload` array |
| `users.workload[]` | `userId, email, type` plus matching `total, completed, pending, overdue` |
| `fieldLogs` | Global `withLocation, withoutLocation, withPhoto, withoutPhoto` and distributions `divisions, ranges, types, subtypes` |

- The four cards, project status, user population and log metrics always cover all records. Project and workload tables retain every row sorted by name or email. Their task columns reflect the selected subset, including co-assignees. Clear filters restores all tasks.
- Active means In progress. Completion rate is 100 × Completed count / group size. Average completion is the arithmetic mean of task percentages including zeros. Percentages round to one decimal. With no denominator the API returns `null` and the UI shows a dash or “No tasks”. Stored project status is independent of task progress.
- Pending includes Hold and excludes Completed. Compare end dates with the snapshot UTC day. Negative offsets are overdue, zero is today, days 1–7 are upcoming and day 8 onward is later. No history is inferred.
- A task with any stored assignee counts once as assigned and once per distinct known user in workload. Unresolved links still count in global tasks. They create no workload or project rows. Missing project names in previews are `null`. Assignment counts describe allocations only.
- Location requires two finite coordinates within latitude and longitude bounds. Zero is valid. A nonblank photo string counts as a reference. No image is fetched. Logs have no task relationships.
- `useDashboard` calls the frontend dashboard service via the shared client on mount, filter changes and manual refresh. It cancels superseded requests, validates snapshots through the service and flags stale results after a failed refresh. No browser persistence or polling. SVG rings and CSS bars have numeric text equivalents. Each bar group scales to its own largest count.
- The lazy Express route injects repositories into the aggregation service. Each request makes four concurrent full dataset reads, one per repository. Schema checks and retries can add Sheets requests. Maps and sets avoid per-row queries. Large sheets cost memory and quota. Concurrent edits can make the four reads disagree. There is no transaction across tabs.

### Phase 12 — field log management frontend

Open [Field Logs](http://localhost:5173/logs) to record observations, survey numbers, optional coordinates and photo references. Read the [Windows walkthrough](docs/log-frontend-testing.md) before trying writes on the disposable `wildTasks_TEST` spreadsheet. The [Phase 12 report](docs/phase-12-report.md) includes verification results and screenshots.

### Phase 11 — task management frontend

Open [Tasks](http://localhost:5173/tasks) after starting both servers to plan activities, assign users and update progress. The [Windows walkthrough](docs/task-frontend-testing.md) covers a complete test on the disposable `wildTasks_TEST` spreadsheet. The [Phase 11 report](docs/phase-11-report.md) records offline and browser results.

### Phase 10 — user management frontend

Open [Users](http://localhost:5173/users) to manage team contact details. The page uses all five existing User API endpoints. See the [Windows testing guide](docs/user-frontend-testing.md) for a safe walkthrough on `wildTasks_TEST` and the [Phase 10 report](docs/phase-10-report.md) for test results and screenshots. The user confirmed the Phase 10 Windows checks, including Google Sheets integration and project regression testing.

### Phase 9 — project management frontend

Open [Projects](http://localhost:5173/projects) after starting both servers. The list, details, creation, editing and deletion use the existing Project REST API. Read the [Windows project walkthrough](docs/project-frontend-testing.md) before trying writes. Use only the disposable `wildTasks_TEST` spreadsheet. The user confirmed Phase 9 locally on Windows, including CRUD and Google Sheets integration. See the [Phase 9 report](docs/phase-09-report.md) for verification and screenshots.

### Phase 8 — frontend layout and application structure

Open the [Windows walkthrough](docs/frontend-layout-testing.md) to run the workspace and check navigation. The [Phase 8 report](docs/phase-08-report.md) includes desktop and mobile screenshots. The dashboard provides module links and separate API and database checks. The user confirmed Phase 8 locally on Windows, including Google Sheets connectivity. Settings displays application information.

### Backend through Phase 7

The backend provides project, user, task and field log REST APIs with search, filtering, sorting and pagination. It uses the existing Google Sheets repositories in **readonly mode by default**. Sign-in requires a migrated writable test file. Database health requires a session.

The user confirmed local live verification of Phases 6 and 7 and chose to continue using the disposable `wildTasks_TEST` file in readwrite mode locally. Keep the original spreadsheet protected. The [Phase 7 report](docs/phase-07-report.md) records the isolated tests and status of live verification. See also [Phase 1](docs/phase-01-report.md), [Phase 2](docs/phase-02-report.md), [Phase 3](docs/phase-03-report.md), [Phase 4](docs/phase-04-report.md), [Phase 5](docs/phase-05-report.md) and [Phase 6](docs/phase-06-report.md).

## Technology and architecture

- **Frontend** uses React, JavaScript ES modules, Vite, and Tailwind CSS 4. The Tailwind Vite plugin processes the CSS import in `src/index.css`. React Router handles nested routes, Lucide provides icons and the centralized HTTP client uses native Fetch. Assets and DM Sans are local.
- **Backend** uses Node.js, CommonJS, Express, Helmet, CORS, dotenv, and Zod. `app.js` configures middleware, health routes and lazy project, user, task and field log routing. `server.js` starts the listener. Tests exercise the app on an ephemeral loopback port.
- **Data layer** uses `googleapis` with GoogleAuth, a lazy, cached service account client and a scope selected by access mode. The health controller calls `backend/database/connection.js`. Schema definitions live in `backend/database/schemas/sheetSchemas.js`.

Project, user, task and field log routes validate inputs with Zod. Controllers pass parsed data to services, which handle business rules through injected repositories. Each service works with logical records and UUIDs. Tests can inject isolated repositories with `createApp({ repositories })`. Keep Sheets service authentication and Sheets API calls inside `backend/database/`. Never put credentials in frontend code or in `VITE_*` variables.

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

Open <http://localhost:5173>. Vite uses strict port 5173 and proxies /api to the backend on 127.0.0.1:5000 during local development. Other builds retain VITE_API_URL and legacy VITE_API_BASE_URL support. Every VITE_* value is public.

To build and inspect the production bundle, run these commands in `frontend/`.

```sh
npm run build
npm run preview -- --port 5173 --strictPort
```

Stop the Vite development server before previewing on the same port. Use the same localhost origin. A future static host must serve `index.html` for client-side routes.

## Frontend foundation

`frontend/src/main.jsx` mounts `App` with React Strict Mode. `routes/AppRoutes.jsx` renders each page in the shared `AppLayout` outlet. `config/navigation.js` supplies links, icons and labels to the sidebar, shortcuts, document title and breadcrumb. Route changes move focus to main content. The layout stays mounted, so navigation does not repeat the health checks.

| Path | Current view |
| --- | --- |
| `/` | Redirect to `/dashboard` |
| `/dashboard` | Live summary cards, analytics, filters and connection status |
| `/projects` | Project list, search, filters, sorting, pagination and CRUD dialogs |
| `/users` | User list, email or mobile search, type filter, sorting, pagination and CRUD dialogs |
| `/tasks` | Task management, project and user selection, progress, filters and pagination |
| `/logs` | Field observations, area and availability filters, sorting, pagination and CRUD dialogs |
| `/settings` | Read-only application information |
| Any other path | 404 and return link |

### Shared UI

- `index.css` holds Tailwind theme tokens, green navigation, pale surfaces, spacing, focus rings and reduced motion rules. The sticky 248px sidebar collapses to 84px. Below 1024px a modal drawer replaces it. Escape, the backdrop, the close button or navigation dismisses the drawer.
- `components/layout/` holds navigation and the header. `components/common/` holds the page header, placeholder, connection status and rendering error boundary. `pages/` contains route views. Replace placeholders only when their phase is approved.
- `components/ui/` provides buttons, cards, labelled inputs, textareas and selects, badges, progress, empty and error states, dialogs, a table and pagination. Use a visible label and supply `hint` or `error` for fields. Pass `open`, `title` and `onClose` to Modal. ConfirmDialog uses `onCancel` and `onConfirm` and initially focuses Cancel. Both use native modal focus containment.
- DataTable accepts a caption, columns with `key`, `label` and optional `render(row)`, rows and a stable `rowKey`. Pagination takes one-based `page`, `totalPages` and `onPageChange`. StatusBadge uses exact project and task statuses, user types and frequencies from `config/statusConfig.js`. Unknown values use neutral styling. Labels convey meaning alongside color.

### API and connection checks

New modules should put REST calls in `services/` and consume them through hooks. Use the shared `services/apiClient.js`. For example, a cancellable read can use `await apiClient.get('health', { signal, timeout: 10000 })`. Paths are relative to the configured API root. The optional `query` object preserves zero and false and skips null and undefined. The client returns the full success envelope. Read the optional `data` property only when the endpoint supplies it.

The client also supports `post(path, body, options)`, `put(path, body, options)` and `delete(path, options)`. It sends JSON, handles HTTP errors, timeouts, cancellation and malformed responses, and exposes safe `ApiError` properties `status`, `code`, `message` and `errors` for field validation. The default timeout is 10 seconds per request. It never retries. Verify the current record after any uncertain write outcome before considering another write.

`hooks/useBackendHealth.js` owns one check per layout mount and explicit refresh. `services/healthService.js` checks `GET /api/health` first. Only after it succeeds does the client request `GET /api/health/database`. Both `connected` and `schemaValid` must be true for a healthy database. Failed or malformed database responses leave the backend marked connected. If the backend fails, the database is marked unchecked. Open the header status for details or use Refresh on the dashboard. Pending checks are cancelled on unmount or replacement. There is no quota-consuming background poll.

Run the offline checks from the root. The frontend uses Vitest, jsdom and React Testing Library with mocked network calls. No credentials or running servers are needed.

```sh
npm test --prefix frontend
npm test --prefix backend
npm run build --prefix frontend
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

See the [Google Sheets setup guide](docs/google-sheets-setup.md) for service account basics. For Phase 14 use only the disposable wildTasks_TEST file and follow [authentication setup](docs/authentication-setup.md). Viewer permission supports reads only.

Run the following from the project root. No running server is required for these commands.

```sh
npm test --prefix backend
npm run build --prefix frontend
npm run db:check --prefix backend
npm run db:repositories --prefix backend
```

Tests use mocks. The separate `db:check` command requests live metadata and the first row of each expected tab. The separate `db:repositories` command maps existing rows and checks record counts and blank-ID exclusion. It prints only counts and safe status messages. Both commands always use read-only access and exit with 0 on success or 1 on failure. The fixed read-only message from `db:check` describes the check itself. Neither command verifies write permission.

With the backend running, open <http://127.0.0.1:5000/api/health/database>. HTTP 200 confirms connectivity and matching headers. HTTP 503 with `connected: false` indicates an unavailable database. HTTP 503 with `connected: true` indicates missing tabs or mismatched headers. The application endpoint at <http://127.0.0.1:5000/api/health> stays independent.

## Projects frontend

- `ProjectsPage.jsx` keeps the current dialog and notification. `hooks/useProjects.js` owns list parameters, request cancellation, loading, errors, pagination and refresh. `services/projectService.js` uses the shared API client for all five project endpoints and checks the returned data before rendering or confirming a write.
- `components/projects/` contains ProjectFilters, ProjectTable, ProjectDialog, ProjectDetails, ProjectForm, shared project field helpers and responsive styles. A single table keyed by project UUID switches to stacked rows below 740px. Each action names its project. The mobile layout shows text beside action icons.
- Search waits about 300ms after typing. Filtering, sorting, totals and pagination run on the server. Name ascending and 10 rows are the defaults. Change page size to 25 or 50. Changes to search, filters, sort or size return to page 1. A failed manual refresh preserves the previous results for that query. A confirmed mutation reloads the list. Deleting the last item on a later page steps back to the nearest available page.
- View and Edit each load a current copy by UUID. The shared editor trims names, allows 1–150 characters, validates the four exact statuses and requires two ordered calendar dates. Same-day projects are valid. Dates use ISO strings and UTC display formatting to avoid a one-day shift. Only creation defaults to `Yet to start`. PUT sends only changed writable values. The form never submits the UUID.
- Cancel and Escape dismiss idle dialogs. While saving, duplicate submissions and dismissal are blocked. A task date conflict preserves the draft. A linked task prevents deletion. The frontend never changes related tasks. Success notices and errors use accessible status or alert text. If the outcome is uncertain, close the dialog, refresh and verify the project before deciding whether to retry. See the [manual guide](docs/project-frontend-testing.md#7-if-a-write-is-uncertain).

## Project REST API

Use `http://127.0.0.1:5000` locally. The [Windows and Postman guide](docs/project-api-testing.md) explains how to import the [Phase 4 collection](docs/postman/wildTasks-phase-04.postman_collection.json), verify reads and safely exercise writes on a separate test spreadsheet.

| Method and path | Success | Behavior |
| --- | --- | --- |
| `GET /api/projects` | 200 | Returns `data.items` and `data.pagination`, including empty results |
| `GET /api/projects/:id` | 200 | Retrieves a single project by UUID |
| `POST /api/projects` | 201 | Creates a project with a repository-generated UUID |
| `PUT /api/projects/:id` | 200 | Applies a nonempty partial update and preserves omitted fields |
| `DELETE /api/projects/:id` | 200 | Returns `data: { id, deleted: true }` if the project exists and has no related tasks |

Send JSON for creates and updates. A minimal create body looks like this.

```json
{
  "projectName": "TEST - Forest Survey Project",
  "startDate": "2027-01-01",
  "endDate": "2027-01-31"
}
```

- A project has `projectId`, `projectName`, `status`, `startDate` and `endDate`. Omit the ID from bodies. Unknown fields are rejected. Names are trimmed, must contain 1–150 characters and may repeat.
- Status values come from the existing schema. Choose `Yet to start`, `In progress`, `Hold` or `Completed`. Only POST defaults an omitted status to `Yet to start`.
- Both dates are required on creation. Use real calendar dates in `YYYY-MM-DD` format. The end must be on or after the start. PUT validates the final range after merging the supplied fields with the stored record.

Try `GET /api/projects?search=forest&status=In%20progress&page=1&limit=10&sortBy=startDate&sortOrder=desc`. Only the list route accepts query parameters. Supply each at most once.

| Parameter | Meaning | Default |
| --- | --- | --- |
| `search` | Case-insensitive substring of the project name | All names |
| `status` | Exact supported status | All statuses |
| `page` | Positive whole number | 1 |
| `limit` | Whole number from 1 through 100 | 10 |
| `sortBy` | `projectName`, `status`, `startDate` or `endDate` | `projectName` |
| `sortOrder` | `asc` or `desc` | `asc` |

One project scan supplies the filtered results, sorted by the requested field and then ascending UUID. Pagination includes `page`, `limit`, `totalItems` and `totalPages`. No matches means zero pages. A page past the end is empty and keeps the filtered totals.

The API returns `success`, `message` and `data` on success. Project errors include a safe `code` and `message`. HTTP 400 validation failures include field errors. A missing project returns 404. Related tasks block deletion with HTTP 409 and `PROJECT_HAS_TASKS`. No tasks are deleted. Read-only or denied writes return 403. Unavailability, quota and schema failures return 503. Duplicate IDs and uncertain writes return 500. On `AMBIGUOUS_WRITE_RESULT`, check the current record state before any retry. For a lost create response, compare the test sheet with its starting state. Names alone can be ambiguous.

## Users frontend

- `pages/UsersPage.jsx` coordinates the list, dialogs and accessible notifications. `components/users/` holds the filters, responsive table, type badge, details, form, validation and dialog. Each UUID identifies a row. Below 740px the table becomes stacked cards with labelled View, Edit and Delete buttons. Long emails wrap.
- `hooks/useUsers.js` uses the same `usePagedList` hook as Projects. Search waits about 300 ms. Express combines partial email or mobile matches with the selected type, then sorts and pages the entire result. Email ascending and 10 rows are the defaults. Mobile and type sorting, descending order and 25 or 50 rows are available. Criteria changes return to page 1. Clear filters resets the search and type. Refresh keeps usable results for the same query on failure.
- `services/userService.js` calls the [User REST API](#user-rest-api) through `apiClient.js`. It checks record fields, IDs, pagination and deletion confirmations. `hooks/useRecordDialog.js` coordinates fresh details for View and Edit, cancellation, retries for reads and protection against repeated writes. Both hooks and the checks in `services/responseChecks.js` are shared with Projects.
- `UserForm` trims and lowercases email, checks its format and 254-character limit, and keeps the trimmed telephone value as a string. Use 10 digits starting in 6–9 or a plus and 8–15 digits. Creation defaults to User. Edit sends only changed fields, with lowercase `user` or `admin` if the type changes. The backend owns the UUID and email uniqueness. Duplicate emails produce an inline error without losing the draft.
- Deletion names the email and focuses Cancel first. An assigned user cannot be deleted. No tasks are changed. Success reloads the current query and corrects the page if needed. A timeout, interrupted write or uncertain confirmation requires a manual refresh and verification before retrying. No writes are replayed.
- Contact data stays in React memory. Requests and user responses use `no-store`. Avoid recording request URLs, which can contain search terms, or sharing screenshots of real records. Keep both servers on loopback and use fictional data on the disposable spreadsheet for the [manual checks](docs/user-frontend-testing.md).

## User REST API

Use the [Phase 5 Postman collection](docs/postman/wildTasks-phase-05.postman_collection.json) with the [Windows testing guide](docs/user-api-testing.md). The guide uses temporary PowerShell settings for a disposable file. Keep the original spreadsheet readonly. Avoid sharing user responses, which contain contact information.

| Method and path | Success | Behavior |
| --- | --- | --- |
| `GET /api/users` | 200 | Returns `data.items` and `data.pagination`, excluding blank-ID references |
| `GET /api/users/:id` | 200 | Retrieves a user by UUID |
| `POST /api/users` | 201 | Returns the stored user and a generated UUID |
| `PUT /api/users/:id` | 200 | Applies only supplied writable fields |
| `DELETE /api/users/:id` | 200 | Returns `data: { id, deleted: true }` for an eligible user |

A minimal JSON creation request for the disposable test spreadsheet is shown below.

```json
{
  "email": "test.user@example.com",
  "mobile": "+12025550123"
}
```

- Supply a valid email of up to 254 characters after trimming and lowercasing. Duplicate checks normalize stored values too. Mobile numbers can repeat.
- Send `mobile` as a string. After trimming, accept a 10-digit Indian number starting with 6–9 or `+` followed by 8–15 digits. Keep all digits and the plus sign. Use no embedded spaces, dashes or parentheses.
- The optional `type` is `user` or `admin`. POST defaults to `user` with `isActive: false`. Administrators can manage activation and roles. Google subjects and last login timestamps are server-controlled.
- PUT requires at least one supplied field, for example `{"mobile":"+12025550124"}`. It preserves omitted fields and allows the current email. Never send `userId` in a body. Unknown fields are rejected.

Try `GET /api/users?search=example&type=user&page=1&limit=5&sortBy=email&sortOrder=desc`. Only the list route accepts query parameters. Unknown and repeated keys produce HTTP 400.

| Parameter | Meaning | Default |
| --- | --- | --- |
| `search` | Case-insensitive email substring or partial mobile string. Encode a literal plus as `%2B`. | All users |
| `type` | Exact `user` or `admin` | Both types |
| `page` | Positive integer | 1 |
| `limit` | Integer from 1 to 100 | 10 |
| `sortBy` | `email`, `mobile` or `type` | `email` |
| `sortOrder` | `asc` or `desc` | `asc` |

One repository scan supplies matching records and totals. Matching precedes sorting and pagination. Equal values use ascending `userId`. Empty results return HTTP 200 with zero pages. Pagination contains `page`, `limit`, `totalItems` and `totalPages`.

A missing UUID returns 404 with `USER_NOT_FOUND`. A normalized email conflict returns 409 with `DUPLICATE_EMAIL`. Exact membership in a task's `userIds` array blocks deletion with 409 and `USER_ASSIGNED_TO_TASKS`. A failed task lookup also blocks deletion. No tasks are modified. Project and user routes share validation and database error handling. On `AMBIGUOUS_WRITE_RESULT`, verify the current row before any retry.

The user service queues creation and email-changing updates across its instances in one Node.js process. Each queued operation checks existing addresses and waits for its write before releasing the next operation. Rejections release the queue too. The repository still handles physical writes in its own queue. Direct spreadsheet edits, other applications and multiple backend processes can bypass service-level uniqueness. Task assignments and user deletion now share a separate relationship queue.

## Tasks frontend

- `TasksPage.jsx` uses `useTasks` and the shared `usePagedList` for server-side queries. Search matches names, descriptions and types after 300 ms. Filter by project, status and frequency. Under **More filters**, choose an assigned user, enter an exact case-sensitive type or specify inclusive integer bounds, then choose **Apply filters**. Sort in either direction and choose 10, 25 or 50 rows per page. **Refresh** reloads tasks, projects and users.
- `useTaskLookups` reads every page of projects and users in batches of up to 100. The table, filters and dialogs share these records in memory. A changing count, duplicate ID or failed read offers a retry. Missing references stay visible. Project names that repeat include a short ID suffix. The selected project's dates appear under its name.
- `components/tasks/` holds the responsive table and cards, filters, progress display and dialogs. **View** and **Edit** fetch fresh data. Search assignees by email or mobile and select up to 100. Changing the search keeps selections. An edit sends the complete assignment array only if membership changes. **Clear assignments** sends `[]` when saved.
- `taskFields.js` validates the [task contract](#task-rest-api) and [progress transitions](#status-and-completion). Changing projects rechecks both dates without moving them. Selecting Completed sets 100. Reopening as Hold or In progress requires an explicit 0–99. Frequency is descriptive only.
- `services/taskService.js` uses the shared API client and checks the response, including the returned deletion ID. The shared dialog hook blocks duplicate submissions and dismissal during saves. After an uncertain write, refresh and verify before retrying. Never automatically repeat a mutation. Use fictional records with isolated repositories in Cloud. Keep task and contact data out of browser storage, logs and public deployments.

## Task REST API

Follow the [Windows and Postman guide](docs/task-api-testing.md) with the [Phase 6 collection](docs/postman/wildTasks-phase-06.postman_collection.json). Check the target file before any write. Use `wildTasks_TEST` only.

| Method and path | Success | Behavior |
| --- | --- | --- |
| `GET /api/tasks` | 200 | Returns `data.items` and `data.pagination`, including empty results |
| `GET /api/tasks/:id` | 200 | Retrieves the task by UUID |
| `POST /api/tasks` | 201 | Creates a task and returns the repository-generated `taskId` with the other fields |
| `PUT /api/tasks/:id` | 200 | Applies a nonempty partial update after validating the merged record |
| `DELETE /api/tasks/:id` | 200 | Returns `data: { id, deleted: true }` and leaves related records intact |

A creation request requires an existing project. Replace the example project UUID with the one returned by your test project POST. The project must span the task dates.

```json
{
  "taskName": "Forest area survey",
  "taskType": "Field Survey",
  "startDate": "2027-01-05",
  "endDate": "2027-01-10",
  "taskFreq": "Daily",
  "projectId": "11111111-1111-4111-8111-111111111111",
  "userIds": []
}
```

- Supply a trimmed `taskName` of 1–150 characters and a free-text `taskType` of 1–100. Names may repeat. Optional `desc` is trimmed and limited to 2,000 characters, defaulting to an empty string. Unknown fields and client-supplied `taskId` are rejected.
- Send real `YYYY-MM-DD` dates with project start ≤ task start ≤ task end ≤ project end. The project can have any status. Reassignment rechecks the full range. A project date change that would exclude even one task returns 409 `PROJECT_DATE_CONFLICT` and leaves all dates unchanged.
- `taskFreq` accepts Daily, Weekly, Monthly or Yearly. Surrounding whitespace on frequency and status is trimmed. Frequency is metadata only. No tasks are generated automatically.
- `userIds` accepts up to 100 distinct existing user UUIDs in a JSON array, default `[]`. Both user types are eligible. PUT replaces the entire supplied array. Send `[]` to clear it. Each ID must match its stored value. The repository stores the array as JSON in a single cell and keeps `taskCompletedPercentage` numeric.
- Missing tasks, projects or assignees return 404 with `TASK_NOT_FOUND`, `PROJECT_NOT_FOUND` or `ASSIGNED_USER_NOT_FOUND`. Bad input or out-of-project dates return 400 with `VALIDATION_ERROR` or `TASK_DATE_OUTSIDE_PROJECT`. Failed relationship lookups block writes. Related tasks block project and user deletion. Nothing cascades to the independent field log.

### Status and completion

POST starts from `Yet to start` and 0. PUT starts from the existing pair. The same rules apply to both. `taskCompletedPercentage` is an integer JSON number from 0 to 100.

| What the caller supplies | Result |
| --- | --- |
| Neither progress field | Keep the starting pair |
| Only `taskStatus` of `Completed` or `Yet to start` | Set 100 or 0, respectively |
| Only `In progress` or `Hold` | Keep 0–99. At 100, supply a new percentage too |
| Only 100 | Set `Completed` |
| Only 1–99 | Keep `Hold` if already on hold. Otherwise set `In progress` |
| Only 0 | Keep `In progress` or `Hold`. Completed and unstarted tasks become or stay `Yet to start` |
| Both fields | Accept only `Yet to start` at 0, `In progress` or `Hold` at 0–99, and `Completed` at 100 |

Conflicting pairs return 400 `TASK_PROGRESS_CONFLICT`. For example, `{"taskCompletedPercentage":50}` reopens a completed task as `In progress`. To reopen it on hold, send `{"taskStatus":"Hold","taskCompletedPercentage":50}`. Other omitted fields are preserved.

### Task queries

Try `GET /api/tasks?search=survey&taskFreq=Daily&minPercentage=25&maxPercentage=75&sortBy=taskCompletedPercentage&sortOrder=desc`. Use each supported key once on the list route. Repeated and unsupported parameters return 400.

| Parameter | Rule |
| --- | --- |
| `search` | Case-insensitive substring of name, description or task type |
| `projectId`, `userId` | Exact project UUID or exact membership in assignments |
| `taskStatus`, `taskFreq`, `taskType` | Exact match after trimming the query value |
| `minPercentage`, `maxPercentage` | Inclusive integers from 0 to 100 with minimum ≤ maximum |
| `sortBy` | `taskName` (default), `startDate`, `endDate`, `taskType`, `taskFreq`, `taskStatus` or `taskCompletedPercentage` |
| `sortOrder` | `asc` (default) or `desc` |
| `page`, `limit` | Positive integers, default 1 and 10. Maximum limit is 100 |

One scan supplies all matching rows and totals. Text sorting ignores case, dates sort chronologically, percentages sort numerically and ties use ascending `taskId`. Pagination follows filtering and sorting. Unmatched valid UUIDs return an empty page and zero totals.

### Coordinating related writes

All task writes, project date changes, project deletion and user deletion share one FIFO queue per backend process. Read the latest related records, validate and await the write while holding one place in that queue. List and detail reads remain independent. User email changes use a separate queue. A service acquires at most one of these queues before calling a repository. The repository may queue its own physical write and never calls back into a service queue. Success and failure both release the next operation.

Other processes, direct edits and external applications can change Sheets between checks and writes. There is no distributed lock or relational transaction. An ambiguous write may still take effect. Check the actual record before any retry.

## Field Logs frontend

`FieldLogsPage` uses `useLogs` and `usePagedList` for the current query. `services/logService.js` calls the five existing log endpoints through the shared no-store API client. It validates pagination, IDs, coordinates, photo references and deletion confirmation. `components/logs/` contains the responsive table and cards, filters, details, dialog, form and field rules. View and Edit read the latest record. Edit sends only changed fields, with coordinates always sent together.

- Search by part of a text field, including description or survey number. After 300 ms the client queries the full dataset. Enter exact division, range or type values and choose **Apply filters**. **More filters** adds round, beat, village, survey number, subtype and location and photo availability. Matching ignores case. Sorting and pagination use Express. **Refresh** repeats the current query.
- Administrative and observation categories are free text. Follow the [Phase 7 contract](#field-log-rest-api) and keep survey numbers as text. Use a pair of decimal numbers or leave both blank. Zero is valid. Clearing a saved location sends two empty strings.
- **Use Current Location** asks the browser for one position only on request. Use HTTPS or localhost. Review the draft before saving. **Copy Coordinates** writes to the device clipboard only when chosen. Avoid real coordinates during tests. Keep observations out of logs and persistent storage.
- Supply at most one HTTP(S) photo reference without credentials. There is no automatic photo download. Opening the link visits an external site. No file uploads, maps or tracking are provided.
- The shared dialog hook prevents duplicate submissions and blocks dismissal while saving. Confirm the record before deleting. If a write is uncertain, refresh and verify before retrying. Automated checks use mocks or isolated repositories.

## Field log REST API

Field observations are independent of projects, tasks and users. The API at `http://127.0.0.1:5000/api/logs` uses the existing `logs` repository and singular `log` tab. Field log responses include `Cache-Control: no-store`. Keep the server private and avoid sharing observation data or sensitive coordinates.

| Method and path | Success | Result |
| --- | --- | --- |
| `GET /api/logs` | 200 | Items and pagination, including empty pages |
| `GET /api/logs/:id` | 200 | One observation by UUID |
| `POST /api/logs` | 201 | Observation with a repository-generated UUID |
| `PUT /api/logs/:id` | 200 | Full observation after a nonempty partial update |
| `DELETE /api/logs/:id` | 200 | `data: { id, deleted: true }` for that observation only |

Example creation body for a disposable test file

```json
{
  "div": "Test Division",
  "range": "Test Range",
  "round": "Test Round",
  "beat": "Test Beat",
  "surveyno": "00125/2",
  "logType": "Forest Survey",
  "desc": "Fictional field observation.",
  "lat": 0,
  "long": -72.654321,
  "photo": "https://example.com/test-photo.jpg"
}
```

### Log fields and storage

All input text is trimmed. Required text must remain nonempty. Repeated observations are allowed. Unknown keys and supplied IDs are rejected. PUT preserves omissions and validates the merged record. Optional fields default to `""` for compatibility with existing empty cells.

| Fields | Validation and storage |
| --- | --- |
| `id` | Immutable UUID in A |
| `div`, `range`, `round`, `beat` | Required strings of up to 150 characters each in B–E. The existing `round ` header is normalized only in memory |
| `village` | Optional text up to 150 characters in F |
| `surveyno` | Optional string up to 100 characters in G. Send quotes to keep leading zeros, slashes and hyphens |
| `logType`, `logSubType` | Free text up to 100 characters each in H–I. Only the type is required |
| `desc` | Required text up to 2,000 characters in J |
| `lat`, `long` | Optional numeric pair in K–L. Latitude −90 to 90 and longitude −180 to 180, inclusive |
| `photo` | Optional single HTTP or HTTPS URL up to 2,048 characters in M. Embedded credentials, data URLs, other schemes and uploads are rejected |

No administrative hierarchy or category list is assumed. The server stores the photo reference without fetching it. Use a plain URL without access tokens. The existing RAW writes preserve string identifiers and numeric coordinates. No application rounding is applied. Google Sheets and JavaScript number precision still apply.

- Set or replace both coordinates with JSON numbers in the same request. `{"lat":0,"long":0}` is a real location.
- Omit both fields to leave them unchanged on PUT. Clear both with `{"lat":"","long":""}`. Responses return two empty strings when the location is absent. A single coordinate, mixed pair, numeric string or null is invalid.
- Clear optional text with an empty string. A valid update only writes supplied fields. Invalid stored records, including incomplete location pairs, can block a read with `INVALID_RECORD`.

### Log queries and write safety

Try `GET /api/logs?search=survey&hasLocation=true&hasPhoto=false&sortBy=lat&sortOrder=desc&page=1&limit=5`. Only list requests accept query keys. Unknown or repeated keys return HTTP 400.

| Parameter | Behavior |
| --- | --- |
| `search` | Case-insensitive substring of any text filter field or `desc` |
| `div`, `range`, `round`, `beat`, `village`, `surveyno`, `logType`, `logSubType` | Trimmed case-insensitive exact matches. Filters combine with AND |
| `hasLocation`, `hasPhoto` | Each accepts lowercase `true` or `false`. Zero counts as present |
| `sortBy` | One of the eight text filters, `lat` or `long`. Default `logType` |
| `sortOrder` | `asc` by default or `desc`. Coordinates sort numerically. Blanks sort last in either direction and equal values use ascending UUID |
| `page`, `limit` | Positive integers, default 1 and 10. Maximum limit 100 |

One scan supplies matching records and totals. Filtering precedes sorting and pagination. The response includes `items` and `pagination` with `page`, `limit`, `totalItems` and `totalPages`. Missing records return HTTP 404 `LOG_NOT_FOUND`. Invalid requests return 400. The existing 403, 500 and 503 database safeguards apply.

Log edits and deletions share a dedicated process-wide queue around the latest read, validation and write. Standalone reads stay outside. The repository serializes physical writes. Direct edits, other applications and separate processes can still race these operations. Sheets provides no transactional guarantees across requests. Reconcile uncertain writes by UUID and run marker before retrying.

### Test the log API

Run `npm test --prefix backend` and `npm run build --prefix frontend` from the root. For manual verification, follow the [Windows guide](docs/log-api-testing.md) and import the [Phase 7 Postman collection](docs/postman/wildTasks-phase-07.postman_collection.json). Check the actual `wildTasks_TEST` file ID, Editor sharing and readwrite mode before mutations. Use No environment, keep IDs local, and inspect Postman Console if a request is skipped. Only delete a record that matches both the current run marker and the captured UUID.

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
- `GOOGLE_SHEETS_ACCESS_MODE=readonly` is the default. Mutations fail with `DATABASE_READ_ONLY`. For authorized manual tests, switch to a separate test spreadsheet, grant Editor permission on that file alone, set `GOOGLE_SHEETS_ACCESS_MODE=readwrite` in `backend/.env`, and restart the backend. See [access mode instructions](docs/google-sheets-setup.md#15-select-the-access-mode).
- A single process queues mutations. Each operation checks the current schema and resolves physical positions afresh. Updates touch only supplied cells. Deletes recheck the current ID and refuse rows containing unmanaged values or formulas. Sheets has no full relational transactions. Other editors and processes can still change a row between the last check and the write.
- Retryable reads have at most three attempts. Writes are sent once. If a write returns `AMBIGUOUS_WRITE_RESULT`, use `error.attemptedId` internally to re-read and reconcile before deciding whether to act. See [safe recovery](docs/google-sheets-setup.md#17-recover-from-an-uncertain-write).

## Current limitations

Filtering, sorting and pagination run in memory after reading the managed range. A malformed application record can prevent a scan even if that record would be filtered out. The database health check validates headers only. Counts require the separate repository command.

The backend includes health, dashboard, project, user, task and field log endpoints. Projects, Users, Tasks and Field Logs have editing interfaces. Maps, continuous GPS tracking, photo uploads, background notifications, and automatic scheduling remain unavailable. A successful health check does not establish write access.
