# Test the wildTasks project API on Windows

**Keep the server on `127.0.0.1`.** Authentication and authorization are planned for Phase 14. Anyone who can reach this API can use its configured spreadsheet permissions. Keep it private. Do not expose the port publicly or use a public tunnel.

Use the original spreadsheet for read-only checks. **Send every POST, PUT and DELETE only to a separate test spreadsheet.** The collection cannot detect which spreadsheet the backend currently targets. Send requests individually so you can check each result.

## 1. Start in read-only mode

1. In VS Code, choose **File → Open Folder** and open `C:\Users\admin\wildTasks` or your own checkout.
2. Choose **Terminal → New Terminal** and select PowerShell. Run the following from the project root. Run the install step on a fresh checkout or if packages are missing.

```powershell
Set-Location C:\Users\admin\wildTasks
npm ci --include=dev --prefix backend
if (-not (Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

3. If needed, follow the [service account setup guide](google-sheets-setup.md). Give the service account **Viewer** permission on the original spreadsheet. Keep the key in `backend/credentials.json`. Never put it in Postman or version control.
4. In `backend/.env` keep the original `SPREADSHEET_ID` private. Save the original spreadsheet URL somewhere private so you can restore its ID later. Confirm the settings below. Edit existing lines in place.

```dotenv
HOST=127.0.0.1
PORT=5000
GOOGLE_APPLICATION_CREDENTIALS=./credentials.json
GOOGLE_SHEETS_ACCESS_MODE=readonly
```

PowerShell environment variables take precedence over `.env`. This command lists override **names** only. If any appear, resolve them or use a clean terminal before proceeding. Ensure there is only one backend process.

```powershell
Get-Item Env:SPREADSHEET_ID,Env:GOOGLE_SHEETS_ACCESS_MODE,Env:HOST,Env:PORT -ErrorAction SilentlyContinue | Select-Object Name
```

5. Save `backend/.env` and run the two read-only checks. Then start the server.

```powershell
npm run db:check --prefix backend
npm run db:repositories --prefix backend
npm run dev --prefix backend
```

Leave that terminal open. Expect the listener at `http://127.0.0.1:5000`. If either database command fails, resolve the error using the setup guide before testing any writes.

## 2. Import the Postman collection and run GET requests

1. Open the Postman desktop app. Select **Import → Files** and choose [wildTasks-phase-04.postman_collection.json](postman/wildTasks-phase-04.postman_collection.json) in `docs/postman`.
2. Open the collection's **Variables** tab. Check that `baseUrl` is `http://127.0.0.1:5000` and `projectId` is empty. Select **No environment** to avoid overrides. Leave authorization unset.
3. Open each of the following requests and click **Send** individually. Skip all mutation requests for now.

| Request | Expected result |
| --- | --- |
| Application Health | HTTP 200 with `wildTasks backend is running` |
| Database Health | HTTP 200 with `connected` and `schemaValid` both true |
| Get All Projects | HTTP 200 with `data.items` and `data.pagination` |
| Search Projects, Filter Projects By Status, Paginate Projects | HTTP 200, even when there are no matches |

A sheet containing only headers and reference rows legitimately returns zero records. An empty first page has `totalItems: 0` and `totalPages: 0`. Save **Get Project By ID** for the new test record. The collection skips requests requiring an ID when it is empty.

## 3. Prepare an isolated test spreadsheet

1. Stop the server with **Ctrl+C**. Create a **blank** Google spreadsheet named `wildTasks - Phase 4 TEST`. Keep all real project, task, user and log data out of it.
2. Name four tabs exactly `projects`, `tasks`, `users` and `log`. Paste each tab-separated line below into cell A1 of the corresponding tab. Confirm each header occupies its own column. These are the normalized header names. Leave the original workbook and any trailing header spaces there untouched.

**projects** (A–E)

```text
projectId	projectName	status	startDate	endDate
```

**tasks** (A–K)

```text
taskId	taskName	desc	taskType	startDate	endDate	taskFreq	taskStatus	projectId	userIds	taskCompletedPercentage
```

**users** (A–D)

```text
userId	email	mobile	type
```

**log** (A–M)

```text
id	div	range	round	beat	village	surveyno	logType	logSubType	desc	lat	long	photo
```

3. To check preservation, put `Weekly` in `tasks!G2`, `Hold` in `tasks!H2` and `user` in `users!D2`. Keep both A2 cells blank. Record the starting headers and reference cells for comparison. Keep `projects` empty below row 1.
4. Open **Share** on **the test file only**. Enter the service account email from Google Cloud, select **Editor**, and confirm. Keep the original file at Viewer.
5. In the new spreadsheet URL, copy the text between `/d/` and `/edit`. This is the file ID. The numeric `gid` identifies a tab. Check that the file ID differs from the original.
6. In the ignored `backend/.env`, replace `SPREADSHEET_ID` with the test file ID. Keep `readonly` until you have checked the target. Save and repeat both read-only commands.

```powershell
npm run db:check --prefix backend
npm run db:repositories --prefix backend
```

All four schemas should pass. The prepared workbook should return four zero counts and no blank IDs. **Compare the ID in the test file URL directly with the value in the local file.** Successful header checks alone cannot distinguish two files with the same schema.

## 4. Test one project from creation through deletion

Change only `GOOGLE_SHEETS_ACCESS_MODE=readwrite` in `backend/.env`, save, and restart with `npm run dev --prefix backend`. Check Database Health and Get All Projects again. Stop if the target is uncertain, a database check fails, or an unexpected project appears.

1. **Create Project [TEST SPREADSHEET ONLY]** — check the request body and send it once.

```json
{
  "projectName": "TEST - Forest Survey Project",
  "status": "Yet to start",
  "startDate": "2027-01-01",
  "endDate": "2027-01-31"
}
```

2. Expect HTTP 201. The Postman test script captures `data.projectId` into the collection variable `projectId`. In the test spreadsheet, check the new row in `projects`. Compare its UUID, name, status and dates with the response. Keep this UUID for the remaining checks. If the UUID is missing or differs, stop.
3. **Get Project By ID** — confirm the URL resolves to that exact UUID and the response matches the new row.
4. **Update Project [TEST SPREADSHEET ONLY]** — verify the URL again. Send the partial PUT with `{"status":"In progress"}`. Expect HTTP 200. Check the status in the test sheet and confirm the UUID, name and dates are unchanged. Try Search Projects, Filter Projects By Status and Paginate Projects again.
5. **Delete Project [TEST SPREADSHEET ONLY]** — compare the resolved URL with the UUID from step 2 and the matching test row one last time. Delete **only the row you created in this test**. Expect HTTP 200, `data.id` equal to that UUID and `data.deleted` true. The script clears `projectId`. Never substitute an unrelated ID.
6. Confirm the test row disappeared and Get All Projects is empty. Check all four header rows and the reference cells in `tasks` and `users` against your starting values.
7. **Invalid Project Validation Example [TEST SPREADSHEET ONLY]** — expect HTTP 400 with `VALIDATION_ERROR`. Confirm no row was created.

## 5. Restore the original settings

Do this even if the test stops early. Press **Ctrl+C**, set `GOOGLE_SHEETS_ACCESS_MODE=readonly`, restore the original `SPREADSHEET_ID` in `backend/.env` and save. Clear the Postman collection's `projectId` if still populated. Confirm the original file still grants Viewer permission. Repeat both read-only commands and restart with `npm run dev --prefix backend`. Use only GET requests on the original file.

## Troubleshooting

| Result | Action |
| --- | --- |
| 400 `VALIDATION_ERROR` | Read `errors`. Use a UUID in the URL and omit `projectId` from request bodies. Check the calendar dates, name, status and query parameters. |
| 403 `DATABASE_READ_ONLY` or `PERMISSION_DENIED` | Verify the target test ID, test file Editor permission, access mode and restart. Keep the original file read-only. |
| 404 `PROJECT_NOT_FOUND` | Check the captured ID and the active test spreadsheet. |
| 409 `PROJECT_HAS_TASKS` | A related task blocks deletion. Stop and inspect the test setup. The API leaves both records intact. |
| 503 | Check the local key, file sharing, headers, connectivity and quota. Use the read-only verification commands. |
| 500 `DUPLICATE_PRIMARY_ID` | Stop writes and investigate the duplicate with the spreadsheet owner. |
| 500 `AMBIGUOUS_WRITE_RESULT` or a lost response | **Do not immediately resend.** Inspect the test tab and GET the UUID if known. For an uncertain create, search by test name and compare dates with the starting sheet. Names can repeat. If the outcome is still unclear, stop and reconcile before any further change. |

The task check and project deletion are separate operations. A concurrent editor, another backend process or future task creation could change the relationship between them.
