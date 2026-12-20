# Test the Projects frontend on Windows

Use this guide after Phase 9 is approved **and pushed**. The procedure creates one fictional project and removes only the same project. **Use the disposable wildTasks_TEST spreadsheet.** Never test writes on the original spreadsheet. No Postman collection or new credentials are needed.

## 1. Get the approved version

Open your `wildTasks` folder in VS Code. Select **Terminal → New Terminal** and choose PowerShell.

```powershell
Set-Location C:\Users\admin\wildTasks
git status -sb
```

Preserve any local changes before switching branches or pulling. In a clean checkout, run

```powershell
git switch main
git pull --ff-only origin main
node --version
npm --version
```

Node.js 24 and npm 11 were used in Cloud. Phase 9 adds no packages. If dependencies are missing, or this is a new clone, run both installations and wait until they finish.

```powershell
npm ci --include=dev --prefix backend
npm ci --include=dev --prefix frontend
```

## 2. Verify the target before any writes

1. Open your disposable **wildTasks_TEST** spreadsheet. Compare the text between `/d/` and `/edit` in its URL privately with `SPREADSHEET_ID` in your local `backend/.env`. They must match. The original spreadsheet must have a different ID. A green connection indicator cannot tell you which spreadsheet is active.
2. In Share, check that the existing service account has Editor permission on this disposable file. Keep the key and `.env` files private. Do not copy them into frontend code or chat.
3. Confirm `GOOGLE_SHEETS_ACCESS_MODE=readwrite`, `HOST=127.0.0.1` and `PORT=5000` in your ignored local backend settings. Leave the tracked defaults alone. The existing local readwrite configuration can stay in use with `wildTasks_TEST`.
4. Verify the public API address in `frontend/.env`. The preferred setting is `VITE_API_URL=http://127.0.0.1:5000/api`. The older `VITE_API_BASE_URL` still works. Keep the browser origin at `http://localhost:5173` for the existing CORS policy.
5. Check for PowerShell overrides. This prints names only.

```powershell
Get-Item Env:SPREADSHEET_ID,Env:GOOGLE_SHEETS_ACCESS_MODE,Env:HOST,Env:PORT,Env:VITE_API_URL,Env:VITE_API_BASE_URL -ErrorAction SilentlyContinue | Select-Object Name
```

If any appear, verify the effective settings privately before proceeding. Restart both servers after changing configuration. Stop if you cannot confirm which spreadsheet the running process uses.

Check the existing schemas and repository reads from the project root.

```powershell
npm run db:check --prefix backend
npm run db:repositories --prefix backend
```

These are read checks. A fixed read-only message describes the check itself. Successful checks cannot prove write permission. Note the project count, existing rows, headers and reference rows privately for comparison after cleanup.

## 3. Start the servers

In **Terminal 1** at the project root, start the backend.

```powershell
npm run dev --prefix backend
```

If you see `EADDRINUSE`, identify the listener with `Get-NetTCPConnection -LocalPort 5000 -State Listen`. Use **Ctrl+C** in your earlier backend terminal to stop your own previous instance. Leave unfamiliar processes alone. Restart the intended backend so that its test spreadsheet settings are known.

Open **Terminal 2** for the frontend.

```powershell
Set-Location C:\Users\admin\wildTasks
npm run dev --prefix frontend
```

Inside either package folder use `npm run dev` without a prefix. Open [Projects](http://localhost:5173/projects) or choose **Projects** from the dashboard. Check the header connection details. Refresh there to check backend and database health. The Refresh control inside Projects reloads the project list.

Keep the unauthenticated servers on loopback. A production build is unnecessary for manual development testing.

## 4. Create and identify one test project

Generate a unique fictional name in PowerShell. Keep this terminal open until cleanup.

```powershell
$testName = "TEST P9 Forest Survey " + (Get-Date -Format "yyyyMMdd-HHmmss")
$testName
```

1. Paste that name into Search and wait for **No matching projects**. If already in use, generate a new name. Clear Search and select **All statuses**.
2. Click **New Project**. Check the default status is **Yet to start**. Try **Create Project** with empty fields. Expect inline validation and no write.
3. Enter the generated name. Use the date picker to choose 10 April 2028 as the start and 9 April 2028 as the end. Submit. The end date error should appear without closing the form.
4. Change the end date to 10 April 2028. Click **Create Project** once. Equal dates are valid. Wait for the success message. If the response is unclear, follow section 7 before doing anything else.
5. Search for your generated name. Click the eye icon or **View**. Copy the **Project ID** privately. This UUID identifies your row even when names repeat.
6. Check the `projects` tab in **wildTasks_TEST**. Verify exactly one new row with that UUID, name, status and both dates. The column order must remain `projectId`, `projectName`, `status`, `startDate`, `endDate`.

## 5. View, edit and query

1. In details click **Edit**. Confirm all four editable fields are prefilled. With no changes, **Save Changes** should be disabled. The ID cannot be edited.
2. Append ` North` to your unique name. Select **In progress** and change the dates to 12 April through 30 April 2028. Click **Save Changes** once.
3. Open **View** again and check the same UUID. Verify just that row changed in the spreadsheet. Dates displayed by the native date picker depend on Windows regional settings. The saved ISO values should be `2028-04-12` and `2028-04-30`.
4. Check partial, case-insensitive search with the unique suffix or part of the name. Select **Completed** to hide this record. Select **In progress** to show it again. Try **Clear filters** when no results match.
5. With filters cleared, try all four sort fields and use the adjacent arrow to change direction. The list defaults to project name ascending. Check the matching total and the current page.
6. Choose 10, 25 and 50 rows per page. Use **Next** and **Previous** if enough records already exist. On one page the controls are disabled. No records means no page buttons. Avoid creating extra records just to test paging. The automated tests cover multiple pages and final-row deletion.
7. Click **Refresh projects** or its circular arrow. Confirm the search, filter and sort are retained. Try the keyboard with Tab, Enter and Escape. In browser device mode, check the stacked layout at 320px and 375px and the table at 768px, 1024px and 1440px.

## 6. Cancel, delete and verify integrity

1. Search the unique name. Open **View** and match the ID recorded in section 4. If the ID differs or the correct row is unclear, stop.
2. On that row, select **Delete**. Confirm the name in the prompt. Click **Cancel** and verify the project still exists after refresh.
3. Recheck the same UUID. Open **Delete** on that row and confirm **Delete Project** once. Wait for success. Refresh and verify that UUID is gone from `wildTasks_TEST`.
4. Check the original project count, other project records, headers, blank-ID reference rows, tasks, users and field logs. Only the test row should have been added and removed. Leave other records alone.

If there are linked tasks, the API rejects deletion. If shortening a project would exclude task dates, the edit stays open with a warning. Do not alter existing tasks for this exercise.

## 7. If a write is uncertain

A timeout, lost connection or ambiguous response can occur after a write succeeds. **Do not resubmit immediately.** Close the dialog, refresh the project list, check filters, and compare the test spreadsheet with its previous state. Check the exact UUID for edits and deletes. For a create, look for the unique test name, dates and new UUID. If you cannot establish the result, stop before another write. The frontend never replays a mutation automatically.

If a read fails, use **Try again** after checking the API, database and test file permissions. For rate limits, wait before retrying. For a readonly or permission error, recheck section 2 before attempting any new write. Never grant Editor access on the original file to solve a test error.

## 8. Run verification

From a separate PowerShell terminal at the root, run each command independently.

```powershell
Set-Location C:\Users\admin\wildTasks
npm test --prefix backend
npm test --prefix frontend
npm run build --prefix frontend
```

The Phase 9 Cloud run passed 491 backend tests and 87 frontend tests. The production build produced `frontend/dist/`. The automated suites use isolated data and do not require running servers. Stop the development servers with **Ctrl+C** in their respective terminals when done.
