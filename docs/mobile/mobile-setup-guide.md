# Mobile Phase 03 · Windows setup

This preview runs independently. Use fictional details only. Login and Registration validate locally and never open a session. Keep existing backend and frontend settings untouched. No spreadsheet, OAuth client, account activation or server startup is needed.

## 1. Check the checkout

Open PowerShell in VS Code. If using an already prepared local checkout, skip the pull.

```powershell
Set-Location C:\Users\admin\wildTasks
git status --short --branch
Get-ChildItem -Force .\mobile -ErrorAction SilentlyContinue
```

If you find local changes or an earlier partial mobile installation, preserve them before pulling. In particular, a Git pull may collide with untracked files. Back up your work outside this checkout, including any private local configuration, compare package.json and lockfiles and resolve differences deliberately. Do not run create-expo-app over an existing folder, delete the source or commit private files. Once main is clean and ready:

```powershell
git switch main
git pull --ff-only origin main
Set-Location .\mobile
node -v
npm -v
npm config get strict-ssl
Get-Content .\package.json
```

Use Node 24 LTS, at least 24.3 in that major. Cloud used 24.22.3 and npm 11.19.1. TLS verification should be true. Use the project-local Expo CLI. An old globally installed expo-cli is unnecessary.

## 2. Install and start

```powershell
npm ci --include=dev
npx expo install --check
npx expo-doctor@1.21.9
npm start
```

Run these inside mobile. From the repository root the equivalents for installation and start are `npm ci --prefix mobile --include=dev` and `npm start --prefix mobile`. A clean install rebuilds generated node_modules from the lockfile. If a command fails, resolve that error first. Do not regenerate the lockfile to hide installation errors.

Use a trusted private Wi-Fi network for phone testing. Allow Node through Windows Firewall only on the private network if required. Metro usually uses port 8081. Use the address actually printed by Expo. Never expose the backend or use a public tunnel for this preview. For emulator-only development you can use `npm start -- --localhost`. Stop Metro with Ctrl+C when done.

- **Physical Android:** Install the official compatible Expo Go, open Scan QR Code and scan Metro's QR. The phone must reach the PC. If SDK 58 is unavailable in that client, use an approved compatible development build or check [Expo Go versions](https://expo.dev/go).
- **Physical iPhone:** Install the official Expo Go from the App Store. Scan with the iOS Camera, open Expo Go and allow local network access if prompted. The iPhone needs a compatible SDK. If unavailable, plan a signed development build with the owner. Running an iOS simulator locally requires macOS and Xcode.
- **Android emulator:** Install Android Studio, Android SDK and platform tools. Create and boot an AVD in Device Manager. Confirm `adb devices` lists the emulator. Press A in the Expo terminal or use `npm run android` from mobile. On macOS press I for a configured iOS simulator.

## 3. Public environment values

The default preview works without a .env. For an optional local file use:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
ipconfig
code .env
```

The literal template or an absent API URL in development leaves the API unconfigured. A configured app checks only GET /api/health. See [phone instructions](mobile-api-integration-guide.md). Allowed modes are development, staging and production. An explicit URL must end in /api, optionally with a trailing slash. Credentials, query strings and fragments are rejected. Plain HTTP is limited to local addresses in development. Staging and production require HTTPS. Restart Metro after editing public configuration, using `npm start -- --clear` if stale.

| Context | EXPO_PUBLIC_API_URL example | Reachability |
|---|---|---|
| Physical Android or iPhone | `http://192.168.1.50:5000/api` | Replace the example with the PC's private Wi-Fi IPv4 address only if an approved endpoint is listening there. Phone localhost points to the phone. |
| Android Studio emulator | `http://10.0.2.2:5000/api` | Standard emulator alias for the host loopback service. |
| iOS simulator on a Mac | `http://127.0.0.1:5000/api` | Refers to the local Mac host in the simulator environment. |
| Future staging | `https://staging.example.org/api` | Example only. Use an owner-approved TLS host and set EXPO_PUBLIC_APP_ENV to staging. |

**The current Express application binds loopback.** Putting a PC IP in a file does not make that API reachable on a physical phone. Metro serves app code only. Mobile OS cleartext policies can also block HTTP. Leave the server binding, browser origin checks and security settings intact. Use the optional private health listener for development probes. Business data requires future native identity approval. Never copy backend secrets, private keys, session material or a Sheets ID into mobile.

## 4. Repair a partial installation

For ECONNRESET, check network reliability, proxy policy and the registry before retrying.

```powershell
npm config get registry
npm config get strict-ssl
npm ping
Test-NetConnection registry.npmjs.org -Port 443
npm cache verify
npm ci --include=dev --fetch-retries=4 --fetch-retry-mintimeout=10000 --fetch-retry-maxtimeout=60000
```

Use the approved HTTPS registry and organization-provided CA if required. Avoid disabling TLS checks, using an HTTP mirror, or sharing proxy credentials. Expo Doctor also needs the Expo API and React Native Directory. For a managed network with existing trusted HTTPS_PROXY settings on Node 24, try `$env:NODE_USE_ENV_PROXY='1'` in that terminal before retrying Doctor. This preserves certificate checks.

For EPERM, stop Metro and tests with Ctrl+C. Close editors or Explorer windows holding generated folders. Identify the specific process before stopping it.

```powershell
Get-Process node -ErrorAction SilentlyContinue
Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue
Get-Location
Test-Path .\package-lock.json
```

Close only your own running job. Restart Windows if a lock persists. Work in a short, writable folder outside synced or protected directories. Retry `npm ci --include=dev`. If a stale generated node_modules still blocks replacement, confirm you are in wildTasks\mobile, rename only that generated folder to an unused backup name outside the repository and retry. Leave app, src, assets, package files and local settings intact. Do not disable security software or run unrelated processes as administrator.

If package.json and the lockfile disagree, compare them against approved main and recover the matching pair while preserving local edits. If port 8081 is occupied by another application, use `npm start -- --port 8082`. Continue with [verification](mobile-testing-guide.md).
