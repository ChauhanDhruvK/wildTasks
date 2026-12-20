# Phase 7 field log testing on Windows

Use **only the disposable wildTasks_TEST spreadsheet** and fictional observations. The API has no authentication or authorization until Phase 14. Keep the server on `127.0.0.1`. Do not forward the port or share observations, private URLs or credentials. **Check the spreadsheet ID separately from the localhost address.** Use the steps below before any write.

## 1. Open the project and run the tests

Open the wildTasks folder in VS Code and choose **Terminal → New Terminal → PowerShell**. Adjust the path below for your clone.

```powershell
Set-Location 'C:\Users\admin\wildTasks'
Get-Location
git status --short --branch
Test-Path .\backend\package.json
```

After Phase 7 is approved and pushed, update a clean local `main` branch with the following commands. Save personal edits before pulling. Skip the pull if you already have the Phase 7 files.

```powershell
git pull --ff-only origin main
Test-Path .\docs\postman\wildTasks-phase-07.postman_collection.json
npm test --prefix backend
```

The file check should print `True`. Tests run on fixtures. If dependencies are missing, run `npm ci --include=dev --prefix backend` from the root and repeat the tests. Resolve any failures before sending writes.

| From the wildTasks root | From inside backend |
| --- | --- |
| `npm test --prefix backend` | `npm test` |
| `npm run db:check --prefix backend` | `npm run db:check` |
| `npm run db:repositories --prefix backend` | `npm run db:repositories` |
| `npm run dev --prefix backend` | `npm run dev` |

The steps below assume the project root. If `Get-Location` ends in `\backend`, use `Set-Location ..` before continuing.

## 2. Verify the local target and permissions

1. Stop any old wildTasks server with **Ctrl+C** in its own terminal. An existing server keeps the configuration it started with.
2. Open **wildTasks_TEST** in Google Sheets. Check its full file title. Confirm the URL is different from the original spreadsheet. The file ID is the part between `/spreadsheets/d/` and `/edit`. A numeric tab `gid` identifies only a tab.
3. Open **Share** and verify that your existing service account is an **Editor** on the disposable file. Keep the original protected. Reuse your existing credential file. Never paste key contents into Postman or chat.
4. In VS Code, check `backend/.env` privately for `SPREADSHEET_ID`, `GOOGLE_SHEETS_ACCESS_MODE` and the existing `GOOGLE_APPLICATION_CREDENTIALS` setting. Do not edit the tracked example. The next steps apply temporary overrides without changing local files.
5. Note the starting records and reference rows in all four tabs. In the `log` tab check A–M, including the trailing space in the original `round ` header. Leave that spacing intact.

In the PowerShell terminal that will start the server, paste the test file URL when prompted. Then enter the ID independently from the address bar. Keep both private.

```powershell
$env:HOST = '127.0.0.1'
$env:PORT = '5000'
$env:GOOGLE_SHEETS_ACCESS_MODE = 'readonly'
$testUrl = (Read-Host 'Paste the wildTasks_TEST URL').Trim()
$testId = [regex]::Match($testUrl, '^https://docs\.google\.com/spreadsheets/d/([A-Za-z0-9_-]+)/').Groups[1].Value
$env:SPREADSHEET_ID = (Read-Host 'Enter the ID of wildTasks_TEST only').Trim()
if (-not $testId -or $env:SPREADSHEET_ID -cne $testId) {
    throw 'Test file ID mismatch. Stop and verify the open spreadsheet.'
}
npm run db:check --prefix backend
npm run db:repositories --prefix backend
```

Require two successful checks, four valid schemas and the expected starting counts. `db:check` prints a fixed read-only message for its check. Both commands read data only. Neither proves that the service account can write.

## 3. Start a fresh local backend

Use the following to identify a listener if port 5000 is busy or you see `EADDRINUSE`.

```powershell
Get-NetTCPConnection -State Listen -LocalPort 5000 -ErrorAction SilentlyContinue |
    ForEach-Object { Get-Process -Id $_.OwningProcess }
```

If you recognize an old wildTasks server, press **Ctrl+C** in its original terminal and check again. Leave unfamiliar processes alone. Resolve the conflict before continuing so requests cannot reach an old server connected to another file.

Confirm the open file is **wildTasks_TEST** again. In the **same PowerShell terminal** run the following. The Node check reads the backend's effective settings and prints no IDs or credentials.

```powershell
if (-not $testId -or $env:SPREADSHEET_ID -cne $testId) {
    throw 'Repeat the test spreadsheet checks first.'
}
$env:GOOGLE_SHEETS_ACCESS_MODE = 'readwrite'
node -e "const c=require('./backend/config/env'); if(c.SPREADSHEET_ID!==process.env.SPREADSHEET_ID || c.GOOGLE_SHEETS_ACCESS_MODE!=='readwrite' || c.HOST!=='127.0.0.1' || c.PORT!==5000) process.exit(1); console.log('Selected test ID matches. Loopback and readwrite confirmed.')"
if ($LASTEXITCODE -eq 0 -and $testId -and $env:SPREADSHEET_ID -ceq $testId) {
    npm run dev --prefix backend
} else {
    throw 'Configuration check failed. Do not send requests.'
}
```

Wait for `http://127.0.0.1:5000` and leave this terminal running. Restart the server whenever you change its settings.

## 4. Import the collection

Use a recent Postman Desktop version with support for `await pm.sendRequest()` and `pm.execution.skipRequest()`. Choose **Import → Files** and select [wildTasks-phase-07.postman_collection.json](postman/wildTasks-phase-07.postman_collection.json). Choose **No environment**. Open the collection's **Variables** tab and use local values only.

| Variable | Starting value | Purpose |
| --- | --- | --- |
| `baseUrl` | `http://127.0.0.1:5000` | Local API |
| `runId` | Empty for a new run | Unique marker generated by Create Test Log |
| `logId` | Empty for a new run | Captured from the successful create response |

If IDs already exist, recover the previous run first. Do not clear them to bypass a guard. Open **View → Show Postman Console** or the **Console** button before sending. Keep scripts enabled. Use **Send** for one request at a time in folder order. Inspect **Test Results** after each response. Pause on unexpected results. Quota limits can require waiting between requests.

## 5. Check health, create and retrieve one test log

These GET requests have no body.

| Method and URL | Expected response |
| --- | --- |
| `GET http://127.0.0.1:5000/api/health` | 200 and `success: true` |
| `GET http://127.0.0.1:5000/api/health/database` | 200 with `connected` and `schemaValid` true |
| `GET http://127.0.0.1:5000/api/logs` | 200 with `data.items` and `data.pagination` |

Compare the list with the disposable file. Stop if the target is uncertain. Empty results are valid. Send **Create Test Log** only after verifying the file.

**POST `http://127.0.0.1:5000/api/logs` — 201**. The collection fills `{{runId}}`. Send JSON with `Content-Type: application/json`.

```json
{
  "div": "TEST Division {{runId}}",
  "range": "Test Forest Range",
  "round": "Test Round",
  "beat": "Test Beat",
  "village": "Test Village",
  "surveyno": "00125/2",
  "logType": "Wildlife Observation",
  "logSubType": "Animal Sighting",
  "desc": "Fictional observation during a test survey.",
  "lat": 22.123456,
  "long": 72.654321,
  "photo": "https://example.com/test-photo.jpg"
}
```

Check `success: true`, `Field log created successfully` and the captured `data.id`. In `wildTasks_TEST → log`, match A to `logId` and B to `TEST Division ` followed by your exact `runId`. Confirm G contains `00125/2` with both zeros, K and L are numbers and M contains the URL. A displayed coordinate may be rounded by the cell format. Inspect the formula bar and the GET response. Do not alter column B during this run.

Send **GET `http://127.0.0.1:5000/api/logs/{{logId}}`**. Expect 200 and the same record. In a browser substitute the actual UUID. Field log responses carry `Cache-Control: no-store`.

## 6. Update and clear fields

Each change uses **PUT `http://127.0.0.1:5000/api/logs/{{logId}}`** with the JSON body shown below. Expect 200 each time. The guard retrieves the exact ID and checks the run marker immediately before writing. Verify that omitted fields stay unchanged.

| Request | Body |
| --- | --- |
| Update Log Description | `{"desc":"Fictional follow-up observation."}` |
| Update Forest Location | `{"range":"Updated Range","round":"Updated Round","beat":"Updated Beat","village":"Updated Village"}` |
| Update Geographic Coordinates | `{"lat":0,"long":-72.654321}` |
| Update Photo Reference | `{"photo":"https://example.com/new-photo.jpg"}` |
| Clear Optional Fields | `{"village":"","surveyno":"","logSubType":"","lat":"","long":"","photo":""}` |
| Restore Optional Fields for Filters | `{"village":"Updated Village","surveyno":"00125/2","logSubType":"Animal Sighting","lat":0,"long":-72.654321,"photo":"https://example.com/new-photo.jpg"}` |

Check the empty cells before restoring the fields. Zero latitude counts as present. Supply both numbers to change a location, both empty strings to remove it, or omit both to preserve it. The API stores photo links only and does not retrieve files.

## 7. Test search, filtering and sorting

Use **GET** with no body. Every request below should return **200**. The marker limits filter checks to your own row. Global sorting and pagination can include other test records.

| Check | URL |
| --- | --- |
| Partial search | `{{baseUrl}}/api/logs?search={{runId}}` |
| Division | `{{baseUrl}}/api/logs?div=TEST%20Division%20{{runId}}` |
| Range | `{{baseUrl}}/api/logs?range=Updated%20Range&div=TEST%20Division%20{{runId}}` |
| Round | `{{baseUrl}}/api/logs?round=Updated%20Round&div=TEST%20Division%20{{runId}}` |
| Beat | `{{baseUrl}}/api/logs?beat=Updated%20Beat&div=TEST%20Division%20{{runId}}` |
| Village | `{{baseUrl}}/api/logs?village=Updated%20Village&div=TEST%20Division%20{{runId}}` |
| Survey | `{{baseUrl}}/api/logs?surveyno=00125%2F2&div=TEST%20Division%20{{runId}}` |
| Category | `{{baseUrl}}/api/logs?logType=Wildlife%20Observation&div=TEST%20Division%20{{runId}}` |
| Subcategory | `{{baseUrl}}/api/logs?logSubType=Animal%20Sighting&div=TEST%20Division%20{{runId}}` |
| Coordinates | `{{baseUrl}}/api/logs?hasLocation=true&div=TEST%20Division%20{{runId}}` |
| Photo | `{{baseUrl}}/api/logs?hasPhoto=true&div=TEST%20Division%20{{runId}}` |
| Combined | `{{baseUrl}}/api/logs?div=TEST%20Division%20{{runId}}&beat=updated%20beat&logType=wildlife%20observation&hasLocation=true&hasPhoto=true` |
| Latitude descending | `{{baseUrl}}/api/logs?sortBy=lat&sortOrder=desc` |
| First five records | `{{baseUrl}}/api/logs?page=1&limit=5` |

## 8. Test validation

These rejections are expected. Verify that they leave the test row unchanged.

| Method and URL | JSON body, if any | HTTP |
| --- | --- | --- |
| `POST {{baseUrl}}/api/logs` | `{"div":"TEST Division {{runId}}","range":"Test Forest Range","round":"Test Round","beat":"Test Beat","logType":"Wildlife Observation"}` | 400 |
| `PUT {{baseUrl}}/api/logs/{{logId}}` | `{"lat":91,"long":0}` | 400 |
| `PUT {{baseUrl}}/api/logs/{{logId}}` | `{"lat":0,"long":-181}` | 400 |
| `PUT {{baseUrl}}/api/logs/{{logId}}` | `{"lat":15}` | 400 |
| `PUT {{baseUrl}}/api/logs/{{logId}}` | `{"photo":"file:///test.jpg"}` | 400 |
| `GET {{baseUrl}}/api/logs/invalid` | — | 400 |
| `PUT {{baseUrl}}/api/logs/{{logId}}` | `{"altitude":30}` | 400 |
| `PUT {{baseUrl}}/api/logs/{{logId}}` | `{"id":"{{logId}}"}` | 400 |
| `PUT {{baseUrl}}/api/logs/{{logId}}` | `{}` | 400 |
| `GET {{baseUrl}}/api/logs/{{runId}}` | — | 404 |

The last request uses the random run UUID as an absent record ID. Expect `LOG_NOT_FOUND`. The other examples return `VALIDATION_ERROR`.

## 9. Delete only this run's record

1. Recheck column A, column B and the active test file. Send **DELETE `http://127.0.0.1:5000/api/logs/{{logId}}`** with no body. Expect 200, matching `data.id` and `data.deleted: true`. Postman keeps both IDs and records a temporary local `_deleteReceipt` only after a successful response.
2. Send **GET `http://127.0.0.1:5000/api/logs/{{logId}}`** using **Verify Deleted Log Returns 404**. Expect 404 `LOG_NOT_FOUND`. The script clears the IDs only when the receipt matches this run and record.
3. Confirm only this run's row disappeared. Compare the headers, blank-ID rows, unrelated observations and all other tabs with your starting state. Stop the server with **Ctrl+C** and run `npm run db:repositories --prefix backend` from the same configured terminal to compare counts.

## 10. Recover an interrupted or skipped run

**A blank Postman response can mean no HTTP request was sent.** Open the Postman Console and read the line starting with `wildTasks Phase 7 skipped`. Fix the cause before resending.

| Console message or response | What to check |
| --- | --- |
| Invalid localhost base URL or unexpected target | Restore the original local URL, method and request. Recheck the server's actual spreadsheet. |
| Environment or data variable conflict | Select No environment. Remove overrides of `baseUrl`, `runId` or `logId`. Keep the collection's local values. |
| Existing unfinished run | Recover the marked row first. Never repeat a create just because the response was lost. |
| Missing runId or logId, invalid captured UUID | Check the last successful response, local collection variables and Postman history. Follow the recovery steps below. |
| Record does not belong to this run | Stop. Do not bypass the guard. Compare both the UUID and the exact division marker. |
| Preflight failed | Check the server, both health routes and connectivity. A 404 can mean the row was already removed. A 503 can reflect missing credentials, mismatched headers or a rate limit. Let quota recover if necessary. |
| 403 | Confirm Editor permission on the test file, readwrite mode and a fresh server. |
| 500 `AMBIGUOUS_WRITE_RESULT` | The write may have succeeded. Inspect the file and GET the record before any further write. |

Recover the exact `runId` from the resolved create request in Postman history or the suffix of this run's `TEST Division ` value in B. Find the unique matching row in **wildTasks_TEST**. Compare its details to the original response and copy its column A UUID to `logId`. Enter both values in the collection's **local** variables, then send **Get Log By ID** to confirm the match before resuming. If several rows match or the file is uncertain, leave them untouched.

If deletion was acknowledged, run the verification GET with the saved IDs. If the acknowledgment or receipt was lost, verify absence by UUID with a normal GET and by inspecting the correct sheet. Only after confirming no matching row remains may you manually clear the finished run's IDs and any stale receipt. Apply the same caution if a failed create left a marker without an ID. Never substitute an unrelated row or use a row number as an ID.

You may keep **wildTasks_TEST** in readwrite mode locally. PowerShell overrides expire when you close the terminal. Check the effective target again before restarting. To return to the original, stop the server, set `$env:GOOGLE_SHEETS_ACCESS_MODE = 'readonly'` first, select the original ID privately, verify reads and restart. Leave the tracked readonly default and placeholders unchanged.
