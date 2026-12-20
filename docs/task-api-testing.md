# Test the Phase 6 Task API on Windows

Use VS Code, PowerShell and a recent Postman Desktop with support for `await pm.sendRequest()` and `pm.execution.skipRequest()`. Work on **wildTasks_TEST only**. The backend has no login or authorization until Phase 14. Keep it on `127.0.0.1`, with no public sharing or port forwarding. Never send keys, full sheet URLs or private responses to chat.

## 1. Open the correct folder and check the code

Open your wildTasks folder in VS Code. Choose **Terminal → New Terminal** and select PowerShell.

```powershell
Set-Location 'C:\Users\admin\wildTasks'
Get-Location
git status --short --branch
Test-Path .\backend\package.json
Test-Path .\frontend\package.json
```

Adjust the path for your clone. Both checks should say `True`. Once Phase 6 has been approved and pushed to `main`, run the following on a clean local `main`. Save any personal changes first. If Phase 6 is already in your working folder, skip the pull.

```powershell
git pull --ff-only origin main
Test-Path .\docs\postman\wildTasks-phase-06.postman_collection.json
npm test --prefix backend
```

The tests use isolated fixtures. If dependencies are missing, run `npm ci --include=dev --prefix backend` and try the tests again. Stop if tests fail.

Run commands containing `--prefix backend` **from the wildTasks root**. If `Get-Location` ends in `\backend`, return to the root with `Set-Location ..` or use the shorter equivalents.

| From wildTasks | From wildTasks\backend |
| --- | --- |
| `npm test --prefix backend` | `npm test` |
| `npm run db:check --prefix backend` | `npm run db:check` |
| `npm run db:repositories --prefix backend` | `npm run db:repositories` |
| `npm run dev --prefix backend` | `npm run dev` |

## 2. Check the disposable file before enabling writes

1. Stop any old wildTasks server with **Ctrl+C** in its own terminal. A running server retains its previous settings.
2. Open the existing **wildTasks_TEST** spreadsheet in your browser. Confirm the title and check that its URL differs from the original. The ID is the part between `/spreadsheets/d/` and `/edit`. The numeric `gid` identifies a tab. `YOUR_TEST_SPREADSHEET_ID` is a placeholder. Replace it with the actual test ID wherever you encounter it.
3. In **Share**, check that your existing service account has **Editor** on the disposable file. Keep the original protected with Viewer access. Reuse the existing key and `GOOGLE_APPLICATION_CREDENTIALS` setting. No new credentials are needed.
4. Note the starting rows in `projects`, `users`, `tasks` and `log`. Check the headers, the blank-ID options in users and tasks, and any unrelated records. Do not trim the physical `taskFreq ` header.
5. In your server terminal paste the block below. When prompted, paste the **test file URL**, then separately enter its ID copied from the URL. The check requires an exact match. Keep these variables local.

```powershell
$env:HOST = '127.0.0.1'
$env:PORT = '5000'
$env:GOOGLE_SHEETS_ACCESS_MODE = 'readonly'
$testUrl = (Read-Host 'Paste the wildTasks_TEST browser URL').Trim()
$testId = [regex]::Match($testUrl, '^https://docs\.google\.com/spreadsheets/d/([A-Za-z0-9_-]+)/').Groups[1].Value
if (-not $testId) {
    throw 'Reopen the test spreadsheet and copy the full Google Sheets URL.'
}
$env:SPREADSHEET_ID = (Read-Host 'Enter only the wildTasks_TEST ID').Trim()
if ($env:SPREADSHEET_ID -cne $testId -or $testId -eq 'YOUR_TEST_SPREADSHEET_ID') {
    throw 'ID mismatch. Stop and check the disposable spreadsheet.'
}
npm run db:check --prefix backend
npm run db:repositories --prefix backend
```

Proceed only if both checks succeed and all four schemas match. Compare the counts with the test file, excluding rows with blank IDs. The fixed read-only message in `db:check` describes the check itself. Neither read check proves Editor access or identifies which file an old server has open.

## 3. Start a fresh loopback server

Check for another listener on port 5000.

```powershell
Get-NetTCPConnection -State Listen -LocalPort 5000 -ErrorAction SilentlyContinue |
    ForEach-Object { Get-Process -Id $_.OwningProcess }
```

If you see a process or get `EADDRINUSE`, locate the old wildTasks terminal and stop it with **Ctrl+C**. Check again. If you cannot identify the owner, leave it running and resolve the conflict first. Do not send requests to an unknown listener.

Recheck the open file's title and ID. Run the following **in the same terminal**. PowerShell environment variables override `backend/.env` for processes started here. This leaves the file unchanged.

```powershell
if ($testId -and $testId -ne 'YOUR_TEST_SPREADSHEET_ID' -and $env:SPREADSHEET_ID -ceq $testId) {
    $env:GOOGLE_SHEETS_ACCESS_MODE = 'readwrite'
    npm run dev --prefix backend
} else {
    throw 'Repeat the disposable file checks before starting the API.'
}
```

Wait for `http://127.0.0.1:5000`. Leave this terminal open. Check [application health](http://127.0.0.1:5000/api/health), [database health](http://127.0.0.1:5000/api/health/database) and [tasks](http://127.0.0.1:5000/api/tasks) in a browser. Expect HTTP 200, database `connected` and `schemaValid` true, and a list that may be empty. Stop if existing records do not match the test file.

## 4. Import the collection and run the requests in order

Choose **Import → Files** in Postman Desktop. Select [the Phase 6 collection](postman/wildTasks-phase-06.postman_collection.json) from `docs\postman`. Select **No environment** to avoid overrides. In the collection's **Variables** tab, keep `baseUrl` at `http://127.0.0.1:5000`. Start with blank `runId`, `projectId`, `userId1`, `userId2` and `taskId` for a fresh run. Keep values local. Recover any interrupted run before starting another.

Use **Send** one request at a time, in folder order. Check **Test Results** after each request. Stop on an unexpected status, skipped request or failing assertion. Guards verify selected IDs and run markers via extra GETs. They cannot see the server's spreadsheet ID. Keep scripts enabled and leave the request names and bodies unchanged.

### Folder 1 — Health checks

Send **Application Health** and **Database Health**. Confirm both succeed before continuing.

### Folder 2 — Create test dependencies

1. **Create Test Project** generates a fresh `runId`, creates `TEST - Project <runId>` for January 1–31, 2027 and captures `projectId`.
2. **Create Test User 1** and **Create Test User 2** create a user and an admin with fictional emails containing the same run ID. Confirm HTTP 201 for each creation. Check the three captured UUIDs against column A of the new project and user rows. Do not share these variables.

### Folder 3 — Task CRUD

1. Send **Get All Tasks**. Reference options such as Daily and Hold with blank task IDs must be absent.
2. **Create Task With Multiple Users** returns 201 and captures `taskId`. Find `TEST - Survey <runId>` in `tasks`. Check that the January 5–10 task has its own UUID in A, Daily in G, Yet to start in H, the test project ID in I, and 0 in K.
3. In J, inspect the formula bar. A single cell should contain JSON text like `["<userId1>","<userId2>"]` with the actual UUIDs. **Get Task By ID** returns a JSON array in `data.userIds`. Check the same order and both IDs.
4. **Update Task Details** changes the description. **Update Task Progress to 50%** derives `In progress`. **Complete Task** derives 100. **Verify Completed Task** should return `Completed` and the number `100`. Check H and K in Sheets.
5. **Update Assigned Users** leaves only user 2. **Remove All Assignments** writes `[]`. **Restore Test User Assignments** must restore both users before the protection tests. Check J after each change.

### Folder 4 — Search and filtering

Search by run ID and filter by project, assigned user, Completed, Daily and 100–100 percent. Confirm that the test task appears. Check descending numeric percentage order and page 1 with a limit of 5. The global sort and pagination examples may also include other test records.

### Folder 5 — Validation and relationship protection

Run these requests against the same disposable records. An expected rejection passes the test. Confirm that the project, task and both users remain unchanged.

| Request | Expected HTTP result |
| --- | --- |
| Blank task name | 400 `VALIDATION_ERROR` |
| Completed at 50% | 400 `TASK_PROGRESS_CONFLICT` |
| Start before the project | 400 `TASK_DATE_OUTSIDE_PROJECT` |
| Missing project or missing assigned user | 404 `PROJECT_NOT_FOUND` or `ASSIGNED_USER_NOT_FOUND` |
| Delete assigned project or assigned user | 409 `PROJECT_HAS_TASKS` or `USER_ASSIGNED_TO_TASKS` |
| Move project end to January 9 while the task ends January 10 | 409 `PROJECT_DATE_CONFLICT` |

The two missing-reference examples first check that their example UUIDs are absent. Never replace them with an existing record.

### Folder 6 — Cleanup

1. Check the captured IDs and run markers one last time. **Delete Test Task** should return 200. **Verify Deleted Task** should return 404 `TASK_NOT_FOUND` and clear `taskId`.
2. **Delete Test User 1**, then **Delete Test User 2**, then **Delete Test Project**. Check each 200 response and its deleted ID. Each successful cleanup clears the matching variable. The last one clears `runId`.
3. Compare the tabs with the starting state. Only this run's created rows should have disappeared. Check header spelling and spacing, reference values, unrelated rows and the independent log. Recheck the original counts with `npm run db:repositories --prefix backend` from a terminal configured for the test file.

## 5. Recover safely after an interruption

- Stop sending writes. Check the file and active server again. Inspect local collection variables and Postman history, including the resolved request body and the last successful creation responses. Never replay an uncertain create, update or delete.
- Recover this run's `runId` from its project name, task name or test emails. Match the exact suffix. Read each UUID from column A of the matching row. Column B should be `TEST - Project <runId>`, `phase6.1.<runId>@example.com`, `phase6.2.<runId>@example.com` or `TEST - Survey <runId>`. Confirm the task's project and current assignments in I and J. If a match is ambiguous, leave those rows untouched.
- Restore only those verified UUIDs to the corresponding **local** collection variables. Check each with GET by ID. If a task deletion response was lost, use **Verify Deleted Task** with the original ID. For a lost user or project deletion response, verify absence by the exact ID with GET and in the sheet before clearing its variable. Leave never-created IDs blank. Resume at the first outstanding step or clean up only this run's remaining records, task first. If a failed project create left just a run ID, clear it only after confirming that no associated rows were created.
- On a skipped request, check local variables, test markers and the Postman console. On HTTP 403 check Editor sharing, mode and server restart. On HTTP 503 check the two read commands. A rate limit can require waiting for quota to reset. On `AMBIGUOUS_WRITE_RESULT` reconcile the actual row first. Do not bypass the guards or delete arbitrary rows.

## 6. Keep the test file active or restore the original

You may keep **wildTasks_TEST** in readwrite mode locally for later development. The temporary overrides last only in this PowerShell session. Stop the server with **Ctrl+C** when finished. Recheck the target each time you restart.

To restore the original file when desired, stop the server first. Set readonly before changing IDs. In the server terminal, use the original ID from your private local settings.

```powershell
$env:GOOGLE_SHEETS_ACCESS_MODE = 'readonly'
$env:SPREADSHEET_ID = (Read-Host 'Original spreadsheet ID for readonly access').Trim()
npm run db:check --prefix backend
```

After the read check succeeds, start the backend again with `npm run dev --prefix backend`. Closing the terminal drops temporary overrides. A new session uses your existing environment and `backend/.env`, so verify its target and mode separately. Keep the original protected and never commit local settings or keys.
