# Phase 06 verification · Windows PowerShell

Use the checkout containing Phase 06. Until approved and pushed, an older GitHub checkout will show Phase 05. Keep uncommitted dependency corrections and ignored configuration safe. No dependency changed in Phase 06. Use Node 24. Run npm ci --include=dev inside a package only if its dependencies are missing and the current lockfile is the version you want installed.

## 1. Automated verification without devices

```powershell
Set-Location C:\Users\admin\wildTasks
git status --short --branch
node --version
npm test --prefix backend
npm test --prefix frontend
npm run build --prefix frontend

Set-Location .\mobile
npm run typecheck
npm run lint
npm test -- management.test directoryCache.test database.test session.test navigation.test --verbose --testTimeout=60000
npm test
npm run test:android
npx expo install --check
npx expo-doctor
npm run export
Set-Location ..
git diff --check
```

The targeted Jest run is the synthetic screen verification path. It mounts protected components with test-only fixtures and simulated HTTP. It checks form validation, expiry, navigation, filters, named confirmations, cache restrictions and conflict handling. No preview login is built into the app. Tests use temporary SQLite files and an adapted Node SQLite bridge. The backend suite exercises the HTTPS bearer flow with fictional business records and a simulated Google provider. No live account, SMTP, Sheet or device is required.

To validate the existing OpenAPI 3.1 contract using Python in an isolated tool environment, run these commands from the repository root.

```powershell
$validator = Join-Path $env:LOCALAPPDATA 'wildTasks-openapi'
py -m venv $validator
$python = Join-Path $validator 'Scripts\python.exe'
& $python -m pip install openapi-spec-validator
& $python -m openapi_spec_validator .\docs\mobile\openapi.yaml
```

## 2. Separate PostgreSQL integration

Use only the disposable local wildtasks_auth_test database described in [PostgreSQL setup](postgresql-setup-guide.md). This suite migrates and writes fictional authentication data. Never supply a production database.

```powershell
Set-Location C:\Users\admin\wildTasks\backend
$login = Get-Credential -UserName wildtasks_owner -Message 'Local PostgreSQL test role'
$encoded = [uri]::EscapeDataString($login.GetNetworkCredential().Password)
$env:AUTH_TEST_DATABASE_URL = "postgresql://wildtasks_owner:$encoded@127.0.0.1:5432/wildtasks_auth_test"
try { npm run auth:integration } finally {
  Remove-Item Env:AUTH_TEST_DATABASE_URL
  Remove-Variable encoded,login
}
```

## 3. Expo Go smoke test

Use a separate window, the same trusted private Wi-Fi and an SDK 58 compatible Expo Go. The literal placeholder disables network checks. No USB forwarding, native compile or backend required.

```powershell
Set-Location C:\Users\admin\wildTasks\mobile
$env:EXPO_PUBLIC_APP_ENV = 'development'
$env:EXPO_PUBLIC_API_URL = 'http://YOUR_LOCAL_IP:5000/api'
$env:EXPO_PUBLIC_MOBILE_AUTH = 'disabled'
$env:EXPO_PUBLIC_SQLITE_CHECK = 'enabled'
npx expo start --go --lan --clear
```

Scan the QR code. Confirm the welcome banner, Login, Registration and Check sample database. Confirm seven tables, CRUD passed and the synthetic marker after restarting the same project. Projects and Users must remain unavailable while signed out. No hidden preview account exists. Use only fictional input in preview forms. Stop Metro with Ctrl+C and close the terminal to remove overrides. These steps verify public UI and synthetic SQLite only.

## 4. Later authenticated acceptance

Follow [mobile authentication testing](mobile-authentication-testing.md) only after trusted HTTPS and a real isolated session are available. Expo Go cannot validate SQLCipher or the custom Google return scheme. Native compilation remains deferred. Do not enable write access to the current staging spreadsheet. The LAN health listener must stay health-only.

1. With an approved active member, confirm Home → Projects lists assigned projects only. Open a project, check dates and UUID, try filters, search, sorting, pagination and pull-to-refresh. No create/edit/delete controls or Users route should be usable.
2. With an approved admin, verify the directory, role filter, partial mobile search, own row restrictions and fresh details. Test long names, keyboard, back/discard, large text, light/dark modes and screen readers on both platforms.
3. Use only the automated fixtures for writes today. After separate approval of a writable isolated environment, verify same-day project creation, edited dates, conflict handling, inactive user creation, activation, session revocation and named cancellation. Delete only the test records. Never change existing accounts or the last linked administrator.
4. Simulate network loss, retry, expiry, role change, background and logout. Check that no contact list or member project snapshot is available on failed refresh. Unsaved modal input is memory-only and can be lost when the app backgrounds. Recheck any in-flight submission on return.
5. After native security verification, opt in only on an isolated staging source containing synthetic records via EXPO_PUBLIC_DIRECTORY_CACHE=synthetic in a development build. Verify encrypted project writes, ID/type-only user projection, eviction, lock and pending-draft retention. Without this opt-in or a ready SQLCipher store the UI remains online-only.
