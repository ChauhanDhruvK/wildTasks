# wildTasks Phase 8 on Windows

This walkthrough checks navigation and connectivity without creating or editing records. You can keep your existing disposable `wildTasks_TEST` configuration in readwrite mode. The repository default stays readonly. Keep the unauthenticated development servers on your computer.

## 1. Get the approved version

After the Phase 8 changes have been approved **and pushed**, open the `wildTasks` folder in VS Code. Choose **Terminal → New Terminal** and use PowerShell. Confirm the working folder, branch and local changes.

```powershell
Set-Location C:\Users\admin\wildTasks
git status -sb
node --version
npm --version
```

If you have local changes, preserve them before switching branches or pulling. On a clean working tree, get the approved main branch.

```powershell
git switch main
git pull --ff-only origin main
```

The tested toolchain is Node.js 24 with npm 11. From the project root, install the locked packages. The frontend now has development dependencies for testing. The second command is useful for a fresh clone or missing backend modules.

```powershell
npm ci --include=dev --prefix frontend
npm ci --include=dev --prefix backend
```

Wait for each command to finish successfully. A missing `vite`, `vitest` or `dotenv` typically means the relevant installation has not completed. Use the matching command above.

## 2. Check the frontend URL

Create an example-based frontend file only if one is missing.

```powershell
if (-not (Test-Path frontend\.env)) {
  Copy-Item frontend\.env.example frontend\.env
}
```

Open `frontend/.env` in VS Code. The preferred public API setting is

```dotenv
VITE_API_URL=http://127.0.0.1:5000/api
```

An existing `VITE_API_BASE_URL=http://localhost:5000/api` remains supported. The new setting takes precedence. If localhost does not reach the IPv4 backend, use the preferred address above. Restart Vite after edits. Never put a service account key, spreadsheet configuration or other private data in `VITE_*` variables. They are visible to the browser.

Leave the existing `backend/.env` and credentials alone. Check the local configuration privately if you need to confirm it still points at `wildTasks_TEST`. Neither new credentials nor a change to the original spreadsheet is required.

## 3. Start two terminals

In **Terminal 1** at the project root, start Express.

```powershell
Set-Location C:\Users\admin\wildTasks
npm run dev --prefix backend
```

Leave this terminal open. Expect `http://127.0.0.1:5000`. The backend root path can return a 404. Use [application health](http://127.0.0.1:5000/api/health) to check the server.

If you see `EADDRINUSE` on 5000, another process is already listening. In a separate PowerShell terminal, identify the listener.

```powershell
Get-NetTCPConnection -LocalPort 5000 -State Listen |
  ForEach-Object { Get-Process -Id $_.OwningProcess } |
  Select-Object Id, ProcessName, Path
```

If the health response says `wildTasks backend is running`, you may already have a server. Confirm the correct checkout and configuration before reusing it. To restart your own server, use **Ctrl+C** in its original terminal. Stop the failed nodemon watcher with **Ctrl+C** too before retrying. Leave unknown processes alone.

In **Terminal 2**, start Vite.

```powershell
Set-Location C:\Users\admin\wildTasks
npm run dev --prefix frontend
```

If already inside `frontend` or `backend`, run `npm run dev` there without a prefix. Open [http://localhost:5173](http://localhost:5173). This exact origin is allowed by the default backend CORS configuration. If Vite reports port 5173 is busy, close the earlier Vite process in its terminal and retry.

## 4. Check routes and layout

Use the sidebar and quick access links. Enter each URL directly and refresh the page. Check the active link, browser title, breadcrumb and Back and Forward behavior.

| URL | Expected screen |
| --- | --- |
| `http://localhost:5173/` | Redirect to `/dashboard` |
| `http://localhost:5173/dashboard` | Welcome, four shortcuts and System status |
| `http://localhost:5173/projects` | Project Management, Phase 9 |
| `http://localhost:5173/users` | User Management, Phase 10 |
| `http://localhost:5173/tasks` | Task Management, Phase 11 |
| `http://localhost:5173/logs` | Field Log Management, Phase 12 |
| `http://localhost:5173/settings` | Read-only application information |
| `http://localhost:5173/unknown` | Page not found and Return to dashboard |

1. At widths of 1440px and 1024px, collapse and expand the sidebar with the top-left panel button. Hover over a collapsed icon or use Tab to see its label.
2. In Edge or Chrome, press **F12** then **Ctrl+Shift+M** for device mode. Try 768px and 375px. Check that the desktop sidebar disappears and the menu button opens the drawer. Verify there is no sideways page scrolling.
3. Press **Escape** to close the drawer and verify focus returns to the menu button. Reopen it and try the backdrop, close button and a navigation link. Each should close it. A new page should focus the content.
4. Reload the dashboard. Use **Tab** to reach **Skip to main content**, then press **Enter**. Use Tab and Shift+Tab through links and buttons. Open the header connection button and check that focus stays in the dialog and returns after Escape.

## 5. Check healthy, degraded and offline states

From a third PowerShell terminal, check the two read-only endpoints.

```powershell
Invoke-RestMethod http://127.0.0.1:5000/api/health
Invoke-RestMethod http://127.0.0.1:5000/api/health/database
```

- The first endpoint should return HTTP 200 with `success` true. With a working test spreadsheet the second returns HTTP 200 and both `data.connected` and `data.schemaValid` true. Use the dashboard **Refresh** button. Both rows should read **Connected**.
- A database HTTP 503 appears as a PowerShell error. The UI should show the backend connected and database unavailable. Check backend access and headers locally. You do not need to break a working configuration to reproduce this. Database health checks metadata and headers only. They cannot establish write permission.
- Click the header status on any page for details and another **Refresh** action. The UI displays the last result until you refresh or reload. Navigation does not poll Google Sheets.
- Stop only the backend with **Ctrl+C** in Terminal 1. Leave Vite running. Refresh the dashboard status. Expect **Backend offline** and **Not checked** for the database. Navigate between pages. Restart the backend using the same command and refresh the status to recover.

## 6. Run the test suites and build

From the root in a free PowerShell terminal, run each command separately. Tests mock HTTP or use isolated data and need no running servers.

```powershell
Set-Location C:\Users\admin\wildTasks
npm test --prefix frontend
npm test --prefix backend
npm run build --prefix frontend
```

Phase 8 results should be 49 frontend passes, 491 backend passes and a successful build in `frontend/dist/`. There is no frontend lint script. Stop your running development servers with **Ctrl+C** when finished. No Postman mutation, new spreadsheet row or change of access mode is needed.
