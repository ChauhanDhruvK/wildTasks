# Option B · wildTasks_TEST authentication

For isolated testing on one HTTPS staging server only. Use fictional accounts. Keep the ordinary website configuration in backend/.env unchanged. No PostgreSQL service is required. The new store starts empty. Existing PostgreSQL password hashes, pending mail codes and sessions are **not imported**. Stop old auth servers before cutover. Keep old storage and backups private, with restricted access. Never run the old server alongside this one or reactivate old sessions during rollback.

## 1. Verify the checkout offline in Windows PowerShell

Close the backend server and Metro first. Use Node 24. Run commands individually. Stop if the working tree has local changes, Git reports a conflict or any command fails. Keep ignored settings private.

```powershell
Set-Location C:\Users\admin\wildTasks
git status --short --branch
git switch main
git pull --ff-only origin main
git log -1 --oneline
npm ci --include=dev --prefix mobile
Set-Location .\backend
git check-ignore .env.auth
npm ci --include=dev
npm test
npm run auth:integration
```

The last two commands need no real Sheet. Do not proceed if the ignore check fails or the tests fail.

## 2. Configure the private server

1. Confirm the owner authorizes a hidden tab and a named range on the disposable **wildTasks_TEST** file. Check the exact spreadsheet title and copy the ID between /d/ and /edit. Verify existing users, projects, tasks and log headers. Restrict sharing to trusted testers. An editor can also alter membership, roll back revisions or delete data. Hidden tabs do not enforce secrecy.
2. Keep the existing Viewer service account for business reads. In Google Cloud, use an approved separate service account under IAM & Admin → Service Accounts for auth writes. Under APIs & Services → Library select Google Sheets API and enable it on the test project if authorized. For each new account, open Keys → Add key → Create new key → JSON only if permitted by your organization. Use two different identities, not two copies of one key. Grant no project-wide roles. Share only this test spreadsheet with its service email as Editor. Store the JSON key outside the repository in a private Windows folder. Protect business tabs against edits from that writer using Sheets protection settings. Sheets scopes alone cannot limit Editor authority to one tab.
3. Use the [HTTPS staging configuration](mobile-authentication-testing.md#sheets-isolated-staging-configuration), [Mailpit](smtp-setup-guide.md) and [Google broker](google-sign-in-setup.md). Keep SESSION_SECRET, TLS, SMTP and Google settings. Remove DATABASE_URL, AUTH_DB_LOCAL_PLAIN and AUTH_DB_CA_FILE from the ignored backend/.env.auth after securing backups. Keep the standard SPREADSHEET_ID and GOOGLE_APPLICATION_CREDENTIALS unset in this staging process. Use a fresh PowerShell window without inherited overrides.

```powershell
Set-Location C:\Users\admin\wildTasks\backend
notepad .env.auth
```

Edit existing lines once. Replace both IDs with the same verified test ID. Set the absolute paths to the separate credentials. Leave AUTH_SHEETS_KEY out until the next command.

```dotenv
NODE_ENV=staging
HOST=127.0.0.1
PORT=5443
FRONTEND_URL=https://localhost:5173
GOOGLE_CLIENT_ID=REPLACE_WITH_WEB_CLIENT_ID
SESSION_SECRET=REPLACE_WITH_INDEPENDENT_SESSION_SECRET
SESSION_IDLE_TIMEOUT_MINUTES=30
SESSION_ABSOLUTE_TIMEOUT_HOURS=8
TLS_CERT_FILE=C:/Users/admin/AppData/Local/wildTasks-https/api-chain.pem
TLS_KEY_FILE=C:/Users/admin/AppData/Local/wildTasks-https/api-key.pem
MOBILE_AUTH_ENABLED=true
GOOGLE_SHEETS_ACCESS_MODE=readonly
STAGING_SPREADSHEET_ID=REPLACE_WITH_TEST_ID
STAGING_GOOGLE_APPLICATION_CREDENTIALS=C:/private/test-viewer.json
AUTH_TEST_SPREADSHEET_ID=REPLACE_WITH_TEST_ID
AUTH_SHEETS_ACCESS_MODE=readwrite
AUTH_SHEETS_CREDENTIALS=C:/private/test-auth-writer.json
```

Keep your working session secret or generate an independent random 32-byte secret with a password manager. Use Google Auth Platform → Clients → wildTasks Web Client for GOOGLE_CLIENT_ID. Under Audience keep testing restricted to approved testers. For Android use the separate wildTasks Android Broker **Web application** client and register the exact HTTPS redirect below. The consent scopes are openid and email. Never put the broker secret into the app. For password-only testing omit all broker settings, including the redirect. For iOS see [Google setup](google-sign-in-setup.md).

Using the existing Windows Mailpit and trusted certificates, add or update these entries. Match SMTP_USER and SMTP_PASSWORD to the private mail-users.txt file. SMTP_SECURE=false on this port mandates STARTTLS.

```dotenv
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_USER=sandbox
SMTP_PASSWORD='REPLACE_WITH_MAILPIT_PASSWORD'
SMTP_FROM=auth@example.invalid
SMTP_TIMEOUT_MS=10000
SMTP_CA_FILE=C:/Users/admin/AppData/Local/mkcert/rootCA.pem
MOBILE_GOOGLE_ANDROID_CLIENT_ID=REPLACE_WITH_BROKER_CLIENT_ID
MOBILE_GOOGLE_ANDROID_CLIENT_SECRET=REPLACE_WITH_BROKER_SECRET
MOBILE_GOOGLE_REDIRECT_URI=https://localhost:5443/api/mobile/v1/auth/callback
```

Start Mailpit in another terminal if stopped. Keep it open.

```powershell
Set-Location "$env:LOCALAPPDATA\wildTasks-mail"
& C:\Tools\Mailpit\mailpit.exe --listen 127.0.0.1:8025 --smtp 127.0.0.1:1025 --smtp-auth-file .\mail-users.txt --smtp-tls-cert .\smtp.pem --smtp-tls-key .\smtp-key.pem --smtp-require-starttls
```

Return to the backend terminal. Generate a dedicated 32-byte key once. This appends it without printing it. Keep an encrypted backup outside Git and Sheets. Never put it in Expo variables. Losing or replacing it makes existing auth data unreadable.

```powershell
if (!(Test-Path .env.auth)) { throw 'Create .env.auth first' }
if (Select-String -Quiet -Path .env.auth -Pattern '^\s*AUTH_SHEETS_KEY\s*=') { throw 'Key line exists. Preserve your existing key.' }
node -e "require('node:fs').appendFileSync('.env.auth','\nAUTH_SHEETS_KEY='+require('node:crypto').randomBytes(32).toString('hex')+'\n')"
npm run auth:check
npm run auth:smtp
```

Stop on any error. Check verifies target metadata only. SMTP verifies login without sending. Neither initializes storage.

### Key backup and rotation

Restrict .env.auth to the backend operator. Record the key and associated test file ID in an access-controlled encrypted vault. Verify recovery independently. Never put the key in a Sheet, screenshot, support ticket or Git. Each encryption uses a fresh 96-bit random IV. Collisions are extremely unlikely but randomness does not guarantee uniqueness. Use a separate key per store and rotate before 2^32 encryptions under any one key or immediately on suspected compromise.

There is no in-place rekey command. Never overwrite the only working key. Stop all writers, protect the old file and backup, and seek owner approval for a new isolated test file and key. Recreate only the approved synthetic directory, pin the new ID in both settings, initialize once, verify and re-enroll. Do not copy ciphertext or sessions. Retire old access per retention policy. For suspected compromise revoke exposed credentials and invalidate affected sessions before resuming. Preserving old credentials through rotation requires a separately reviewed migration.

## 3. Owner-authorized initialization only

Only on first use after confirming the file and approving the schema addition, run the following from backend.

```powershell
npm run auth:migrate
```

This creates hidden wildtasks_auth_v1 and a WT_AUTH_REV_ named range in one batch. It validates existing storage without repairing it. It never copies SQL data. Never rerun initialization to recover a disappeared tab. Stop the server and investigate first. On subsequent starts use only the following.

```powershell
npm run auth:ready
npm run auth:serve
```

In another window run `Invoke-RestMethod https://localhost:5443/api/health`. Health confirms liveness only. For a permission, quota, integrity or key failure, verify file ID, certificate, credentials and key privately. Never disable TLS or switch to plaintext. A lost write response may represent a completed operation. Sign in again instead of retrying refresh.

## 4. Acceptance

Follow the [device checklist](mobile-authentication-testing.md) when a trusted build is available. Re-enroll only approved active regular test users without a linked Google identity using a fresh Mailpit code. Check password login, reset, old password rejection, restart with remembered login, logout and replay rejection. Check Google with a separate active prelinked test user. Confirm role restrictions and that only the auth range changes. Expo Go preview and health checks cannot certify the Google callback. Keep Android compilation deferred.

Each operation reads the encrypted snapshot and a mutation replaces it. Each image fits 24 cells of at most 40,000 base64 characters each. Quotas and latency limit throughput. Do not use multiple processes, real customer accounts or production data. Version history may retain ciphertext. Restoring an earlier valid snapshot could revive consumed tokens. The server cannot independently detect a complete rollback.

## 5. Mobile verification

In a fresh terminal for Expo Go, put both devices on trusted Wi-Fi. The sample URL deliberately disables the backend check. Scan the QR code in Expo Go. Verify the public screens and synthetic database check. Do not use actual passwords in preview.

```powershell
Set-Location C:\Users\admin\wildTasks\mobile
$env:EXPO_PUBLIC_APP_ENV='development'
$env:EXPO_PUBLIC_API_URL='http://YOUR_LOCAL_IP:5000/api'
$env:EXPO_PUBLIC_MOBILE_AUTH='disabled'
$env:EXPO_PUBLIC_SQLITE_CHECK='enabled'
npx expo start --go --lan --clear
```

Stop Metro with Ctrl+C. Only when an installed compatible development client trusts the API certificate, use a separate terminal and USB debugging for authenticated Android testing. These commands do not compile Android.

```powershell
Set-Location C:\Users\admin\wildTasks\mobile
$env:Path="$env:LOCALAPPDATA\Android\Sdk\platform-tools;$env:Path"
adb devices
adb reverse tcp:5443 tcp:5443
adb reverse tcp:8081 tcp:8081
$env:EXPO_PUBLIC_APP_ENV='staging'
$env:EXPO_PUBLIC_API_URL='https://localhost:5443/api'
$env:EXPO_PUBLIC_MOBILE_AUTH='enabled'
npx expo start --dev-client --localhost --clear
```

Use Registration with an existing approved test member, request a code, and open http://127.0.0.1:8025 on the computer. Enter the private code in the app within 15 minutes. Choose a unique test password with at least 15 characters and six distinct characters. Confirm terms, register and sign in. Test Forgot password with a new code. Verify rejection of the prior password and old sessions. Sign out before testing Google using the separate prelinked identity. Stop on certificate errors. Never use the LAN health listener for credentials.
