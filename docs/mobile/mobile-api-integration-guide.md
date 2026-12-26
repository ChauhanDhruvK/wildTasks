# Mobile API integration and Windows checks

## Client contract

Only the shared ConnectionProvider initiates a request on mount when configured. ConnectionStatus in the common screen footer shows the last probe and offers Refresh or Retry. Unmount aborts outstanding work. No polling, automatic login, credential persistence or business reads. Development-only diagnostics contain method, error category and status. Never print server messages, request data or URLs.

Use createClient() from src/api/client.ts with a method, relative path without /api, a runtime data decoder and optional query, body, signal and timeoutMs. The decoder receives unknown and should throw for malformed data. Return types follow decoder output. GET, POST, PUT, PATCH and DELETE exist at transport level. No current endpoint uses PATCH. Credentials are omitted. Keep future authenticated transport separate until reviewed. For example the current public probe uses the following shape.

```ts
const result = await createClient()('GET', 'health', () => undefined, { signal })
```

The client validates success and message before decoding. Liveness additionally checks the exact server message. HTTP failures use safe categories, status and sanitized validation field names. Treat response data and server text as untrusted. Timeout defaults to 6000 ms per attempt (1–120000). One GET retry after 300 ms is permitted for network failure, timeout or transient 503. Configuration, schema and rate errors stop. No write retries. A lost response, cancellation after dispatch or ambiguous write requires reconciliation. No authentication headers, browser cookies or device tokens are needed.

“Backend connected” means the last probe matched. A generic fetch failure or timeout means reachability is unknown. “Network unavailable” requires explicit offline evidence, which some native runtimes lack. No database status is inferred. Database diagnostics require web authentication and may return 401/503. There is no public readiness or anonymous schema route.

## Windows local verification

Use the approved checkout and [setup](mobile-setup-guide.md). Keep your backend/.env and key private. Run each long-running command in its own PowerShell terminal.

1. Start the existing loopback backend from the repo root.

```powershell
Set-Location C:\Users\admin\wildTasks
npm start --prefix backend
```

2. In another terminal check the API and find your Wi-Fi adapter's IPv4 address.

```powershell
Set-Location C:\Users\admin\wildTasks
Invoke-RestMethod http://127.0.0.1:5000/api/health
curl.exe -i http://127.0.0.1:5000/api/health/database
ipconfig
Get-NetConnectionProfile
Get-NetIPAddress -AddressFamily IPv4 | Select-Object InterfaceAlias,IPAddress
```

Anonymous database health should deny with 401 or with 503 AUTH_UNAVAILABLE when unconfigured. To check actual schema health use the existing authorized web session's connection panel on the disposable test setup. A fresh web sign-in can update account metadata. For read-only verification with approved disposable credentials use `npm run db:check --prefix backend`. Never send a cookie to the phone.

3. For a physical phone only, use trusted private Wi-Fi. The optional development listener binds a specific RFC1918 address on the backend port. The backend stays on loopback. This listener accepts private IPv4 peers and exactly GET /api/health, constructs a fixed reply after probing loopback and exposes no other routes. Skip it for an emulator.

```powershell
$lan = Read-Host 'Enter the private Wi-Fi IPv4 address of this PC'
node .\backend\scripts\mobileHealth.js $lan
```

4. In a third terminal configure mobile. Preserve other local values.

```powershell
Set-Location C:\Users\admin\wildTasks\mobile
if (!(Test-Path .env)) { Copy-Item .env.example .env }
code .env
```

Use EXPO_PUBLIC_APP_ENV=development and one EXPO_PUBLIC_API_URL below. Replace placeholders, including the port if the backend uses a different port. EXPO_PUBLIC values are visible in the bundle.

| Target | API base |
|---|---|
| Physical Android or iPhone | http://YOUR_COMPUTER_LAN_IP:5000/api |
| Android Studio emulator | http://10.0.2.2:5000/api |
| Mac iOS simulator | http://127.0.0.1:5000/api |
| Future staging, mode staging | https://YOUR_STAGING_BACKEND/api |
| Future production, mode production | https://YOUR_PRODUCTION_BACKEND/api |

Only the development template or absent development address yields Not configured. Invalid settings disable requests. Exactly one /api is required with an optional final slash. Use real HTTPS hostnames for any approved remote environment. There are no deployed example servers.

5. Save, close previous Metro sessions and run `npx expo start --clear --port 8085`. On Android use Expo Go’s scanner. On iPhone use Camera, open Expo Go and allow local network access. Scan the new QR. Verify the welcome page and both preview forms. Check the footer, stop the backend, tap Refresh, restart it and tap Retry. Expect recovery with no navigation or form submission. Stop the listener, Metro and backend with Ctrl+C.

## Troubleshooting

- Test http://YOUR_COMPUTER_LAN_IP:5000/api/health from the phone browser. A 503 here means check the loopback server first. A browser success with a failed app probe can indicate OS cleartext restrictions or a stale bundle. Prefer approved trusted HTTPS. Never disable platform security, use a public tunnel or expose port forwarding.
- Check the active Wi-Fi, private network profile, guest isolation, VPN, correct IPv4 and Metro port. Phone localhost means the phone. In PowerShell use `Get-NetTCPConnection -LocalPort 5000 -State Listen` to check addresses and owning process. Stop only your own old server in its terminal. Keep HOST on loopback.
- If permitted by your administrator, use Windows Defender Firewall advanced inbound rules to allow the Node process only on the Private profile, bound to this Wi-Fi address and TCP port 5000 from the test phone IP. Scope Metro separately to its actual port. Remove temporary rules afterward. Never disable the firewall or allow Public access.
- Import [the read-only Postman collection](../postman/wildTasks-mobile-phase-03.postman_collection.json) with no environment overrides, credentials or cookies. Point baseUrl at loopback, not the phone listener. A 503 guard result proves refusal only. Run [automated checks](mobile-testing-guide.md) independently.
