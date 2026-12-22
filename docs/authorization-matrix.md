# Authorization matrix

The server verifies session identity and re-reads the registered account for each protected request. Client visibility is a convenience. The server selects a request-scoped data view before validation of business filters, paging, detail lookup and aggregation.

| Operation | Active admin | Active user |
|---|---|---|
| Profile, sign out, database health | Own session | Own session |
| Dashboard | All records | Assigned tasks, associated projects, own workload and logs |
| Projects | Full management with date and deletion protections | Read associated projects |
| Users and settings | Manage accounts, access settings page | No directory or settings |
| Tasks | Full management and assignment | Read assigned tasks, edit progress only |
| Logs | Read and manage all, including legacy rows | Create, read and edit own only |
| Delete logs | Yes | Never |

Only application health and the sign-in/session establishment and cleanup operations can work without a signed-in account. Missing or invalid sessions give 401. Forbidden operations and attempts to select another user's workload give 403. Out-of-scope details can return 404. Account/relationship conflicts return 409. Sign in again after a role change.

- A regular user may send only `taskStatus` and `taskCompletedPercentage` on PUT. Existing transition rules apply. Shared task progress changes for every assignee. The regular response projects the assignee list to self. Removing an assignment also removes project visibility when no other assignment connects that project.
- The server stamps `createdBy` and UTC creation/update times. Ownership stays fixed through admin edits. Historical rows without owners are admin-only. User deletion is protected by assignments and log history. Prefer deactivation to preserve attribution.
- Admin registration defaults to an inactive ordinary account unless explicitly configured. Role and activation changes are serialized with binding checks. Before disabling, deleting or demoting an active admin, another active linked administrator must exist. Confirm that second account can sign in. Linked email changes are blocked. Do not manually transfer identities.
- The session ID rotates on login. A signed, host-only HttpOnly, SameSite Strict cookie with /api path carries the opaque ID. Secure applies over HTTPS. Local HTTP is for trusted loopback only. The server has a bounded 5,000-entry process-local store with minute cleanup, sliding idle timeout and a fixed lifetime. Restarting loses sessions. Logout destroys the server session and clears its cookie. Other tabs refresh via BroadcastChannel where supported.
- All writes including login and logout require the exact trusted Origin and `X-WildTasks: 1`. The browser must pass credentialed CORS preflight across origins. A five-minute single-use session nonce binds the Google credential to its challenge. Challenge and login each allow 15 requests per IP per minute. API responses use no-store.
- One process coordinates changes. Direct spreadsheet edits, other processes and already in-flight operations do not share transactional guarantees. Access changes are enforced on subsequent requests. Previously displayed data cannot be recalled. Keep the spreadsheet private and use only trusted devices.
