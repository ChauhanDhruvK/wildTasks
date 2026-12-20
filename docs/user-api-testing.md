# Test the wildTasks user API on Windows

Keep the backend on `127.0.0.1`. User responses contain contact details. Until Phase 14 adds authentication and authorization, anyone who can reach this API can use its configured permissions. The `admin` and `user` labels are metadata only. Do not publish the service, forward its port publicly or share screenshots of real contacts.

**Use only a disposable test spreadsheet for this walkthrough.** The server chooses the target spreadsheet. Postman cannot tell which file is active. Send requests individually and check the results as you go.

## 1. Run the automated tests

1. Open your wildTasks checkout in VS Code and choose **Terminal → New Terminal**. Choose PowerShell. Stop any running backend with **Ctrl+C**.
2. Use the project root. Adjust the folder below if your checkout is elsewhere.

```powershell
Set-Location C:\Users\admin\wildTasks
npm test --prefix backend
```

The automated tests use isolated data. If dependencies are missing on a fresh checkout, run `npm ci --include=dev --prefix backend` and repeat the test command.

3. Use your existing local service account credentials. Keep the original spreadsheet ID and `GOOGLE_SHEETS_ACCESS_MODE=readonly` in the ignored `backend/.env`. The default is readonly if that setting is absent. Never put the key in Postman, source control or chat.
4. Confirm this PowerShell terminal has no existing overrides. The following command prints only variable names.

```powershell
Get-Item Env:SPREADSHEET_ID,Env:GOOGLE_SHEETS_ACCESS_MODE,Env:HOST,Env:PORT -ErrorAction SilentlyContinue | Select-Object Name
```

If any names appear, check the existing settings and use a clean terminal before continuing. The temporary overrides below apply to the current terminal and the processes it starts.

## 2. Prepare a disposable test file

Reuse the Phase 4 test spreadsheet if it contains only test data. Alternatively, create a blank Google spreadsheet called `wildTasks - Phase 5 TEST`. For a new file, follow [the four-tab setup instructions](project-api-testing.md#3-prepare-an-isolated-test-spreadsheet) for the header rows. Stop before changing any environment settings in that guide.

- Confirm the tab names are `projects`, `tasks`, `users` and `log`. On `users` the first four cells must read `userId`, `email`, `mobile` and `type` in that order.
- Keep the reference rows containing `user` and `admin` in column D with blank IDs in A. If starting fresh, put those labels in D2 and D3 with blank A2 and A3. Record the starting header and reference values. Leave real contacts out of this file.
- Start with no test account named `test.user@example.com`. If it already exists, use a clean disposable file. Never delete another user's row to make room.
- Select **Share** on the disposable file. Add the existing service account email as **Editor**. Keep the original spreadsheet at **Viewer**. Reuse the existing JSON key.
- Copy the test file ID between `/d/` and `/edit` in its URL. The numeric `gid` identifies an individual tab. Verify that the test file ID differs from the original ID.

## 3. Point this terminal at the test file in readonly mode

Use the same PowerShell terminal throughout. Paste just the disposable spreadsheet ID when prompted. No key is needed at the prompt.

```powershell
$env:SPREADSHEET_ID = (Read-Host "Disposable spreadsheet ID").Trim()
$env:GOOGLE_SHEETS_ACCESS_MODE = "readonly"
$env:HOST = "127.0.0.1"
$env:PORT = "5000"
npm run db:check --prefix backend
npm run db:repositories --prefix backend
```

Check all four schemas. On a fresh file the user count should be zero, even with the two reference rows. The `db:check` script prints the fixed message `Google Sheets connected (read-only).` on success because it always performs a read-only check. Both commands can succeed without write permission, including when started from a readwrite shell.

If the checks succeed, start the backend.

```powershell
npm run dev --prefix backend
```

Open [Application Health](http://127.0.0.1:5000/api/health), [Database Health](http://127.0.0.1:5000/api/health/database) and [Get All Users](http://127.0.0.1:5000/api/users) in the browser. A fresh test file returns HTTP 200 with an empty `data.items` array and zero totals. If you see unexpected records, stop and verify the target before continuing.

## 4. Import the collection

1. In Postman Desktop, choose **Import → Files** and select [wildTasks-phase-05.postman_collection.json](postman/wildTasks-phase-05.postman_collection.json) from `docs/postman`.
2. Open the collection's **Variables** tab. Check that `baseUrl` is `http://127.0.0.1:5000` and `userId` is blank. Select **No environment** to avoid overriding the captured ID. Use **No Auth**.
3. Open **Application Health**, **Database Health** and **Get All Users** one at a time. Click **Send** on each. Expect HTTP 200. Do not use the collection runner.

## 5. Enable writes only on the disposable file

Press **Ctrl+C** to stop the backend. Compare the active file ID with the ID in the disposable spreadsheet URL one more time. The command below prints a Boolean without printing either ID.

```powershell
$env:SPREADSHEET_ID -ceq (Read-Host "Re-enter the ID from the disposable file URL").Trim()
```

Proceed only if the result is `True`, the ID is nonempty and the file is the disposable one. In that same terminal, restart the backend with the test setting.

```powershell
$env:GOOGLE_SHEETS_ACCESS_MODE = "readwrite"
npm run dev --prefix backend
```

## 6. Create, read and update one fictional user

1. Send **Create User [TEST SPREADSHEET ONLY]** once. The supplied fictional data uses a reserved example number.

```json
{
  "email": "test.user@example.com",
  "mobile": "+12025550123"
}
```

2. Expect **201**. Postman saves `data.userId` in the collection. Open the disposable `users` tab and compare the new row with the response. Check the UUID, email, leading `+` and default type `user`. Never replace the captured UUID with an existing ID.
3. Send **Get User By ID**. Expect **200** and the exact same UUID.
4. Confirm that the resolved URL for **Update User [TEST SPREADSHEET ONLY]** ends with that UUID. Send its partial PUT with `{"mobile":"+12025550124"}`. Expect **200**. Check that only the mobile cell changed. The UUID, email and type must be unchanged.
5. Send **Search Users By Email**, **Search Users By Mobile**, **Filter Users By Type** and **Paginate Users**. Confirm the new record is present in the appropriate results. For custom searches use `%2B` for a literal plus sign in a URL.

## 7. Verify failures and remove only the created record

1. While your test row is still present, send **Duplicate Email Validation [TEST SPREADSHEET ONLY]**. The case and spacing variant must return **409** with `DUPLICATE_EMAIL`. Confirm that there is still one matching row and `userId` still holds your original test UUID.
2. Send **Invalid User Validation [TEST SPREADSHEET ONLY]**. Expect **400** with `VALIDATION_ERROR` and field errors. Verify there is no new row.
3. Compare the UUID in **Delete User [TEST SPREADSHEET ONLY]** with your creation response and the fictional row. If all three match, send once. Expect **200** with `data.deleted` true and `data.id` equal to the captured UUID. The script clears `userId` on success.
4. Refresh the browser list. Compare the sheet with its starting contents. Only the row you created should have disappeared. Verify every header and all blank-ID reference rows, including the original type labels. Leave other rows untouched.

## 8. Restore the original readonly configuration

Even after an error, stop the test server with **Ctrl+C** and remove only the temporary settings introduced in this terminal.

```powershell
Remove-Item Env:SPREADSHEET_ID,Env:GOOGLE_SHEETS_ACCESS_MODE,Env:HOST,Env:PORT -ErrorAction SilentlyContinue
```

This restores the original file ID and readonly mode from the unchanged `backend/.env` on the next start. Closing the dedicated terminal after stopping the server also discards its overrides. Confirm the original ID and readonly setting privately. Clear any remaining Postman test ID and use only read checks on the original spreadsheet.

```powershell
npm run db:check --prefix backend
npm run db:repositories --prefix backend
npm run dev --prefix backend
```

## Troubleshooting

| Result | What to check |
| --- | --- |
| 400 `VALIDATION_ERROR` | Read the field errors. Send a JSON string for mobile. Omit `userId` and any unknown fields. |
| 403 `DATABASE_READ_ONLY` or `PERMISSION_DENIED` | Check that the same terminal started the backend in readwrite mode and that the disposable file grants Editor access. |
| 404 `USER_NOT_FOUND` | Verify the UUID and the test file. Stop before changing another record. |
| 409 `USER_ASSIGNED_TO_TASKS` | A task references the user. Leave the relationship and the user intact. |
| 409 `DUPLICATE_EMAIL` during initial creation | Check for an existing test row or an earlier lost response. Reconcile the current state first. |
| 500 `AMBIGUOUS_WRITE_RESULT` or lost response | Do not resend automatically. Inspect the test sheet and search by email or UUID. Stop if the result remains unclear. |
| 503 | Check the existing key's availability, sharing, headers, API connectivity and quotas using the read-only commands. |

The local email queue cannot coordinate with other processes or external editors. A concurrent task assignment can race with the separate deletion check. Avoid other writers during this test.
