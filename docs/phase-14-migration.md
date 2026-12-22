# Phase 14 test spreadsheet migration

Only a trusted operator may perform this one-time change. Never point the tool at production. No migration runs during application startup.

1. Stop both servers, scripts and other editors. In Google Sheets verify the exact title `wildTasks_TEST` and independently compare the ID between `/d/` and `/edit` with your local `backend/.env` SPREADSHEET_ID. Stop on any mismatch. Confirm the existing service account is an Editor of this disposable file and local GOOGLE_SHEETS_ACCESS_MODE is `readwrite`. The tracked default stays readonly.
2. File → Make a copy. Choose a dated private backup name, avoid sharing and open the backup to verify every tab. Record counts, IDs, original headers including whitespace, reference rows, formulas and permissions privately. Identify pre-migration version history. Do not continue without a usable backup.
3. From PowerShell run the inspection. Enter the test ID from the address bar locally. The tool compares it with configuration and checks the title.

```powershell
Set-Location C:\Users\admin\wildTasks
npm run auth:setup --prefix backend -- inspect
```

4. If already current, skip migrate. If inspection fails, check for missing tabs, header differences, partial migration, extra cells or formulas in the proposed area. Do not erase occupied cells. Resolve discrepancies with the owner. If ready, verify users E:G and log N:P are clear and the grid has sufficient columns. Only then run the following and enter the ID and exact confirmation `BACKED UP wildTasks_TEST` when asked.

```powershell
npm run auth:setup --prefix backend -- migrate
npm run auth:setup --prefix backend -- inspect
npm run db:check --prefix backend
npm run db:repositories --prefix backend
```

5. Confirm all four schemas and counts. Compare with the backup. Migration performs a single batch without automatic retries, writing only these six header cells.

| Tab | Existing | Appended columns in order |
|---|---|---|
| users | A:D unchanged | E googleSub (text), F isActive (boolean), G lastLoginAt (UTC ISO text) |
| log | A:M unchanged including trailing space on round | N createdBy (user UUID), O createdAt and P updatedAt (UTC ISO text) |

Projects and tasks stay unchanged. Blank-ID reference rows remain intact. No row backfill occurs. Blank activation means inactive even for old admins. Preserve subjects as exact text, never numeric values. Leave all sessions outside Sheets. Go back to [setup](authentication-setup.md) for sign-in configuration and bootstrap.

## Historical log ownership

Unowned logs remain administrator-only. Never infer ownership from location or description. If a documented assignment is essential, stop all writers, make a fresh backup, independently verify the original author and obtain approval for the specific log UUID and registered user UUID. Check each ID occurs once and N is blank. In the test file enter only that user's exact UUID as plain text in N on the verified log row. Preserve all existing timestamps and leave unknown creation time blank. Record approval privately, compare with backup and test visibility using separate accounts. Leave uncertain rows alone.

## Failure and rollback

After a timeout stop writers, inspect both sets of headers and compare with the backup before considering another action. Never blindly replay a write. A mixed layout requires manual review. If rollback is necessary, stop services to drop sessions, save a private copy of the current state and reconcile any new writes with the owner. Restore the verified pre-change version via File → Version history on the disposable file only, or use a separate restored copy with verified access. Check headers, references and counts again. Use the matching pre-migration application in an isolated folder (`git worktree add --detach ..\wildTasks-before-auth c6b5995`) only on trusted loopback with matching private test settings. That version has no authentication. Never mix the new backend with the old schema or roll back by deleting populated columns.
