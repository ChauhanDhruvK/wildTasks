# Test the Tasks frontend on Windows

Use **only the disposable wildTasks_TEST spreadsheet**. This walkthrough creates one project, two users and one task. Keep a private note of the four generated UUIDs. Never edit a row directly or delete records from another run. The app has no authentication until Phase 14. Keep both servers on loopback.

## 1. Get the approved version

After Phase 11 has been approved and pushed, open the wildTasks folder in VS Code. Choose **Terminal → New Terminal** and select PowerShell. Adjust the path if needed.

```powershell
Set-Location C:\Users\admin\wildTasks
git status -sb
```

Preserve local work first if the status lists changes. With a clean checkout, run

```powershell
git switch main
git pull --ff-only origin main
```

There are no new dependencies. For a fresh clone or missing packages, install the locked versions from the repository root.

```powershell
npm ci --include=dev --prefix backend
npm ci --include=dev --prefix frontend
```

## 2. Verify the test target privately

1. Open **wildTasks_TEST** in Google Sheets. Compare the part of its URL between `/d/` and `/edit` to `SPREADSHEET_ID` in your ignored `backend/.env`. Confirm the original spreadsheet has a different ID. Stop if the target is uncertain.
2. Confirm **Editor** permission on the test spreadsheet for the existing service account. Keep the current credential file private. Confirm the backend uses `GOOGLE_SHEETS_ACCESS_MODE=readwrite`, `HOST=127.0.0.1`, `PORT=5000` and `FRONTEND_URL=http://localhost:5173` locally. Keep the tracked readonly example unchanged.
3. In `frontend/.env` check `VITE_API_URL=http://127.0.0.1:5000/api` or the existing fallback `VITE_API_BASE_URL` if the canonical variable is unset. Keep all Google configuration out of the frontend.
4. Session settings may override local files. Check these variable names, verifying any values privately before starting the servers.

```powershell
Get-Item Env:SPREADSHEET_ID,Env:GOOGLE_SHEETS_ACCESS_MODE,Env:HOST,Env:PORT,Env:VITE_API_URL,Env:VITE_API_BASE_URL -ErrorAction SilentlyContinue | Select-Object Name
npm run db:check --prefix backend
npm run db:repositories --prefix backend
```

Confirm all four schemas. Record the valid counts, existing headers and blank-ID reference rows for comparison. The read check may print a fixed read-only message. Successful reads and the green connection indicator alone cannot establish which file is active or whether writes are allowed.

## 3. Start both servers

In the first PowerShell terminal at the repository root run

```powershell
npm run dev --prefix backend
```

If port 5000 is busy, inspect `Get-NetTCPConnection -LocalPort 5000 -State Listen`. Use **Ctrl+C** in your own old server terminal before restarting it with the verified configuration. Leave unfamiliar processes alone. Check [application health](http://127.0.0.1:5000/api/health) and [database health](http://127.0.0.1:5000/api/health/database).

Open a **second** PowerShell terminal in the repository root and run

```powershell
npm run dev --prefix frontend
```

If already inside the appropriate `backend` or `frontend` folder, use `npm run dev` there. Open [Tasks](http://localhost:5173/tasks). Check the list or empty state and choose **Refresh**. A missing project disables **New Task** until you create a project. A failed lookup has a separate retry button.

## 4. Identify this run

In a third PowerShell terminal, generate a fresh marker once. Save the printed labels privately alongside the IDs you record in the next steps. If interrupted, resume with the existing marker and IDs.

```powershell
$marker = "p11-" + [guid]::NewGuid().ToString("N").Substring(0,12)
"$marker reserve"
"$marker.one@example.com"
"$marker.two@example.com"
"$marker bird survey"
```

Use the actual output wherever this guide shows `<marker>`. If the marker already exists, generate a new one before creating anything.

1. Open [Projects](http://localhost:5173/projects) and choose **New Project**. Create `<marker> reserve` for 1–30 April 2028. Leave its default status. Find it by the exact marker, click **View** and record its project ID.
2. In [Users](http://localhost:5173/users) create `<marker>.one@example.com` with `+12025550121` and `<marker>.two@example.com` with `+12025550122`. Keep the default User type. Open **View** for each user and record both IDs.
3. Match the project and both users to column A in their respective test tabs. Stop if the names, emails or IDs disagree. Never substitute an existing project or user.

## 5. Create and check one task

Open [Tasks](http://localhost:5173/tasks). Refresh after creating the related records. Select **New Task** and enter the following values.

| Field | Value |
| --- | --- |
| Task Name | `<marker> bird survey` |
| Task Type | `Field survey` |
| Description | `Count fictional birds along the sample trail.` |
| Project | `<marker> reserve`, with the expected April dates |
| Start Date and End Date | 10 April 2028 and 20 April 2028 |
| Task Frequency | Weekly |
| Task Status and Completion Percentage | Yet to start and 0 |
| Assigned Users | Search for the marker and select both new emails |

Select **Create Task** once. Clear any filters hiding it and search for the marker. Open **View** and record the task UUID. Check dates, project name, both emails, type, frequency, status and numeric progress.

In the `tasks` sheet confirm that column A contains the same generated UUID. Columns B–H hold the name, description, type, start, end, frequency and status. Column I must match the saved project ID. Column J must contain one JSON array of the two actual UUID strings, for example `["<first-user-uuid>","<second-user-uuid>"]`. Column K must contain numeric 0. Never type these placeholders into the sheet.

**If a write times out or its result is unknown**, close the dialog, refresh and verify the record in the UI and test sheet before deciding whether to try again. An uncertain request may have succeeded.

## 6. Exercise edits and validation

- **Edit** the task. Keep the marker, change its name to `<marker> bird survey revised`, edit the description and change frequency to Daily. Save, reopen and verify that the ID and both assignments stayed the same. An unchanged form disables **Save Changes**.
- Remove the second user with their chip, save and reopen. Search by part of the second mobile number, reselect the correct email and save. Then use **Clear assignments** and save. Check **Unassigned** and `[]` in column J. Reassign both fictional users and save before testing deletion protection.
- Set progress to 25. Expect In progress. Choose Hold and change it to 40. Expect Hold to persist. Choose Completed and verify 100, then save. Reopen with **Edit**, select In progress and try saving without entering progress. Enter 45 to proceed. Repeat with Hold if desired. From Completed, entering 0 directly returns to Yet to start. Selecting Yet to start also sets 0. Verify that fractions and values outside 0–100 are rejected. Frequency never generates other tasks.
- Try 31 March or 1 May as a task date and an end date before the start. The form should flag invalid dates and retain your draft. Try a same-day range inside April. Restore 10–20 April and save any intended edits. Verify the project itself is unchanged.

## 7. Find the task and check small screens

1. Search by the marker, a description fragment and part of the task type. Allow about 300 ms after typing. Clear search and try project, status and frequency separately and together.
2. Under **More filters** choose one test email, enter `Field survey` with matching case and try inclusive progress bounds of 0 and 100. Choose **Apply filters**. Reverse the bounds to see validation. Use **Clear filters** to reset.
3. Switch between task name, dates, type, frequency, status and completion. Reverse direction and try 10, 25 and 50 rows. Check totals and use **Next** and **Previous** if the test file has enough records. With a single page, check the boundary controls. Automated tests cover multiple pages without requiring extra live records.
4. Open browser developer tools with **F12** and turn on device mode with **Ctrl+Shift+M**. Try widths of 320, 375, 768, 1024 and 1440 pixels. Check text wrapping, task cards, progress, filters, scrolling forms, assignment removal and pagination. Use Tab, Enter and Escape. Idle dialogs should return focus when dismissed.

## 8. Check protections and clean up in order

Verify each saved UUID in **View** and the corresponding test tab immediately before each operation. If identities or relationships are uncertain, stop and investigate. Never delete by row number.

1. With both fictional users still assigned, choose **Delete** on the marked task and then **Cancel**. Check that the task remains.
2. In Projects, verify the marked project's ID and try deleting only that project. The linked task should block deletion. In Users, verify the first test user's ID and try deleting only that fictional user. The assignment should block deletion. Expect conflict messages and unchanged rows. If either unexpectedly disappears, stop the test.
3. Return to Tasks, verify the marked task's ID and confirm **Delete Task** once. Clear filters, search again and check the test tab. Only that task should be gone. Verify both users and their project still exist.
4. Verify each saved user UUID again. Remove only those two test users, then the test project by its verified ID. Leave any remaining relationship conflict intact and investigate the dependency. Never clear another record to make cleanup work.
5. Repeat `npm run db:repositories --prefix backend`. Compare counts to your baseline, allowing for any independent changes. Verify the original headers, including the trailing space on `taskFreq `, blank-ID reference rows and unrelated records in all four tabs remain intact. The original spreadsheet stays untouched. You may keep the disposable test configuration in readwrite mode locally.

## 9. Run the automated checks

Run these in PowerShell from the repository root. They use isolated tests and require no live credentials.

```powershell
npm test --prefix backend
npm test --prefix frontend
npm run build --prefix frontend
```

For this version, expect 491 backend tests, 196 frontend tests and a successful build. Stop the two local servers with **Ctrl+C** in their own terminals.
