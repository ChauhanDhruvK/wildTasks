# Phase 13 dashboard checks on Windows

## 1. Start from the approved version

After approval and push, open the project in VS Code. Select **Terminal → New Terminal** and choose PowerShell.

```powershell
cd C:\Users\admin\wildTasks
git status -sb
git pull --ff-only origin main
```

Check that you are on main with no changes before pulling. If you have edits, save them safely first. No dependency manifests changed. Only for a new checkout or missing dependencies, run `npm ci --prefix backend` and `npm ci --prefix frontend`.

In your local backend environment, privately compare SPREADSHEET_ID to the identifier between /d/ and /edit in the **wildTasks_TEST** browser URL. Stop if they differ. Never use the original spreadsheet. Keep your existing local readwrite setting and Editor permission for optional fixture entry. The dashboard itself only reads. Leave tracked defaults, credentials and headers alone. Use the loopback API at `http://127.0.0.1:5000/api`. Do not expose the unauthenticated app publicly.

```powershell
npm run db:check --prefix backend
npm run db:repositories --prefix backend
npm run dev --prefix backend
```

Check all four tabs and record the initial counts. A successful read check alone cannot prove write permission. If port 5000 is busy, stop only your known earlier backend with Ctrl+C in its own terminal. Leave the backend running. In another PowerShell terminal run

```powershell
cd C:\Users\admin\wildTasks
npm run dev --prefix frontend
```

Visit [Dashboard](http://localhost:5173/dashboard) and [the summary JSON](http://127.0.0.1:5000/api/dashboard/summary). Check global totals against rows with nonblank primary IDs in projects, users, tasks and log. Record the initial counts and UTC date. Refresh at the top reloads analytics. The connection control checks health separately. If you want a read-only check, use existing records and skip creating and removing fixtures.

## 2. Prepare a disposable example

In a third PowerShell terminal run

```powershell
$marker = 'd13-' + [guid]::NewGuid().ToString('N').Substring(0,10)
$marker
$today = [DateTime]::UtcNow.Date
-5,-1,0,7,8,10 | ForEach-Object { "$_ days = " + $today.AddDays($_).ToString('yyyy-MM-dd') }
```

Replace M below with the printed marker. Use the printed dates for offsets from today. Check the dashboard snapshot date matches day 0. Finish the comparison before UTC midnight. Use **View** to write down each generated ID immediately. If a save times out, search and verify before trying again.

1. In **Projects → New Project** create M Reserve (In progress) and M Archive (Completed), each from day −5 through day +10. Leave Archive without tasks.
2. In **Users → New User** create A as `M.a@example.com`, `+12025550121`, Admin and B as `M.b@example.com`, `+12025550122`, User. The type is metadata only.
3. In **Tasks → New Task** select M Reserve for each row. Use day −5 as start date, M Survey as task type and M Check as description. Select assignees by their unique test emails. Confirm the final status and percentage before saving.

| Name | End day | Status | Progress | Frequency | Users |
|---|---:|---|---:|---|---|
| M Patrol | −1 | Hold | 25 | Weekly | A and B |
| M Count | 0 | Yet to start | 0 | Daily | A |
| M Survey | +7 | In progress | 50 | Weekly | B |
| M Check | +8 | Yet to start | 0 | Monthly | None |
| M Review | −1 | Completed | 100 | Yearly | A |

4. In **Field Logs**, use the new log form twice. Use M Division, M Range, M Round, M Beat and M Observation for the administrative fields and log type. For the first description enter M One, subtype M Birds, manual latitude 0, longitude 0 and `https://example.com/fixture.jpg`. For M Two leave coordinates, photo and subtype blank. Skip device location. Verify the same values and IDs in the test sheet without editing cells.

## 3. Verify the figures

Clear filters and refresh the dashboard. With no previous records, expect **2 projects, 2 users, 5 tasks and 2 field logs**. Otherwise add these increments to the initial totals. Use raw counts and progress sums across all included records when calculating rates. Never add percentages to the previous percentages.

- The example projects add one active and one completed (50% completed if alone). Reserve has five tasks and Archive shows No tasks. Stored status stays independent of progress.
- Choose M Reserve in the project filter to isolate these five tasks. Expect one completed, four pending, four assigned and one unassigned. Completion rate is 1 / 5 × 100 = 20%. Average completion is (25 + 0 + 50 + 0 + 100) / 5 = 35%.
- Expect one overdue (Patrol), one today (Count), one upcoming (Survey) and one later (Check). Review is excluded despite yesterday's deadline. Today is separate from days 1–7.
- A has three assignments, two pending, one completed and one overdue. B has two, both pending and one overdue. Patrol counts once in the task total and once for each person.
- Add Hold and A to the project filter. Patrol alone matches, with 25% progress. B still shares it. Change to Completed and B for no matching tasks. Global cards, stored project status, user population and field logs stay unchanged. Choose **Clear filters**.
- The two logs add one with coordinates, one without, one with photo and one without. Find the unique division, range and type with two each. One subtype is blank. Check that no remote photo opens.
- Open each total card, check a record and return. In browser developer tools press Ctrl+Shift+M and try widths 320, 375, 768, 1024 and 1440. Check drawer, keyboard focus, legends, wrapped names and scrolling inside tables. Stop the backend with Ctrl+C and refresh analytics. Verify the warning and stale figures, then restart it and retry.

For an optional Postman check, import [the GET-only collection](postman/wildTasks-phase-13.postman_collection.json). Set projectId to Reserve's full UUID and userId to B's UUID before sending relationship filters. The combined In progress query should match Survey. Expect HTTP 200 except for the invalid status example (400). The collection never creates or removes records.

## 4. Clean up and run regressions

Check each marker and full ID against your notes using View. Delete only your five tasks first, then your two projects, two users and two logs through the management pages. Stop on an unexpected relationship or uncertain ID. Never remove other rows to make totals match. Refresh and compare with the baseline, accounting for any independent changes. Verify headers, blank-ID reference rows and unrelated records remain intact.

```powershell
cd C:\Users\admin\wildTasks
npm test --prefix backend
npm test --prefix frontend
npm run build --prefix frontend
```

Stop both development servers with Ctrl+C in their own terminals. You can leave wildTasks_TEST in local readwrite mode.
