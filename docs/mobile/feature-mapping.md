# Web-to-mobile feature map

[Analysis report](phase-01-report.md) · [Architecture](mobile-architecture.md) · [Offline rules](offline-sync-design.md)

Baseline `9bf7a97`. The web column describes the checked-in application. Mobile entries are proposed acceptance criteria. Full parity means every **authorized** workflow is available online. Offline access is a separate, narrower capability pending security approval.

## Screens and permissions

| Web route and source under frontend/src | Native workflow | Offline policy |
|---|---|---|
| `/`, `/login`, routes/AppRoutes and pages/LoginPage | Restore session before navigation. Show the branded login, authorized-account explanation, Google button, retry and cancellation. Signed-in users land on Dashboard. | First sign-in and account change online only. Unlock a previously authorized cache only under the approved lease. |
| `/dashboard`, DashboardPage | Keep the date, two-tone “Welcome to wildTasks”, forest scene and “Manage forest projects, coordinate your team, and track field observations in one place.” Keep refresh, timestamp and connection details separate from analytics. | Timestamped authorized snapshot only if permitted. Keep the banner when data fails. |
| `/projects`, ProjectsPage | Searchable cards, dates, status, details and refresh. Admins add, partially edit and confirm deletion. Members read projects linked by assigned tasks. | Scoped cached reads. Changes online. |
| `/users`, UsersPage | Admin directory, details, creation, partial editing, activation, role, last login and protected deletion. Preserve email normalization, locked linked address and duplicate feedback. | Online only. Never replicate a directory for regular users. |
| `/tasks`, TasksPage | Admin CRUD with project picker, multi-assignment, dates, type, frequency and progress. Members see assignments and can change shared status/percentage only. | Cached assignments and pending progress after sync gate. Structural changes online. |
| `/logs`, FieldLogsPage | Search, detail, manual coordinates and reference URL. Admins manage all logs. Members create, read and edit own logs only. Keep unowned legacy rows admin-only. | Authorized observations and private drafts. Queue owned edits only after sync gate. Deletes online. |
| `/profile`, ProfilePage and ProfileMenu | Read own registered email, mobile, type and ID. Sign out, clear protected state and reset navigation history. | Local lock/wipe always available. Remote revocation needs a connection. |
| `/settings`, SettingsPage | Admin-only read-only app/environment and connection-check information. Place device permissions and sync preferences in a separate personal area. | Non-secret local information only. |
| `/access-denied` (inline), `*` (NotFoundPage) | Explain restricted access, invalid link or missing item and offer safe return to dashboard. Recheck all incoming links. | Avoid disclosing whether a restricted item exists. |

### Dashboard acceptance checks

- Admin overview has four linked totals, project and task status distributions, completion rate versus mean progress, frequency and task type, project progress, deadline previews, user workload and role counts. Field logs include coordinate and photo coverage, division, range, type and subtype.
- `GET /api/dashboard/summary` accepts `projectId`, `userId` and `taskStatus`. Preserve task-derived filter scope. Overall totals, project status and independent log metrics stay scoped to the actor but independent of those filters. Keep zero distinct from missing averages. Use server UTC day, incomplete tasks including Hold, overdue before today, today, next 1–7 days and later. Previews cap at five.
- Personal view has links for projects, tasks, completed, pending, overdue, upcoming and logs, plus average progress, related project progress and deadline lists. Use the server projection. Never download the global response to filter locally.
- Replace wide tables with expandable summaries. Provide text equivalents for charts, refresh time and a retry action. Do not infer activity from failed reads.

## REST inventory

Paths below follow `/api`. Sources are [Express mounts](../../backend/app.js), [routers](../../backend/routes), [validators](../../backend/validators), [authorization](../../backend/services/accessPolicy.js) and [web services](../../frontend/src/services). The resources listed here are present in code. Native transport and live deployment remain unverified.

| Resource | Current contract |
|---|---|
| `GET /health`, `GET /health/database` | Public process check, then protected schema/connectivity check. Neither proves write access. |
| `POST /auth/challenge`, `POST /auth/google`, `GET /auth/me`, `POST /auth/logout` | Browser challenge, credential exchange, current profile and server logout. See architecture for native changes. |
| `GET /dashboard/summary` | Role-scoped summary described above. |
| `/projects`, `/users`, `/tasks`, `/logs` | Each supports GET collection, POST collection (201), GET, partial PUT and DELETE at `/:id` (200). Permission rules above still apply. POST omits IDs. PUT sends only changed writable fields. Confirm deletion by name and stable ID. |

Success uses `success` and `message` with endpoint-specific `data`. Lists return `data.items` and `data.pagination` containing page, limit, totalItems and totalPages. Treat a successful empty list as empty. Read error `code` when present and safe validation `errors`. Preserve input after 400 or 409. Respect 401 reauthentication, 403 access/readonly, 404 unavailable, 429 throttling and 503 database errors. A lost mutation response or `AMBIGUOUS_WRITE_RESULT` requires verification before another attempt.

All lists support single-valued `search`, `page` (1), `limit` (10, maximum 100), `sortBy` and `sortOrder` (asc/desc). Keep 10/25/50 choices, debounced search, refresh, cancellation, stale-response guards and page correction. Defaults below are the first sort key. Use backend queries for complete online results.

| Collection | Search and filters | Sort keys |
|---|---|---|
| projects | Name substring, status | projectName, status, startDate, endDate |
| users | Email or mobile substring, type | email, mobile, type |
| tasks | Name, description or type substring. projectId, userId, taskStatus, taskFreq, taskType, minPercentage, maxPercentage | taskName, startDate, endDate, taskType, taskFreq, taskStatus, taskCompletedPercentage |
| logs | Location, survey, category and description substring. Exact trimmed case-insensitive filters on first eight sort keys plus hasLocation and hasPhoto flags | logType, div, range, round, beat, village, surveyno, logSubType, lat, long |

### Rules that must survive the port

- Projects require a trimmed 1–150 character name and ordered inclusive calendar dates. Use date strings without timezone conversion. Default Yet to start. Support In progress, Hold and Completed. Retain `PROJECT_HAS_TASKS` and `PROJECT_DATE_CONFLICT`.
- Users require normalized unique lowercase email (maximum 254), mobile text (10 digits starting 6–9 or + and 8–15 digits), user/admin and explicit activation. Default inactive user. Never send Google subject. Preserve last-admin, linked-email, assignment and log-history protections.
- Tasks require a project, name (150), type (100), inclusive dates inside project dates and Daily/Weekly/Monthly/Yearly frequency. Frequency is descriptive. Optional description up to 2,000, up to 100 distinct user UUIDs. Preserve exact [transition logic](../../backend/services/taskProgress.js). Yet to start requires 0, Completed requires 100, Hold and In progress accept integers 0–99. Reopening a completed task into either needs a lower percentage. Never post a projected assignment list back as a replacement.
- Logs require division, range, round and beat (150 each), category (100) and description (2,000). Optional village (150), survey and subtype (100 each). Preserve survey text. Submit paired numeric latitude ±90 and longitude ±180, including zero. Clear both with empty strings. One optional HTTP(S) URL without embedded credentials, maximum 2,048. No existing binary upload or automatic location capture.

## Component inventory and reuse decisions

Names below refer to [frontend/src/components](../../frontend/src/components). Rebuild the rendering in native controls. Port pure logic only after comparing contract tests. Leave the web source in place.

| Group | Existing implementation | Mobile counterpart |
|---|---|---|
| Shell | App, main, AppLayout, Sidebar, MobileSidebar, Header, Breadcrumbs, ProfileMenu | Safe-area stacks, tabs, back navigation, role-aware More and profile sheet |
| Common | ConnectionStatus, ErrorBoundary, ModulePage, PageHeader | Status panel, error recovery and screen heading. ModulePage is a reusable placeholder helper. |
| UI | Badge, StatusBadge, Button, Card, Field, Input, Select, Textarea, Modal, ConfirmDialog, DataTable, Pagination, LoadingSpinner, LoadingState, EmptyState, ErrorState, Notification | Native accessible inputs, lists, dialogs with focus return, safe Cancel, loading and announcements. Existing Notification is in-app feedback only. |
| Dashboard | AnalyticsTables, Charts | Virtualized rows, accessible bars, numerical equivalents |
| Projects | ProjectDetails, ProjectDialog, ProjectFilters, ProjectForm, ProjectTable, projectFields | Typed form and validation, detail stack, filter sheet and card list |
| Users | UserDetails, UserDialog, UserFilters, UserForm, UserTable, UserTypeBadge, userFields | Protected admin stack, contact inputs and explicit activation |
| Tasks | TaskDetails, TaskDialog, TaskFilters, TaskForm, TaskTable, TaskProgress, ProgressForm, UserMultiSelect, ProjectSelector, taskFields | Separate progress-only action, searchable pickers and admin editor |
| Logs | LogDetails, LogDialog, LogFilters, LogForm, LogTable, logFields | Capture workflow with manual fallback, permissions and draft recovery |
| Hooks | useBackendHealth, useDashboard, usePagedList, useRecordDialog, useTaskLookups, useProjects, useUsers, useTasks, useLogs | Reuse cancellation, fresh-detail, validation and stale-data behavior. Replace browser lifecycle with app state and SQLite subscriptions. |
| Transport and configuration | AuthContext, apiClient, responseChecks, authService, healthService, dashboardService, projectService, userService, taskService, logService, env, navigation and statusConfig | Preserve DTO names, error codes, timeouts, non-replay behavior, token colors and labels. Replace DOM events, browser cookies, GIS script, Vite variables and React Router. |

Use backend fixtures stripped of personal data for contract tests. Keep Express services, relationship checks, repositories and credentials on the server. Native-only work includes secure device storage, synchronization, camera, GPS, notifications, OS lifecycle, deep links, signing and distribution.
