# Connect wildTasks to Google Sheets

Start with **Viewer** access. The first check verifies the four header rows in the existing **wildTasks** spreadsheet. Phase 3 adds a separate read-only record check and opt-in repository writes. The application can start and its automated tests can run without a key.

Use the machine **where the backend runs** for the local steps. A file saved on your Windows PC is available to your local server only. A separate Cloud workspace has its own filesystem.

## 1. Open Google Cloud Console

Sign in to [Google Cloud Console](https://console.cloud.google.com/) with an account that can create projects and service accounts. You also need permission to share the existing spreadsheet, or help from its owner.

## 2. Create a project

Open the project selector in the top bar, choose **New project**, enter a name such as **wildTasks**, select the organization or location if prompted, and choose **Create**. Select this project after creation. An existing approved project is also suitable.

## 3. Enable Google Sheets API

In that project, open **APIs & Services → Library**, find [Google Sheets API](https://console.cloud.google.com/apis/library/sheets.googleapis.com), then choose **Enable**. If **Manage** appears, the API is already enabled. The backend uses Sheets API v4. It needs no Drive API.

## 4. Create a service account

Open **IAM & Admin → Service Accounts → Create service account**. Use a descriptive name such as `wildtasks-reader`. Select **Create and continue**, skip the optional project access roles, and choose **Done**. The service account is the identity the backend will use. Spreadsheet access is granted by sharing the file in step 10.

## 5. Create a JSON key only if allowed

Open the service account, then choose **Keys → Add key → Create new key → JSON → Create**. If your organization prohibits key creation, stop here and contact your Cloud administrator for an approved solution. Leave the policy in place. This implementation expects a service account JSON file.

## 6. Secure the download

The browser downloads a file containing a private key. Keep it in a private location accessible only to the backend user. Never paste its contents into chat, an issue, a screenshot or a terminal. Never add it to the frontend, Git, or a shared drive. If a key is exposed, disable or delete it in the service account's **Keys** tab and replace it.

## 7. Rename it

Rename the downloaded file to `credentials.json`. On Windows, enable **View → Show → File name extensions** in File Explorer to avoid `credentials.json.json`. Use the original downloaded JSON without editing it.

## 8. Place it in the backend

Move the file into `wildTasks/backend/`, next to `server.js`. For example, a Windows checkout might use `%USERPROFILE%\wildTasks\backend\credentials.json`. Avoid overwriting an existing working key. Use a restricted directory and grant access only to the account running Node.

Check the location and Git exclusions from the project root. These commands show file status, never key contents.

**Windows PowerShell**

```powershell
Set-Location "$HOME\wildTasks"
Test-Path -PathType Leaf .\backend\credentials.json
git check-ignore backend/.env backend/credentials.json
```

**Linux**

```sh
cd /workspace/wildTasks
test -f backend/credentials.json && chmod 600 backend/credentials.json
git check-ignore backend/.env backend/credentials.json
```

Adjust the project location as needed. Git should list both ignored paths. If either is missing from that output, fix the exclusion before staging any files.

## 9. Copy the service account email

In **IAM & Admin → Service Accounts**, copy the **Email** for the new account. It ends in `.iam.gserviceaccount.com`. Only this email address is needed for sharing.

## 10. Share the existing spreadsheet

Open **wildTasks** in Google Sheets. Check that it is the intended spreadsheet before sharing. Choose **Share**, enter the service account email, select **Viewer**, and confirm. Keep general access restricted. If external sharing is blocked, ask the owner or administrator for an approved way to grant access.

For verification, keep Viewer access and the default read-only OAuth scope. Only change permissions for authorized writes as described in step 15.

## 11. Configure the backend

Use the repository root in your terminal. Install the dependencies on a new checkout. Preserve any existing `backend/.env` file.

**Windows PowerShell**

```powershell
npm ci --include=dev --prefix backend
if (-not (Test-Path .\backend\.env)) {
    Copy-Item .\backend\.env.example .\backend\.env
}
notepad .\backend\.env
```

**Linux**

```sh
npm ci --include=dev --prefix backend
test -f backend/.env || cp backend/.env.example backend/.env
nano backend/.env
```

Check these settings in `backend/.env`. Keep other local values that already work.

| Variable | Value |
| --- | --- |
| `PORT` | `5000` |
| `HOST` | `127.0.0.1` |
| `NODE_ENV` | `development` |
| `FRONTEND_URL` | `http://localhost:5173` |
| `GOOGLE_SHEETS_ACCESS_MODE` | `readonly` by default, including when the variable is absent |
| `SPREADSHEET_ID` | The long identifier between `/d/` and `/edit` in the wildTasks spreadsheet URL |
| `GOOGLE_APPLICATION_CREDENTIALS` | `./credentials.json` |

Use the spreadsheet ID alone. A full URL or the numeric `gid` of an individual tab will fail. Replace `your_spreadsheet_id_here` in your local `backend/.env`. Leave the placeholder in the tracked example. The credential setting holds a file path. Relative paths resolve from `backend/` even when you run a command elsewhere. Shell environment variables take precedence over the file. Restart the server after changing settings or keys.

## 12. Run the read-only verification

From the project root in PowerShell or Linux, run the following command. You do not need a running server.

```sh
npm run db:check --prefix backend
```

A successful check prints one line per tab with the actual numeric ID and `OK`. Exit code 0 means all four schemas matched. Exit code 1 means configuration, connectivity or validation failed. Immediately after the command, use `$LASTEXITCODE` in PowerShell or `echo $?` in Linux to see the exit code.

| Expected tab | Reference ID | First column | Expected column count |
| --- | ---: | --- | ---: |
| projects | 0 | projectId | 5 |
| tasks | 578094871 | taskId | 11 |
| users | 926897379 | userId | 4 |
| log | 2123711980 | id | 13 |

These IDs are references. The backend retrieves current IDs by tab name, including a valid ID of zero. It reads metadata and row 1 of the expected tabs only. The [schema definitions](../backend/database/schemas/sheetSchemas.js) specify the exact column order. Spaces around headings are ignored in memory, including the trailing spaces in `taskFreq ` and `round `. Case and internal spacing still matter. Nothing is repaired or rewritten.

## 13. Test the HTTP endpoints

From the project root, start the server in one terminal with `npm run dev --prefix backend`. Keep it running and use a second terminal for the requests. If the backend is already running, use the existing process.

**Windows PowerShell**

```powershell
curl.exe -i http://127.0.0.1:5000/api/health
curl.exe -i http://127.0.0.1:5000/api/health/database
```

**Linux**

```sh
curl -i http://127.0.0.1:5000/api/health
curl -i http://127.0.0.1:5000/api/health/database
```

| Result | Meaning |
| --- | --- |
| `/api/health` returns 200 | Express is running independently of Sheets. |
| `/api/health/database` returns 200 | Connected and all four schemas matched. |
| Database returns 503 with `connected: false` | The read could not complete. Check configuration, permission or availability. |
| Database returns 503 with `connected: true` | The spreadsheet was reached and at least one expected tab or header check failed. |
| `/` returns 404 | The backend has no home page. Use the exact health paths above. |

The HTTP response contains a summary. Use the local verification command for more detail. Press Ctrl+C to stop the server when finished.

## 14. Troubleshoot safely

| Local result | What to check |
| --- | --- |
| `INVALID_SPREADSHEET_ID` | Copy the spreadsheet ID from the intended file URL and remove extra URL fragments. |
| `MISSING_CREDENTIALS` | Confirm the file exists on the server machine, the path is correct, and the Node process can read it. |
| `INVALID_CREDENTIALS` | Check that you downloaded a service account key, it is active, and your system clock is correct. Restart after replacing a revoked key. |
| `API_DISABLED` | Enable Google Sheets API in the same Cloud project as the service account. Allow a few minutes for the change to take effect. |
| `PERMISSION_DENIED` or `NOT_FOUND` | Check the account email, Viewer access and spreadsheet ID. Google can hide files the account cannot access. |
| `RATE_LIMITED` | Wait before retrying and check quotas in **APIs & Services**. Avoid rapid polling. |
| `NETWORK_ERROR` or `UNAVAILABLE` | Check internet access, proxy settings, access to Google authentication and Sheets services, and service availability. |
| Missing tab or header mismatch | Compare the reported tab, first row and expected schema. Preserve the sheet and report differences to the owner. |
| `NOT VERIFIED` | No validation result was obtained for that tab. Resolve the first reported error and rerun the check. |

### Read-only record verification

After `db:check` succeeds, run this second command from the project root in PowerShell or Linux.

```sh
npm run db:repositories --prefix backend
```

It reads existing rows, compares `getAll()` with `count()` for each repository and checks that no blank primary IDs are returned. Expect one line per tab with an aggregate count. It never prints records. Both check commands force the read-only scope even with a write-enabled backend. No sample rows or other mutations are needed.

Exit code 0 means every repository passed. Exit code 1 means one or more checks failed. `NOT VERIFIED` indicates the check could not complete. For a count mismatch, wait for other edits to finish and rerun the read-only command. A successful header check alone cannot establish that every stored value is valid.

## 15. Select the access mode

| Mode in `backend/.env` | Minimum file permission | OAuth scope for repositories |
| --- | --- | --- |
| `GOOGLE_SHEETS_ACCESS_MODE=readonly` | Viewer | `https://www.googleapis.com/auth/spreadsheets.readonly` |
| `GOOGLE_SHEETS_ACCESS_MODE=readwrite` | Editor | `https://www.googleapis.com/auth/spreadsheets` |

An absent setting defaults to `readonly`. Other values fail configuration validation. Creating, updating or deleting in read-only mode raises `DATABASE_READ_ONLY` before contacting Google.

For **authorized writes only**, follow these steps on the machine running the backend.

1. Open the intended spreadsheet and choose **Share**. Under **People with access**, find the exact service account email. Open its **Viewer** menu, choose **Editor**, and select **Save**. Keep general access restricted.
2. From the project root, open the ignored file with `notepad .\backend\.env` in PowerShell or `nano backend/.env` in Linux. Add or replace just the line `GOOGLE_SHEETS_ACCESS_MODE=readwrite`. Do not edit the tracked template or the JSON key.
3. Stop the backend with Ctrl+C and start it again using `npm run dev --prefix backend`. Confirm that an environment variable in your shell is not overriding the file.
4. Use the read-only checks above to confirm access. They do not prove write permissions. Avoid experimenting on the live spreadsheet. To return to read-only access, set the mode to `readonly`, restart and change the service account back to **Viewer**.

Phase 3 provides internal repository methods only. No entity HTTP endpoints are available. See the [repository contract](../README.md#repository-contract).

## 16. Mapping existing rows

The repositories validate the header order and retain the original row position before skipping blank IDs. A blank or whitespace-only ID excludes the entire row, even if it contains a task frequency, status or user role. The original headings and reference rows remain intact. IDs are trimmed strings. New IDs are UUIDs generated by the backend. Duplicate IDs block the operation.

| Field | Accepted values and handling |
| --- | --- |
| Dates | Write ISO `YYYY-MM-DD`. Native Sheets dates are requested as whole serial days from 1899-12-30 in UTC. Existing text can use ISO or unambiguous day/month/year or month/day/year with matching `/` or `-` separators. `31/12/2026` means `2026-12-31`. Text such as `03/04/2026` is ambiguous and fails. Invalid dates and fractional serials fail. |
| Mobile and survey numbers | Use plain text. Existing numeric cells become strings. Leading zeros already lost to numeric storage or supplied only by custom display formatting cannot be recovered from raw values. |
| Task assignees | Use an array of nonblank strings in application code. Store a single JSON cell such as `["user-id-1","user-id-2"]`. Blank cells read as `[]`. Comma-separated text, malformed JSON and non-string entries fail. |
| Percentage and coordinates | Use finite numbers or plain decimal text. Completion must be between 0 and 100. Zero differs from a blank. Sheets percentage formatting can display a stored fraction, so use the underlying 0–100 value. |
| Other fields | Missing trailing cells map to empty strings. Use the enum choices in the [schemas](../backend/database/schemas/sheetSchemas.js) for new values. Project status choices are proposed defaults and existing custom statuses are preserved. Photo URLs use HTTP or HTTPS. |

Investigate `INVALID_RECORD`, `DUPLICATE_PRIMARY_ID` and `SCHEMA_MISMATCH` with the sheet owner. Do not repair headers automatically. Repository read failures can also report `DATABASE_UNAVAILABLE` or `RATE_LIMIT_EXCEEDED`. For `PERMISSION_DENIED`, check the target file, service account email and required permission for the operation.

## 17. Recover from an uncertain write

The backend serializes mutations in one process and rechecks primary IDs before changes. Google Sheets has no full relational transaction across those reads and writes. Another application instance, a manual edit or a sort can change the sheet between the final check and the write. Avoid concurrent external editing during mutations.

Transient reads have up to three attempts with exponential backoff and jitter. The backend issues each write once. A timeout or lost response can occur after Google has applied it. For `AMBIGUOUS_WRITE_RESULT`, pause related mutations and reconcile privately.

1. Retain the attempted primary ID from `error.attemptedId` in the trusted calling code. This also provides the generated UUID for an uncertain append. Never log record data or send raw errors to the client.
2. When reads are available, call `getById(id)` again. For an append, check whether that UUID already exists. For a patch, compare the intended fields. For deletion, check whether the ID is absent. Never reuse a previous row number.
3. If the expected state is present, avoid sending the write again. If the outcome is unclear, check the file's version history with the owner and wait for pending requests to settle. A single immediate miss can race an in-flight write. Retrying `create` generates another ID and could duplicate the record. Resume only after establishing what happened.
