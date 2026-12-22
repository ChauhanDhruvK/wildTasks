# Windows login and permissions checks

Start with [setup](authentication-setup.md) including [migration and backup](phase-14-migration.md). Use two approved Google accounts in separate browser profiles. Only the owner can configure real Google access, approve the test file, verify actual sign-in and check persisted changes. Do not share tokens, screenshots of personal data, cookies or local configuration.

## Automated checks

```powershell
Set-Location C:\Users\admin\wildTasks
npm test --prefix backend
npm test --prefix frontend
npm run build --prefix frontend
```

These checks use isolated fixtures. After migration, also run `npm run db:check --prefix backend` and `npm run db:repositories --prefix backend` locally. They verify reads only.

## Browser walkthrough

1. Start both servers as in setup. Open http://localhost:5173/dashboard in a fresh profile. Expect login. Visiting http://localhost:5173/api/health should succeed and /api/auth/me should give 401 with valid configuration.
2. Choose Sign in with Google and the reviewed admin account. Confirm the restored banner, global figures, profile identity and Users menu. Verify the test spreadsheet's new subject and UTC login cells privately. Reload and check that the session persists. An unregistered or inactive Google account must fail.
3. Register and explicitly activate a regular tester as in setup. Create a uniquely named fictional project and a task within its dates assigned to that tester. Create a separate admin-only example. Record the test IDs privately. Never change unrelated rows.
4. In the second profile sign in as the tester. Check the personal dashboard against those assignments. Only related projects and assigned tasks should appear. Try search, filters, paging and direct visits to /users and /settings. Expect access denied for both routes and 403 for /api/users. Check a known admin-only test task at /api/tasks/ followed by its UUID. Expect 404.
5. Change assigned progress to In progress and 30%. Refresh as admin and verify shared progress. Check that regular users cannot edit assignments or project dates. Create a fictional log in each profile. Verify N:P in the test file, edit as owner, and ensure the other user's log and any legacy rows are hidden from the tester. No regular delete action should appear. An administrator editing the tester's log must preserve its owner.
6. Deactivate the regular tester as administrator. Refresh the tester's dashboard and expect login. Confirm a fresh sign-in fails. Reactivate the approved tester, sign in again and check the role. Avoid changing your only administrator. See the [matrix](authorization-matrix.md).
7. Choose logout from the profile menu. Check Back and reload cannot restore protected content and /api/auth/me gives 401. Google may still remember its account. For an idle check leave the app untouched beyond the configured timeout, then request a protected route. A server restart also invalidates all sessions.
8. Clean up only identified synthetic records as administrator, in dependency order (logs, tasks, projects, then disposable accounts if eligible). Keep your bootstrap account. Compare headers, counts, references, unrelated records and expected login metadata against your backup. Never delete uncertain records. Stop each server with Ctrl+C.

## Postman Desktop

Import [the collection](postman/wildTasks-phase-14.postman_collection.json). Keep baseUrl at http://localhost:5173. Run folders separately, starting with Public and signed out in an empty local cookie jar. Complete sign-in in the browser. Use only an approved private local cookie bridge scoped to localhost and an isolated browser profile, with no cloud sharing. Never paste or export a cookie or Google token. If secure local bridging is unavailable, verify the same URLs in the signed-in browser and use the UI for logout. Browser login does not automatically authenticate a separate Postman jar.

Run Administrator with the admin session, then End session. Repeat login for Regular user and run its folder and End session. Check the final 401 responses. Clear the local jar. The collection does not automate Google consent or store credentials. Older collections assume open APIs. They now need the right authenticated session, matching localhost base and Origin, plus X-WildTasks set to 1 for writes. Do not bypass old host checks or run old mutation sequences unattended.

## Troubleshooting

- 503 AUTH_UNAVAILABLE — check the backend ID, random secret, integer timeouts and development mode. Restart both servers. Database errors require the correct schema, credentials and Editor access on the disposable test file.
- Missing Google button or origin mismatch — confirm the same Web client, exact localhost origin, consent audience, popup/script permissions and internet access. Refresh the login challenge after cancellation or expiry.
- 401 — check cookie settings, clock, account state and session expiry. 403 — verify approved email, linked identity, origin, role and scope. 429 — wait at least one minute. Avoid repeated sign-in attempts.
- If logout fails, retry when connected and close the private profile. Stop the single backend to invalidate remaining sessions if needed. If a write is uncertain, verify the record before any retry.
- Port in use — inspect `Get-NetTCPConnection -LocalPort 5000,5173 -State Listen` and `Get-Process -Id <OwningProcess>` using the listed number. Stop only your own old server in its terminal.
