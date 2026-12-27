# Mobile Phase 04 testing

## Windows PowerShell

Use Node 24 and the approved checkout. Close Metro before reinstalling. Keep local settings and do not pull over uncommitted work.

```powershell
Set-Location C:\Users\admin\wildTasks
git status --short --branch
npm ci --include=dev --prefix backend
npm ci --include=dev --prefix frontend
npm ci --include=dev --prefix mobile
node --test backend/tests/nativeAuth.test.js
npm test --prefix backend
npm test --prefix frontend
npm run build --prefix frontend
Set-Location .\mobile
npm run typecheck
npm run lint
npm test -- --testTimeout=60000
npm run test:android -- --testTimeout=60000
npx expo install --check
npx expo-doctor
npm run export
```

The isolated tests exercise registration, login, Google claims, reset, refresh, role checks and logout. They generate temporary TLS keys in memory and use fictional accounts, simulated time and mail capture. The mock Google provider never contacts Google. No TLS verification setting needs to change.

## Current server and preview

Terminal one uses the existing local configuration. No database request is required.

```powershell
Set-Location C:\Users\admin\wildTasks
npm run dev --prefix backend
```

Terminal two checks liveness and starts the preview. Preserve the existing phone-reachable health URL in mobile/.env. See the [connectivity guide](mobile-api-integration-guide.md) if the private listener is needed.

```powershell
Set-Location C:\Users\admin\wildTasks\mobile
Invoke-RestMethod http://127.0.0.1:5000/api/health
$env:EXPO_PUBLIC_APP_ENV = 'development'
$env:EXPO_PUBLIC_MOBILE_AUTH = 'disabled'
npx expo start --go --clear
```

Scan the Expo QR code. Check Welcome, Retry and preview disclosures. Use fictional input. The LAN health endpoint cannot log in. Stop Metro with Ctrl+C.

## Only after an isolated HTTPS authentication service is approved and configured

An approved test host, device-trusted TLS, durable adapter and sandbox mailbox are prerequisites. Configure OAuth clients only for Google tests. Do not point this at production. In a fresh PowerShell terminal with Android Studio, the Android SDK and compatible JDK installed, connect a USB debugging device and authorize the computer.

```powershell
Set-Location C:\Users\admin\wildTasks\mobile
$env:EXPO_PUBLIC_APP_ENV = 'staging'
$env:EXPO_PUBLIC_API_URL = Read-Host 'Approved isolated HTTPS API base ending in /api'
if ($env:EXPO_PUBLIC_API_URL -notmatch '^https://[^/?#@]+/api$') { throw 'Check the HTTPS API base' }
$env:EXPO_PUBLIC_MOBILE_AUTH = 'enabled'
Invoke-RestMethod "$env:EXPO_PUBLIC_API_URL/health"
adb devices
npx expo run:android --device
```

This builds a local debug app with the custom scheme. For iPhone, Windows cannot compile iOS locally. On a Mac with Xcode, CocoaPods and approved signing, open Terminal in mobile and run the following with the approved HTTPS address.

```sh
npm ci --include=dev
export EXPO_PUBLIC_APP_ENV=staging EXPO_PUBLIC_MOBILE_AUTH=enabled
read -r EXPO_PUBLIC_API_URL
export EXPO_PUBLIC_API_URL
npx expo run:ios --device
```

Paste the API address when read waits for input. Use a fresh terminal to return to ordinary preview settings.

## Device checklist for both systems

1. Cold launch and follow a direct Profile link while signed out. Expect Login. Verify dark/light themes, keyboard, password visibility and screen reader feedback.
2. For a preapproved unlinked regular test member, request an invitation. Retrieve the code from the sandbox before entering fields because backgrounding clears form input. Enter name, email, code, a unique varied test passphrase of 15–128 characters, matching confirmation and acknowledgement. Check rejection for mismatch and reuse. No directory row should be created.
3. Try an incorrect password and an unknown email. Compare generic errors. Log in correctly and inspect Profile. Check no private data before login. Verify memory-only login does not survive restart. Select Remember me and repeat with network, then offline. Offline startup must refuse access and requires fresh login.
4. Use Forgot password, request a code, open Enter reset code and enter the email, current code and matching new passphrase. Verify expiry after 15 minutes, one-time use, old password rejection and old-session revocation. Never paste codes into bug reports.
5. Test Google cancellation, then sign in with a separate prelinked Google test account. Verify callback return and role. Unknown and disabled identities must fail. Check session renewal after ten minutes. Log out online, try Back and reopen Profile. Switch accounts and check previous data is absent.
6. Optional Postman contract examples are in docs/postman/wildTasks-mobile-phase-04.postman_collection.json. They skip unless baseUrl is exactly https://127.0.0.1:5443/api and isolatedTest is yes. That fixture server is not started by the test suite for manual use. Use only a separately approved isolated service, a trusted certificate and ephemeral local test variables. Never save tokens or sync secrets. Callback is browser-only. Do not run the collection against live systems.

## Phase 04.1 isolated staging configuration

The default preview stays available. When using Expo Go explicitly select `npx expo start --go --clear` after installing the development client. The new authentication process is separate from the existing HTTP health server. Use fresh terminal windows without inherited application variables, since process variables override env files.

1. Install [PostgreSQL](postgresql-setup-guide.md), prepare [Mailpit](smtp-setup-guide.md) and a trusted HTTPS certificate for the API hostname. For host-only tests a local developer CA can issue a certificate with localhost and 127.0.0.1 names. Trust that CA explicitly on the testing client. For physical devices use a certificate accepted by the app and browser. Never turn off trust checks.
2. Obtain an authorized read-only test directory with the existing headers, a unique active regular member without a Google subject for password tests and a separate prelinked test Google account for OAuth. Use only a sandbox mailbox. A private service-account credential with Viewer access belongs outside the repository. The spreadsheet ID is the value between /d/ and /edit in its URL. Keep your ordinary backend/.env, wildTasks_TEST readwrite setting and live data unchanged.
3. Create a separate ignored file in a fresh terminal. Use a password manager to generate a unique random session secret of at least 32 bytes encoded in base64. Use the existing sandbox browser client ID from Google Auth Platform. The two timeout values below are for browser sessions. The HTTPS frontend origin must be the exact approved test origin without a trailing slash.

```powershell
Set-Location C:\Users\admin\wildTasks\backend
git check-ignore .env.auth
notepad .env.auth
```

Save as All files so Windows does not append .txt. Replace placeholders and add the PostgreSQL and SMTP blocks from their setup guides. Do not set SPREADSHEET_ID or GOOGLE_APPLICATION_CREDENTIALS for staging.

```dotenv
NODE_ENV=staging
HOST=127.0.0.1
PORT=5443
FRONTEND_URL=https://localhost:5173
GOOGLE_CLIENT_ID=REPLACE_WITH_SANDBOX_WEB_CLIENT_ID
SESSION_SECRET=REPLACE_WITH_NEW_RANDOM_SECRET
SESSION_IDLE_TIMEOUT_MINUTES=30
SESSION_ABSOLUTE_TIMEOUT_HOURS=8
GOOGLE_SHEETS_ACCESS_MODE=readonly
STAGING_SPREADSHEET_ID=REPLACE_WITH_TEST_DIRECTORY_ID
STAGING_GOOGLE_APPLICATION_CREDENTIALS=C:/private/test-viewer.json
TLS_CERT_FILE=C:/private/api-chain.pem
TLS_KEY_FILE=C:/private/api-key.pem
MOBILE_AUTH_ENABLED=true
```

4. For Google, add only the approved [broker settings](google-sign-in-setup.md). With Mailpit running and both adapter blocks populated, use the following commands. Run migration only on your intended isolated database. Stop on a failed check. Use the least-privileged runtime database role after migration.

```powershell
node --env-file=.env.auth scripts/authInfrastructure.js check
node --env-file=.env.auth scripts/authInfrastructure.js migrate
node --env-file=.env.auth scripts/authInfrastructure.js smtp
npm run auth:serve
```

5. With a trusted loopback certificate and the Android USB reverse tunnel from the [build guide](mobile-development-build-guide.md), the following example is suitable when localhost is covered by that certificate. Replace the address with the approved matching HTTPS origin if necessary. Run this in the mobile terminal before starting Metro.

```powershell
Set-Location C:\Users\admin\wildTasks\mobile
$env:EXPO_PUBLIC_APP_ENV='staging'
$env:EXPO_PUBLIC_API_URL='https://localhost:5443/api'
$env:EXPO_PUBLIC_MOBILE_AUTH='enabled'
Invoke-RestMethod "$env:EXPO_PUBLIC_API_URL/health"
adb reverse tcp:5443 tcp:5443
adb reverse tcp:8081 tcp:8081
npx expo run:android --device --no-bundler
npx expo start --dev-client --localhost --clear
```

Complete the device checklist above. Restart only the HTTPS backend after remembered login to verify PostgreSQL persistence. An unavailable service, missing adapter, expired credential or denied account must never unlock private screens. The isolated integration suite can be run without OAuth resources, SMTP provider, Google credentials or physical devices using the PostgreSQL guide.
