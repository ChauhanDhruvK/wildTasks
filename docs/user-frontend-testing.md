# Test the Users frontend on Windows

This walkthrough creates one fictional user, edits it and removes only that user. Use **wildTasks_TEST** in local readwrite mode. Leave the original spreadsheet and unrelated data alone. Authentication and authorization are planned for Phase 14. Keep both servers on loopback, use a trusted computer and keep contact details, query URLs and credentials private.

## 1. Get the approved changes

After Phase 10 has been approved **and pushed**, open the wildTasks folder in VS Code. Select **Terminal → New Terminal** and choose PowerShell. Start at the repository root.

```powershell
Set-Location C:\Users\admin\wildTasks
git status -sb
```

If you have local changes, preserve them before switching branches or pulling. With a clean checkout, run

```powershell
git switch main
git pull --ff-only origin main
node --version
npm --version
```

Phase 10 adds no packages. Cloud used Node.js 24 and npm 11. On a fresh clone or if tools such as Vite or dependencies such as dotenv are missing, install the locked versions from the root.

```powershell
npm ci --include=dev --prefix backend
npm ci --include=dev --prefix frontend
```

## 2. Check the target before writing

1. Open **wildTasks_TEST** in Google Sheets. Privately compare its URL between `/d/` and `/edit` with `SPREADSHEET_ID` in your ignored `backend/.env` file. Confirm the original spreadsheet has a different ID. Stop if you cannot verify the active file.
2. Confirm the existing service account has **Editor** permission on the test file. Keep its existing JSON key private. No new credentials are required.
3. Confirm the local backend uses `GOOGLE_SHEETS_ACCESS_MODE=readwrite`, `HOST=127.0.0.1`, `PORT=5000` and `FRONTEND_URL=http://localhost:5173`. Leave the tracked readonly example as it is.
4. Check your public frontend setting in `frontend/.env`. Prefer `VITE_API_URL=http://127.0.0.1:5000/api`. The existing `VITE_API_BASE_URL` is also supported when `VITE_API_URL` is unset. Never put database settings in the frontend.
5. PowerShell session overrides can take precedence. This command displays names only. If any appear, check them privately and restart both services with the intended settings.

```powershell
Get-Item Env:SPREADSHEET_ID,Env:GOOGLE_SHEETS_ACCESS_MODE,Env:HOST,Env:PORT,Env:VITE_API_URL,Env:VITE_API_BASE_URL -ErrorAction SilentlyContinue | Select-Object Name
```

Run the existing read checks from the root.

```powershell
npm run db:check --prefix backend
npm run db:repositories --prefix backend
```

Verify all four schemas and privately note the initial users count. A fixed read-only message describes the check itself. A successful read or a green connection indicator cannot establish the spreadsheet identity or write permission. Inspect the `users` tab for the existing `userId`, `email`, `mobile` and `type` headers in columns A–D and the blank-ID reference rows. Keep them intact.

## 3. Start the servers

From the repository root, run the backend in **Terminal 1**.

```powershell
npm run dev --prefix backend
```

If port 5000 is already in use, inspect `Get-NetTCPConnection -LocalPort 5000 -State Listen`. Stop your own old server with **Ctrl+C** in its terminal. Leave unfamiliar processes alone. Start the verified test configuration again.

Open **Terminal 2** for the frontend.

```powershell
Set-Location C:\Users\admin\wildTasks
npm run dev --prefix frontend
```

Inside the corresponding `backend` or `frontend` directory, use `npm run dev` without a prefix. Open [Users](http://localhost:5173/users) or choose **Users** in the sidebar. The header indicator checks the API and database. **Refresh users** in the list toolbar reloads only the list. Resolve connection errors before creating anything.

## 4. Make a unique test identity and try validation

Use a third PowerShell terminal. Keep it open for cleanup.

```powershell
$marker = "phase10." + [guid]::NewGuid().ToString("N").Substring(0,12)
$firstEmail = "$marker@example.com"
$editedEmail = "$marker.edited@example.com"
$firstEmail
$editedEmail
```

1. Choose **All types**, search for the unique marker and wait for **No matching users**. Generate another marker if it already exists. Clear the search.
2. Select **New User**. The initial type should be **User**. Submit empty fields, then try `bad@@example.com` and `5123456789`. Check that each invalid field shows an error and the dialog stays open.
3. Use `$firstEmail.ToUpperInvariant()` in PowerShell and paste the resulting address. For mobile use the fictional string `+12025550188`. Leave **User** selected. Click **Create User** once.
4. Wait for confirmation. If the outcome is uncertain, follow section 8. Otherwise search by the unique marker. Click **View** to see the lowercase email, intact mobile value, type and generated user UUID. Record the UUID privately.
5. Check the `users` tab of **wildTasks_TEST**. Confirm exactly one new row with the same UUID in A, email in B, mobile string with the plus sign in C and `user` in D. The blank-ID option rows must remain untouched and absent from the list.

## 5. Verify duplicates, details and editing

1. With the test user still present, select **New User** again. Use the same email in uppercase and `+12025550189`. Click **Create User** once. Expect **This email address is already in use.** beside the email. Check that the draft is intact and cancel. Verify the test marker still identifies just one row.
2. Open **View** on the test row. Verify its UUID before choosing **Edit**. Check the current values. The UUID must be read-only and absent from the form. With no changes, **Save Changes** should be disabled.
3. Change email to the value of `$editedEmail`, mobile to `+12025550189` and type to **Admin**. Save once. Admin is a label and grants no permissions. If the old search hides the row, search for the marker.
4. View the updated user and check the same UUID in Sheets. Check the new email and mobile string and lowercase `admin`. For a partial edit, change just the mobile back to `+12025550188`. Confirm email, type and UUID stay the same.

## 6. Exercise the list and keyboard

- Search by part of the email, then by `50188`. Wait about 300 ms after typing. Combine the marker with **Admin**, then switch to **User** to exclude your edited row. Choose **Clear filters**.
- Sort by Email, Mobile and User type. Use the arrow to reverse direction. Check the totals and try 10, 25 and 50 rows per page. If there are more than ten matches, use **Next** and **Previous**. On smaller datasets the automated tests cover multiple pages. No extra records are necessary.
- Press **F12**, then **Ctrl+Shift+M** in Edge or Chrome. Test widths of 320, 375, 768, 1024 and 1440 pixels. Check that mobile cards show email, mobile, type and all three actions without horizontal page scrolling.
- Use **Tab**, **Shift+Tab**, **Enter** and **Escape**. Verify a visible focus ring, focus inside an open dialog, focus return after closing it, and initial focus on **Cancel** when confirming deletion.

## 7. Delete only this run's user

1. Select **All types** and search for the precise edited email. Use **View** and verify the UUID against the value saved in section 4 and the test spreadsheet. If either identifier differs or there is any doubt, stop.
2. Choose **Delete** on this row. Check the email and press **Cancel**. Refresh and verify the record remains.
3. Recheck the identity. Choose **Delete** and then **Delete User** once. Verify the success message and the absence of that UUID in the test file. If an assignment conflict appears, stop. Do not change related tasks. Automated tests cover assigned-user protection with isolated records.
4. Clear filters, refresh the list and run `npm run db:repositories --prefix backend` again. Check the original count, all four user headers, blank-ID reference rows and unrelated records. No other tabs should change. Leave the original spreadsheet untouched.

## 8. If a write is uncertain

Close the dialog and refresh. A timed-out or interrupted write may already have succeeded. Compare the unique marker, the saved UUID if available and the previous and intended values in **wildTasks_TEST** before considering another request. Do not repeat a create, edit or delete while the outcome remains unclear. If the backend reports read-only access, a permission failure or a schema mismatch, recheck the configuration and sharing before continuing. Never change headers to dismiss an error.

## 9. Run the automated checks

Stop your two development servers with **Ctrl+C** in each terminal. From the root, run

```powershell
npm test --prefix backend
npm test --prefix frontend
npm run build --prefix frontend
git status -sb
```

These tests use isolated data and mocked HTTP requests. Check for zero failures and skipped tests, and a successful build. You may keep the local **wildTasks_TEST** readwrite configuration. Keep the original file protected, preserve the tracked readonly default and leave local secrets out of Git.
