# PHASE 14 IMPLEMENTATION REPORT

## 1. Phase status

Implemented and verified with isolated data on main. Live acceptance requires operator setup on Windows. No Phase 15 work, deployment, commit or push.

## 2. Baseline verification

Started from clean `c6b5995` with the restored forest banner. Before changes, 507 backend and 281 frontend tests passed (788 total) and the production build succeeded. The user separately confirmed Phase 13 Windows verification.

## 3. Created files

- `backend/controllers/authController.js`
- `backend/database/authMigration.js`
- `backend/middleware/auth.js`
- `backend/scripts/authSetup.js`
- `backend/services/accessPolicy.js`
- `backend/services/authService.js`
- `backend/services/bootstrap.js`
- `backend/tests/adminApp.js`
- `backend/tests/auth.test.js`
- `backend/tests/authFixture.js`
- `backend/tests/authSetup.test.js`
- `docs/authentication-setup.md`
- `docs/authentication-testing.md`
- `docs/authorization-matrix.md`
- `docs/phase-14-migration.md`
- `docs/phase-14-report.md`
- `docs/postman/wildTasks-phase-14.postman_collection.json`
- `docs/screenshots/phase-14-access-denied.png`
- `docs/screenshots/phase-14-admin-dashboard.png`
- `docs/screenshots/phase-14-admin-user-management.png`
- `docs/screenshots/phase-14-login-desktop.png`
- `docs/screenshots/phase-14-login-mobile.png`
- `docs/screenshots/phase-14-profile.png`
- `docs/screenshots/phase-14-user-dashboard.png`
- `docs/screenshots/phase-14-user-task-progress.png`
- `frontend/src/components/layout/ProfileMenu.jsx`
- `frontend/src/components/tasks/ProgressForm.jsx`
- `frontend/src/context/AuthContext.jsx`
- `frontend/src/pages/LoginPage.jsx`
- `frontend/src/pages/ProfilePage.jsx`
- `frontend/src/services/authService.js`
- `frontend/tests/asAdmin.jsx`
- `frontend/tests/auth.test.jsx`

## 4. Modified files

- `AGENTS.md`
- `README.md`
- `backend/.env.example`
- `backend/app.js`
- `backend/config/env.js`
- `backend/controllers/userController.js`
- `backend/database/repositories/baseRepository.js`
- `backend/database/schemas/sheetSchemas.js`
- `backend/database/utils/rowMapper.js`
- `backend/middleware/errors.js`
- `backend/package-lock.json`
- `backend/package.json`
- `backend/routes/healthRoutes.js`
- `backend/services/logService.js`
- `backend/tests/connection.test.js`
- `backend/tests/dashboardApi.test.js`
- `backend/tests/databaseHealth.test.js`
- `backend/tests/logApi.test.js`
- `backend/tests/projectApi.test.js`
- `backend/tests/rowMapper.test.js`
- `backend/tests/sheetRepository.test.js`
- `backend/tests/sheetsFixture.js`
- `backend/tests/taskApi.test.js`
- `backend/tests/userApi.test.js`
- `backend/tests/userFixture.js`
- `backend/tests/userService.test.js`
- `backend/utils/appError.js`
- `backend/validators/logValidator.js`
- `backend/validators/userValidator.js`
- `docs/phase-13-report.md`
- `frontend/.env.example`
- `frontend/src/components/layout/AppLayout.jsx`
- `frontend/src/components/layout/Header.jsx`
- `frontend/src/components/layout/Sidebar.jsx`
- `frontend/src/components/logs/LogTable.jsx`
- `frontend/src/components/projects/ProjectDetails.jsx`
- `frontend/src/components/projects/ProjectTable.jsx`
- `frontend/src/components/tasks/TaskDialog.jsx`
- `frontend/src/components/tasks/TaskFilters.jsx`
- `frontend/src/components/tasks/TaskTable.jsx`
- `frontend/src/components/users/UserDetails.jsx`
- `frontend/src/components/users/UserForm.jsx`
- `frontend/src/components/users/UserTable.jsx`
- `frontend/src/components/users/userFields.js`
- `frontend/src/config/env.js`
- `frontend/src/hooks/useTaskLookups.js`
- `frontend/src/index.css`
- `frontend/src/main.jsx`
- `frontend/src/pages/DashboardPage.jsx`
- `frontend/src/pages/ProjectsPage.jsx`
- `frontend/src/pages/TasksPage.jsx`
- `frontend/src/routes/AppRoutes.jsx`
- `frontend/src/services/apiClient.js`
- `frontend/src/services/userService.js`
- `frontend/tests/app.test.jsx`
- `frontend/tests/dashboard.test.jsx`
- `frontend/tests/logFixture.js`
- `frontend/tests/projectFixture.js`
- `frontend/tests/projectQueries.test.jsx`
- `frontend/tests/taskFixture.js`
- `frontend/tests/taskQueries.test.jsx`
- `frontend/tests/userMutations.test.jsx`
- `frontend/tests/userQueries.test.jsx`
- `frontend/vite.config.js`

## 5. Dependency changes

Backend added express-session ^1.19.0 for server sessions, memorystore ^1.6.9 for bounded expiring local storage, express-rate-limit ^8.7.6 for abuse controls and a direct google-auth-library ^11.4.1 dependency for official verification. Backend lockfile added 141 lines with no removals. The production dependency audit reported zero vulnerabilities at verification. Frontend dependencies stayed unchanged.

## 6. Authentication architecture

React obtains a session-bound challenge and renders the Google button. Express verifies the credential, checks registration and rotates the session. Incoming API calls revalidate identity, enforce method and field permissions, then pass scoped repositories to the existing services. Sheets credentials stay in the database layer.

## 7. Google identity integration

Google Identity Services uses a callback with a nonce. The official server library verifies signatures and audience. Explicit checks cover issuer, audience, expiry, verified email, subject and challenge. No client secret or long-lived Google access token is needed.

## 8. Account registration

Admins review email and mobile and explicitly set role and activation. New records default to inactive regular users. No public registration. A valid Google account alone cannot grant access.

## 9. Identity binding

Only a unique active matching account can link. Automatic first binding requires verified Gmail or hosted Workspace identity. Other mailboxes require independently verified offline prelinking while inactive. Subsequent logins require an exact subject and consistent normalized email. Conflicting links fail closed. UTC login metadata is stored server-side.

## 10. First administrator procedure

Follow [Windows setup](authentication-setup.md). With servers stopped, review the exact test file and backup, run `npm run auth:setup --prefix backend -- bootstrap` and confirm the intended verified account by matching UUID and mobile or NEW. Any existing active, linked or previously signed-in record prevents bootstrap. Verify a second admin before removing the first.

## 11. Spreadsheet schema changes

The code expects users E:G googleSub, isActive and lastLoginAt, plus log N:P createdBy, createdAt and updatedAt. Old data retains original positions. Blank activation denies access. Unowned observations remain admin-only. No spreadsheet was changed in Cloud.

## 12. Migration procedure

[Migration and rollback](phase-14-migration.md) covers backup, inspect, explicit migrate, check and restore. The tool verifies title and ID, schema order, blank target space and confirmation. A single non-retried batch adds six headers only. Mixed schemas stop the tool. Migration never runs on login or startup.

## 13. Session implementation

The server stores identity in one process. A signed, opaque HttpOnly SameSite Strict cookie uses /api and Secure on HTTPS. Login rotates IDs. Defaults are 30 minutes idle and eight hours absolute. The store is capped at 5,000 entries, with minute cleanup. Invalid settings or production mode disable authentication.

## 14. Authentication endpoints

POST `/api/auth/challenge` issues a single-use five-minute nonce. POST `/api/auth/google` consumes the credential. GET `/api/auth/me` returns the safe current profile. POST `/api/auth/logout` invalidates the session. Application health remains public. Database health requires a valid account.

## 15. Authorization middleware

Shared middleware rejects missing sessions with 401, disallowed actions with 403 and inaccessible detail lookups with 404 where appropriate. It checks account state, role, subject, email, version and absolute lifetime. Per-request scope applies before query filtering and pagination.

## 16. Permission matrix

See [authorization matrix](authorization-matrix.md). Admins have global management, regular users have assignment and owner scope, and signed-out visitors have no business access.

## 17. Administrator functionality

Admin flows retain global analytics and CRUD with relationship checks. Account activation and role controls include protection against loss of the last active administrator.

## 18. Regular user functionality

Regular accounts have a personal dashboard, related projects, assigned tasks, personal logs and profile. The UI omits management actions and the API independently rejects them.

## 19. Project authorization

Admins retain timeline and deletion safeguards. Regular users have read access only to projects linked to currently assigned tasks.

## 20. User authorization

The directory is admin-only. Subjects are excluded from API output. Linked email changes are blocked. Account operations are serialized with binding checks. Tasks and owned logs protect user deletion. Disabling, deleting or demoting an active admin requires another active linked administrator.

## 21. Task authorization

Only assigned progress edits are permitted for regular users. PUT accepts taskStatus and taskCompletedPercentage only. Assignment is checked again during mutation. Existing progress transitions apply and progress is shared across assignees. Regular responses omit other assignees.

## 22. Field log ownership

The server supplies creator UUID and UTC timestamps. Regular users create, read and edit their own logs. Only admins may delete or access legacy rows. Client ownership and timestamp changes are rejected.

## 23. Dashboard authorization

Admins see global summaries. The same dashboard service aggregates scoped inputs for regular accounts, including their own workload, assigned tasks, related projects and owned observations. Query filters cannot expand scope.

## 24. Login page

The login page uses the pine logo, existing forest artwork, GIS button, loading feedback and retry. Failed authentication leaves the protected shell unmounted.

## 25. Protected routes

AuthProvider checks the current session before rendering. Signed-out navigation redirects to login. Users and Settings are admin-only with an access-denied screen. Direct API checks apply independently.

## 26. Profile and logout

The header exposes the current profile and sign-out. Logout clears the session cookie and protected React state. Failed logout hides sensitive views and allows retry. Cross-tab checks use BroadcastChannel where available.

## 27. Session expiration and revocation

Session lifetime headers schedule rechecks. A 401 ends the local session view. Role, activation and identity changes invalidate access on subsequent requests. Session state is lost on server restart. Previously viewed information cannot be recalled.

## 28. Existing design preservation

The original two-tone welcome heading, application aim, date, forest artwork, logo, responsive layout and Phase 13 analytics remain in place.

## 29. Security verification

Helmet, no-store, exact credentialed CORS, trusted Origin plus custom write header, one-use challenges and separate 15-per-minute IP limits protect local requests. No session credentials in browser storage or URLs. Git checks found only tracked environment examples. Local configuration and the original spreadsheet were untouched.

## 30. Backend test results

`npm test --prefix backend` passed 538/538 with zero failed or skipped. The original 507 business cases now use explicit authorized fixtures where required, updated headers, ranges and server metadata. Added 31 identity, authorization and setup cases.

## 31. Frontend test results

`npm test --prefix frontend` passed 296/296 across 15 files. The original 281 cases retain business coverage with injected admin context and revised user metadata assertions. Added 15 cases. During integration an outdated four-field expectation and an ambiguous workload selector were corrected.

## 32. Total automated tests

834 passed, 0 failed, 0 skipped. This is 46 additional automated tests over the 788 baseline. Browser and collection checks are separate.

## 33. Production build results

`npm run build --prefix frontend` succeeded in 925 ms. The main JavaScript bundle measured 380.61 kB before gzip and 116.63 kB compressed.

## 34. Browser verification

Real headless Chromium exercised Vite and Express over loopback with fictional identities, an intercepted GIS script, injected verification, isolated repositories and simulated database health. Admin management, regular scope, shared progress, personal logs, access denial, profile, logout, expiration and deactivation passed. Login and both dashboards fit 320, 375, 768, 1024, 1440 and 1920 px without page overflow. No page exceptions. Temporary servers stopped.

## 35. Postman verification

[Phase 14 collection](postman/wildTasks-phase-14.postman_collection.json) validated against Collection v2.1. A browser-context HTTP harness checked all 17 request statuses and success flags in four folders with isolated sessions. Postman Desktop and live OAuth were not run. Older collections need authentication and CSRF handling.

## 36. Screenshots

All images show simulated authentication and database health with fictional data.

- [access denied](screenshots/phase-14-access-denied.png)
- [admin dashboard](screenshots/phase-14-admin-dashboard.png)
- [admin user management](screenshots/phase-14-admin-user-management.png)
- [login desktop](screenshots/phase-14-login-desktop.png)
- [login mobile](screenshots/phase-14-login-mobile.png)
- [profile](screenshots/phase-14-profile.png)
- [user dashboard](screenshots/phase-14-user-dashboard.png)
- [user task progress](screenshots/phase-14-user-task-progress.png)

## 37. Live Google authentication status

Pending. Google Cloud consent, origin registration, real GIS interaction and a real signed credential require local verification. Simulated accounts establish application behavior only.

## 38. Live Google Sheets verification status

Pending. Both `npm run db:check --prefix backend` and `npm run db:repositories --prefix backend` exited 1 with `MISSING_CREDENTIALS` and “Set GOOGLE_APPLICATION_CREDENTIALS and provide a readable service account JSON key.” No live migration, bootstrap, linking or data writes occurred.

## 39. Windows setup instructions

Start with [Windows configuration](authentication-setup.md), follow [migration](phase-14-migration.md) and run [the two-profile test plan](authentication-testing.md). Keep wildTasks_TEST private and writable locally. The tracked access default stays readonly.

## 40. Known limitations

Trusted loopback development only. Sessions, throttling, revocation and coordination are process-local. External editors, multiple instances and in-flight operations lack transactional protection. Account rechecks consume Sheets quota. Login requires write access. Live testing and independent registration review remain outstanding.

## 41. Updated folder structure

Backend authentication spans controllers, middleware, services, database migration, operator scripts and tests. Frontend session handling spans context, services, pages, layout and resource components. The docs directory contains guides, the collection under postman and evidence under screenshots. Sections 3–4 enumerate exact paths.

## 42. Recommended next phase

Phase 15 — Final Testing and Documentation, after independent Windows checks and separate approval only.

## 43. Final approval status

Awaiting user review. Changes remain uncommitted and unpushed.
