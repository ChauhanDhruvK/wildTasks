# SQLite testing on Windows

Use Node 24 and PowerShell. Run these after the reviewed Phase 05 files are available locally. Keep any local dependency corrections backed up. If Git shows local package or lockfile edits, compare them before installing. npm ci replaces installed packages with the lockfile versions. Stop Metro before installation. Do not change the deferred native project.

```powershell
Set-Location C:\Users\admin\wildTasks
git status --short --branch
node --version
npm test --prefix backend
npm test --prefix frontend
npm run build --prefix frontend
Set-Location .\mobile
npm ci --include=dev
npm run typecheck
npm run lint
npm test -- database.test storageLifecycle.test
npm test
npm run test:android
npx expo install --check
npx expo-doctor
npm run export
```

The mobile tests use disposable files in the OS temporary folder and mocked device interfaces. No PostgreSQL or Sheets setup is necessary for them. The optional separate backend integration suite needs a disposable wildtasks_auth_test database using [the PostgreSQL guide](postgresql-setup-guide.md). Never point this suite at the development or business database.

## Expo Go synthetic smoke test

Use a fresh PowerShell window, SDK 58 compatible Expo Go and Android USB debugging. No account or backend needed. Keep the laptop connected. These settings apply only to this terminal.

```powershell
Set-Location C:\Users\admin\wildTasks\mobile
adb devices
adb reverse tcp:8081 tcp:8081
$env:EXPO_PUBLIC_APP_ENV = 'development'
$env:EXPO_PUBLIC_API_URL = 'http://YOUR_LOCAL_IP:5000/api'
$env:EXPO_PUBLIC_MOBILE_AUTH = 'disabled'
$env:EXPO_PUBLIC_SQLITE_CHECK = 'enabled'
npx expo start --go --localhost --clear
```

The literal placeholder keeps networking unconfigured. Press a for Android. For an iPhone on the same trusted private network use npx expo start --go --lan --clear instead of USB forwarding and scan the QR code. Keep the backend private. Do not run a native compilation.

1. Confirm the banner, Login and Registration. Tap **Check sample database**. The optional development button only exercises a separate synthetic file.
2. Expect SQLite v2, 7 tables, CRUD passed, queue 0 and Marker saved on a fresh file. Force close Expo Go without clearing its data, reopen the same project and repeat. Expect Marker found. A preexisting marker is also valid.
3. If the check fails, confirm that Expo Go supports the installed SDK and SQLite module. Keep real data out of Expo Go. A missing module or encryption failure must never trigger a plaintext account fallback.
4. Stop Metro with Ctrl+C and close the temporary terminal. A regular launch without the opt-in should show only the original two welcome actions.

## Later native acceptance

After separate approval for the deferred Android build, regenerate native configuration with the SQLCipher plugin for Android and iOS. Existing binaries cannot pick up the plugin from Metro. Follow [the development build guide](mobile-development-build-guide.md) and [authentication checks](mobile-authentication-testing.md). Verify HTTPS in the native client, enrollment, Mailpit delivery, recovery, Google callback, restart and logout with isolated accounts. Then run the [device security checks](offline-storage-security.md). Record OS, SDK, build and results without logging personal data. Keep Phase 04 physical acceptance open until completed.
