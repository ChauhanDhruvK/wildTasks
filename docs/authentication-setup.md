# Google sign-in on Windows

Use one trusted local machine and one backend process. The developer needs access to Google Cloud, a disposable spreadsheet and real Google accounts for the interactive checks. Keep credentials and session material private.

## 1. Prepare the approved version

After the changes reach main, stop both development servers with Ctrl+C. In VS Code open a PowerShell terminal.

```powershell
Set-Location C:\Users\admin\wildTasks
git status --short
git switch main
git pull --ff-only origin main
npm ci --include=dev --prefix backend
npm ci --include=dev --prefix frontend
```

If status shows work in progress, save it separately before switching. Leave your existing local environment files and service account key in place. Follow the [backup and migration guide](phase-14-migration.md) through the schema check before bootstrap.

## 2. Create the Web client

1. Sign in to [Google Cloud Console](https://console.cloud.google.com/) and select the intended development project. The existing Sheets service account handles storage separately. Human sign-in needs no Sheets access or service account key.
2. Under Google Auth Platform → Branding, configure wildTasks, a support address and developer contact. Under Audience choose Internal for a qualifying Workspace organization or External in Testing and add the intended test accounts. Limit data access to basic identity (openid, email and profile). Include both administrator and regular testers when applicable.
3. Under Clients → Create client choose **Web application**. Add exactly `http://localhost:5173` under Authorized JavaScript origins. Omit any path or trailing slash. The GIS button uses a JavaScript callback, so this flow needs no redirect URI. Save and allow time for propagation.
4. Copy the public client ID ending in `.apps.googleusercontent.com`. Leave any OAuth client secret out of both applications. The server uses Google's public signing keys.

See Google's [client setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid), [button guide](https://developers.google.com/identity/gsi/web/guides/display-button) and [token verification guidance](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).

## 3. Configure local files

Generate a unique signing secret once in a private terminal. Do not record the terminal or share its output.

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
code backend/.env frontend/.env
```

Edit the existing entries without duplicating keys. Replace both placeholders below locally. Preserve the verified test ID, readwrite mode and private credentials path.

```dotenv
HOST=127.0.0.1
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
GOOGLE_CLIENT_ID=<public Web client ID>
SESSION_SECRET=<random output above>
SESSION_IDLE_TIMEOUT_MINUTES=30
SESSION_ABSOLUTE_TIMEOUT_HOURS=8
```

In `frontend/.env` set only `VITE_GOOGLE_CLIENT_ID` to the same public ID for authentication. Existing API URL settings can stay. Local Vite proxies `/api` to loopback port 5000, keeping the browser on localhost for strict cookies. Never put secrets in VITE variables. The server rejects missing or malformed settings, secrets shorter than 32 characters or with fewer than 12 distinct characters, idle values outside 1–1440 minutes, absolute values outside 1–168 hours and production mode. Use integer timeouts.

## 4. Bootstrap once, offline

With both servers stopped follow the migration guide's ID and backup checks. Choose an independently verified Gmail or managed Google Workspace address you control. Confirm spelling, role and mobile before activation. Avoid aliases and unverified third-party mailboxes.

```powershell
npm run auth:setup --prefix backend -- bootstrap
```

Enter the test ID, `BACKED UP wildTasks_TEST`, the email, mobile and the exact reviewed matching user UUID (mobile must match) or `NEW` for an absent email. Confirm `ACTIVATE ADMIN`. This trusted operator action requires exclusive access. It refuses ambiguous matches or any active, previously signed-in or linked account in the file. There is no public bootstrap endpoint. If it stops, inspect the file before retrying. Never clear existing bindings to rerun it.

## 5. Start and register users

In separate PowerShell terminals run from the repository root.

```powershell
Set-Location C:\Users\admin\wildTasks
npm run dev --prefix backend
```

```powershell
Set-Location C:\Users\admin\wildTasks
npm run dev --prefix frontend
```

Open [login](http://localhost:5173/login) and use the approved Google account. In Users → New User enter the next verified email and mobile, choose User, check Active account and save. Review existing inactive rows individually via Edit. Test a second trusted administrator's login before changing the first administrator. Always verify the owner of an address before activation, especially reassigned Workspace mailboxes.

Only a unique, active, registered account can link. The first verified Gmail address or Workspace identity with a hosted domain can bind automatically. Later logins require the same Google subject and matching normalized email. Linked email changes and client-supplied subjects are blocked. Each successful identity check writes the binding and UTC last login before session establishment. A storage failure prevents sign-in.

For other email domains leave the user inactive. Only if an authorized operator independently confirms the person, email and immutable Google subject through a trusted identity source, stop the servers, back up and run `npm run auth:setup --prefix backend -- prelink`. Supply test ID, backup confirmation, email, inactive UUID, verified subject and `VERIFIED SUBJECT`. Never accept a pasted token or unverified decoded payload. The command requires a unique unused subject and previously unlinked inactive record. Restart and activate through Users after review. Without independent proof, leave access disabled.

Continue with [local verification](authentication-testing.md) and the [permission matrix](authorization-matrix.md).
