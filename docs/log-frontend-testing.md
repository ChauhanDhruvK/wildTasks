# Test Field Logs on Windows

Use **wildTasks_TEST only**, with fictional observations and synthetic coordinates. Never use the original spreadsheet for these tests. No Postman collection, new account or new credentials are needed. Keep both servers on loopback until authentication and authorization are implemented.

## 1. Get the reviewed version

After approval and push, open the project in VS Code. Choose **Terminal → New Terminal** and use PowerShell. Adjust the path if needed.

```powershell
Set-Location C:\Users\admin\wildTasks
git status -sb
```

Preserve any local changes first. With a clean checkout, run

```powershell
git switch main
git pull --ff-only origin main
```

This phase adds no packages. On a fresh clone or if Vite or dotenv is missing, install the locked dependencies.

```powershell
npm ci --include=dev --prefix backend
npm ci --include=dev --prefix frontend
```

## 2. Confirm the test database

1. Open **wildTasks_TEST** in Sheets. Privately compare the ID between `/d/` and `/edit` in its URL with `SPREADSHEET_ID` in the ignored `backend/.env`. Confirm the original file has a different ID. Stop if uncertain.
2. Verify the existing service account has Editor access to the disposable file. Keep its key private. Confirm `GOOGLE_SHEETS_ACCESS_MODE=readwrite`, `HOST=127.0.0.1`, `PORT=5000` and `FRONTEND_URL=http://localhost:5173` locally. Leave the tracked readonly default alone.
3. Check `frontend/.env` for `VITE_API_URL=http://127.0.0.1:5000/api` or the supported fallback `VITE_API_BASE_URL`. Never put Google settings in React. Check for session overrides privately. The first command lists names only.

```powershell
Get-Item Env:SPREADSHEET_ID,Env:GOOGLE_SHEETS_ACCESS_MODE,Env:VITE_API_URL,Env:VITE_API_BASE_URL -ErrorAction SilentlyContinue | Select-Object Name
npm run db:check --prefix backend
npm run db:repositories --prefix backend
```

Record the four counts and check existing headers and blank-ID reference rows. The fixed read-only message describes the check. A green connection alone cannot confirm your target or write permission.

## 3. Start both servers

From the repository root, in PowerShell terminal 1 run

```powershell
npm run dev --prefix backend
```

In a second terminal at the repository root run

```powershell
npm run dev --prefix frontend
```

Inside the respective backend or frontend folder use `npm run dev` instead. If port 5000 is occupied, inspect `Get-NetTCPConnection -LocalPort 5000 -State Listen` and stop only your own old server with Ctrl+C in its terminal. Restart after any environment change.

Open [Field Logs](http://localhost:5173/logs). Check the list or empty state, then **Refresh**. For connection problems check [application health](http://127.0.0.1:5000/api/health) and [database health](http://127.0.0.1:5000/api/health/database).

## 4. Create one uniquely identified observation

In a third PowerShell terminal generate one marker for this run. Keep the output privately until cleanup.

```powershell
$marker = "p12-" + [guid]::NewGuid().ToString("N").Substring(0,12)
$marker
```

Search for the marker first. If already present, generate another before creating anything. Clear the search. Choose **New Field Log**. Substitute the printed value for `<marker>` in the division and keep it there throughout the test.

| Field | Test value |
| --- | --- |
| Division | `<marker> Reserve` |
| Range, Round, Beat | East, Round 1, Beat 2 |
| Village | Fictional Grove |
| Survey Number | `0012` |
| Log Type | Forest Survey |
| Log Subtype | Boundary Check |
| Description | Fictional inspection of trial markers. |
| Latitude, Longitude | `0` and `0` |
| Photo URL | `https://example.com/test-photo.jpg` |

Use manual coordinates. Avoid capturing a real location or opening the example photo. Choose **Create Field Log** once. If a write is uncertain, refresh, search for the marker and compare the sheet before any retry.

## 5. Verify the record

Search for the marker. Choose **View**, save the full generated UUID privately and check all fields. Find **the same marker and UUID** in the singular `log` tab. Stop if anything is ambiguous.

| Column | Expected |
| --- | --- |
| A | Same generated ID |
| B–E | Marked division, range, round and beat |
| F–G | Village and the exact string `0012` |
| H–J | Type, subtype and description |
| K–L | Two numeric zeros, both present |
| M | Photo URL text |

For numeric precision check the formula bar and the details dialog. Do not edit cells or reformat columns. Test **Copy Coordinates** only with synthetic data. If clipboard access is blocked, the coordinates remain selectable.

## 6. Edit and validate

1. Choose **Edit**. Verify the prefilled fields. Change the description and survey number to `00047`. Save, search for the marker and verify the same UUID, both zeros and unchanged photo. Try `12/1` and `42-A` if desired.
2. Edit again. Try latitude `91`, longitude `-181` and one blank coordinate with the other filled. Try invalid text. Saving should flag these errors and retain the draft.
3. Enter `-15.5` and `120.25`. Test `file:///sample.jpg` and `https://name@example.com/photo.jpg`. Both should be rejected. Restore the valid example URL, save and confirm the numeric pair and leading zeros in the sheet.
4. Search by description and survey number. Enter the exact marked division, range and type. Open **More filters** and combine round, beat, village, survey number, subtype, **With location** and **With photo**. Choose **Apply filters**. Case differences are allowed. Clear filters and search for the marker again.
5. Edit and blank **both** coordinates, photo URL, survey number, village and subtype. Save. Verify empty G, K, L and M cells, the location-not-recorded message and no photo action. Test **Without location** and **Without photo** with the marked division. Clear filters.
6. Reverse sort direction for type, survey number and coordinates. Blanks sort last. Try 10, 25 and 50 rows, then Next and Previous when enough records exist. Do not create extra live rows for pagination. The automated tests cover multiple pages.

## 7. Cancel deletion, test responsiveness and clean up

1. Match the saved ID again in **View**. Choose **Delete** and check the displayed type, location and ID suffix. Cancel should be focused. Choose **Cancel**, refresh and confirm the record still exists.
2. In Chrome or Edge press **F12**, then **Ctrl+Shift+M**. Try widths of 320, 375, 768, 1024 and 1440 pixels. Check the cards, table, labels, scrolling dialog, filters, actions, long text and pagination. Test Tab, Enter and Escape. Dismiss unsubmitted drafts.
3. Verify the full saved UUID and marker in both the dialog and test sheet. If either differs, stop. Delete **only** that one fictional observation. Confirm once, search again and check the test tab. Never delete by row position or a type label alone.
4. Run `npm run db:repositories --prefix backend`. Compare counts with your baseline, accounting for any other independent changes. Check all unrelated observations, projects, users, tasks, blank-ID reference rows and headers, including the trailing space in `round `. Keep the original file protected. The disposable file can remain in local readwrite mode.

## 8. Run the automated checks

From the repository root run

```powershell
npm test --prefix backend
npm test --prefix frontend
npm run build --prefix frontend
```

Expect 491 backend tests, 264 frontend tests and a successful production build for this version. Use Ctrl+C in each server terminal when finished.
