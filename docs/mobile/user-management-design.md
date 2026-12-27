# Mobile user management · Phase 06

The protected dashboard exposes /users only for verified administrators. Route and service guards also reject regular users. The current administrator can view their own row. Self changes and deletion are blocked even when another administrator exists. The backend currently protects the last linked administrator and has no unconditional general self-operation ban. See [permissions](role-permission-matrix.md).

## Directory contracts

| Existing endpoint | Mobile handling |
|---|---|
| GET /api/users | Search email or partial mobile, type user/admin, sortBy email/mobile/type, sortOrder asc/desc, page and limit. Default email ascending. |
| GET /api/users/{id} | Read the latest record, check the requested UUID and allowlist the response. |
| POST /api/users | Create an existing-schema directory entry. Default user and inactive. No password, authentication identity or email invitation created here. |
| PUT /api/users/{id} | Changed email, mobile, type and isActive only. Never update userId. |
| DELETE /api/users/{id} | Require confirmation with the email and check the server deletion receipt. No cascade. |

Cards show email, mobile, role and activation. Details add UUID and available last login. The directory has no name field, assignment list or status filter. Extra properties including Google subject, secrets and authentication storage are discarded. The existing registration and recovery interfaces are unchanged.

Email changes are trimmed, lowercased, limited to 254 characters and checked against the web pattern. Trim mobile numbers without numeric conversion. Accept 10 Indian digits starting with 6–9 or a plus followed by 8–15 digits. Preserve zeros. Skip unchanged edits. Inline errors cover malformed input, duplicate email and locked identity. The backend checks relationships and retains the last active linked administrator. Role, email, activation changes and deletion trigger existing session revocation. No administrative queue exists.

The shared list and dialog behavior follows [project management](project-management-design.md). Directory snapshots are never served offline. Only userId and type may enter the optional isolated encrypted projection. No email, phone number, search, login timestamp, tokens or credentials enter SQLite. Authenticated online operation remains available on a cache failure. Test all administration against isolated repositories until a writable mobile environment has separate approval.
