# wildTasks Mobile Phase 03.1 — Expo environment configuration

## Diagnosis

The footer “Mobile preview · development · Not configured” is a pre-request state. In Phase 03 it meant the app initialized with an absent/empty EXPO_PUBLIC_API_URL or the unchanged YOUR_LOCAL_IP template. The health effect returned before fetch. An invalid URL, backend failure or blocked HTTP request has a different outcome. The owner verified the public health response using Android Chrome. That proves browser reachability at the time of testing. It cannot establish which URL Expo delivered to the app.

**Reproduced defect.** The configuration module evaluated loadConfig once on import. The provider initialized its status once and its effect depended only on a retry counter. A test against the original checkout started with no URL, supplied a valid public variable and rerendered. It made zero requests instead of one. The missing-configuration state also offered no Retry. A full cold launch with a correct environment should already have worked. The precise reason the owner's Windows session initially lacked a usable URL remains unverified. This workspace has only the tracked mobile/.env.example.

**Checks.** Reviewed the example, config loader, client, health service, footer, root layout, package scripts, Expo config and Jest setup. The names and Expo-compatible direct dot accesses were correct. The existing private IPv4 validator accepted the supplied address. Development is the default. The client appends health to a base ending in /api. There is no custom Metro or Babel override. Jest's environment clearing is test-only. In an isolated copy the SDK 58 Android development bundle used Expo's virtual environment and loaded a real temporary mobile/.env. No test setup code was needed in the runtime bundle. A missing file, a Windows .txt extension, an unedited example, an overriding variable or a stale Metro session can still leave the effective value unset.

## Changes

- mobile/src/config/environment.ts now reads both direct Expo expressions on demand. It classifies missing, placeholder and invalid settings. HTTP remains limited to local development. Staging and production require HTTPS.
- mobile/src/api/client.ts and mobile/src/api/health.ts use current settings by default and accept the provider's validated snapshot for a consistent request. No guessed host, credential or fallback port.
- mobile/src/components/ConnectionStatus.tsx ties probe results to the active configuration. Changes cancel stale work and trigger a fresh probe on rerender. Development logs show only a category and guidance or environment name. The development footer gives actionable missing/placeholder hints. Branding, screens and user navigation remain intact.
- mobile/tests/api.test.tsx and mobile/tests/environment.test.ts exercise the public environment inputs directly, including mid-render changes, exact path, successful status, invalid/placeholder settings, failure and retry, and HTTPS enforcement.
- docs/mobile/phase-03-1-report.md records verification and recovery. No dependency, backend, website, listener, database, schema, credential or local environment changes.

## Verification

| Check | Result |
|---|---|
| Strict TypeScript and ESLint | Passed |
| Mobile default Jest Expo and Android | 65/65 each, same cases on both presets |
| Backend | 552/552 |
| Web | 296/296 |
| Distinct automated cases | 913 passed |
| Frontend production build | Passed |
| Android development bundle | Metro built successfully with an isolated temporary .env |
| Bundled JS smoke check | Ran the generated Expo environment, config, client and health modules in Node with mocked fetch. One GET to the configured /api/health returned connected |
| Physical Android and iPhone | Phase 03.1 verification pending |

The component test requires the exact text “Mobile preview · development · Backend connected”. No device runtime, live Sheets or hosted staging test was performed. Temporary Metro servers were stopped.

## Windows PowerShell recovery

These checks can diagnose the current checkout. The code changes will be available on Windows only after approval, push and pull. Stop old Metro terminals with Ctrl+C. Keep the working backend and private health listener running. Use a fresh PowerShell window.

```powershell
Set-Location C:\Users\admin\wildTasks\mobile
Get-ChildItem -Force -Name .env*
Get-ChildItem Env: | Where-Object Name -Match '^(EXPO_PUBLIC_API_URL|EXPO_PUBLIC_APP_ENV|EXPO_NO_DOTENV|EXPO_NO_CLIENT_ENV_VARS)$' | Select-Object Name
ipconfig
if (!(Test-Path -LiteralPath .\.env)) { Copy-Item .\.env.example .\.env }
code .\.env
```

Use the actual Wi-Fi IPv4 address that works from the phone. Replace YOUR_COMPUTER_LAN_IP below. Save the two settings in mobile/.env as UTF-8, preserving any other local lines. Avoid duplicate keys. The file belongs beside mobile/package.json. Do not include /health, credentials or quotes around the entire assignment.

```dotenv
EXPO_PUBLIC_API_URL=http://YOUR_COMPUTER_LAN_IP:5000/api
EXPO_PUBLIC_APP_ENV=development
```

Check mobile/.env.local, .env.development and .env.development.local for competing values. An inherited shell variable may also take precedence. In a dedicated development terminal, clear only the current process overrides and compare Expo's resolved settings with the known listener without printing the values.

```powershell
Remove-Item Env:EXPO_PUBLIC_API_URL,Env:EXPO_PUBLIC_APP_ENV,Env:EXPO_NO_DOTENV,Env:EXPO_NO_CLIENT_ENV_VARS -ErrorAction SilentlyContinue
$lan = Read-Host 'Enter the current Wi-Fi IPv4 address only'
$api = "http://${lan}:5000/api"
Invoke-RestMethod "$api/health"
node -e "const {env}=require('@expo/env').parseProjectEnv(process.cwd(),{mode:'development'}); console.log({urlMatches:env.EXPO_PUBLIC_API_URL===process.argv[1],modeMatches:env.EXPO_PUBLIC_APP_ENV==='development'})" $api
npx expo start --clear --port 8085
```

Expect both checks true. If either is false, correct the saved file or override and restart. Close the older Expo Go project, scan this terminal's new QR and fully reload. Look for the configured diagnostic and the connected footer. A file edit alone cannot update a bundle that Expo never refreshed.

If the saved configuration still fails, isolate file resolution by stopping Metro and explicitly setting both public values in the same development terminal.

```powershell
$env:EXPO_PUBLIC_API_URL = $api
$env:EXPO_PUBLIC_APP_ENV = 'development'
npx expo start --clear --port 8086
```

Scan the new QR. If this works, resolve the dotenv file or override discrepancy before relying on it in a fresh shell. Close that terminal to discard temporary values. If configured but unreachable, verify private Wi-Fi, listener, OS cleartext policy and firewall. Never open the authenticated API on the LAN. Test Retry after restoring connectivity. Backend connected describes liveness only.

### Reproduce regression checks

```powershell
Set-Location C:\Users\admin\wildTasks\mobile
npm run typecheck
npm run lint
npm test -- --testTimeout=60000
npm run test:android -- --testTimeout=60000
Set-Location ..
npm test --prefix backend
npm test --prefix frontend
npm run build --prefix frontend
```

Phase 03.1 awaits review. No commit, push or Phase 04 implementation.
