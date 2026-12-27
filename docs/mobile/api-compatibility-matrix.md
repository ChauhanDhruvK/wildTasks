# Web and mobile operation matrix

All paths below are relative to `/api`. The original 27 operations and 11 native operations correspond to [OpenAPI](openapi.yaml) and the [rules and payloads](api-contracts.md). Express HEAD behavior, CORS preflights and the separate development health listener add no business operations. No standalone profile, settings, upload, notification or sync route exists.

The web column gives the allowed caller. Member includes only active regular accounts within their current scope. Admin sees all. Session means either active role. Liveness works by default. “Gated” business operations accept verified HTTPS bearer sessions when configured. Browser writes require trusted Origin and X-WildTasks. Database health and browser identity routes remain cookie-only. All writes remain online. Standard 400/413 parsing, 401 session, 403 policy/storage, 500 integrity/unknown outcome and 503 configuration/storage failures apply where relevant. Codes in the table highlight additional outcomes.

| Method and path | Web permission and purpose | Input → success data | Special errors | Mobile and offline policy |
|---|---|---|---|---|
| GET /health | Public liveness | none → 200 message only | transport failure | Live probe, never cache |
| GET /health/database | Session, validate schema | none → 200 Database | 503 degraded or unavailable | Gated, online only |
| POST /auth/challenge | Anonymous browser, start challenge | no fields → 200 nonce and cookie | 403 signed in, 429 | Browser only, online |
| POST /auth/google | Challenge browser, sign in | credential → 200 Profile and rotated cookie | 401, 403, 429 | Browser only, no replay |
| GET /auth/me | Session, own profile | none → 200 Profile | 401 | Gated, refresh before trusting role |
| POST /auth/logout | Browser, end current session | no fields → 200 message | 403 | Browser only, revoke online |
| GET /dashboard/summary | Admin global, member personal | dashboard filters → 200 Dashboard | 403 other user | Gated, future dated snapshot |
| GET /projects | Admin or member assigned via tasks | project query → 200 ProjectPage | 400 | Gated, scoped snapshot |
| GET /projects/{id} | Same scope, read project | UUID → 200 Project | 404 | Gated, scoped snapshot |
| POST /projects | Admin, create | ProjectCreate → 201 Project | 400 | Gated, online |
| PUT /projects/{id} | Admin, edit | UUID + ProjectUpdate → 200 Project | 404, 409 date conflict | Gated, online |
| DELETE /projects/{id} | Admin, remove | UUID → 200 Deletion | 404, 409 tasks | Gated, online |
| GET /tasks | Admin or assigned member | task query → 200 TaskPage | 403 other user | Gated, scoped snapshot |
| GET /tasks/{id} | Same scope, read task | UUID → 200 Task | 404 | Gated, scoped snapshot |
| POST /tasks | Admin, create | TaskCreate → 201 Task | 400 dates/progress, 404 references | Gated, online |
| PUT /tasks/{id} | Admin or assigned member progress only | UUID + TaskUpdate → 200 Task | 400, 403, 404 | Gated, future conditional progress only |
| DELETE /tasks/{id} | Admin, remove | UUID → 200 Deletion | 404 | Gated, online |
| GET /users | Admin directory | user query → 200 UserPage | 400 | Gated, personal data online |
| GET /users/{id} | Admin lookup | UUID → 200 User | 404 | Gated, online |
| POST /users | Admin provisions account | UserCreate → 201 User | 409 duplicate | Gated, online |
| PUT /users/{id} | Admin manages account | UUID + UserUpdate → 200 User | 404, 409 identity/admin/duplicate | Gated, online |
| DELETE /users/{id} | Admin removes account | UUID → 200 Deletion | 404, 409 assignments/logs/admin | Gated, online |
| GET /logs | Admin or owner | log query → 200 LogPage | 400 | Gated, future encrypted scope |
| GET /logs/{id} | Admin or owner, read | UUID → 200 Log | 404 | Gated, future encrypted scope |
| POST /logs | Session, record own observation | LogCreate → 201 Log | 400 | Gated, future draft plus receipt |
| PUT /logs/{id} | Admin or owner, edit | UUID + LogUpdate → 200 Log | 404 | Gated, future version check |
| DELETE /logs/{id} | Admin, remove | UUID → 200 Deletion | 404 | Gated, online |

Snapshot and draft policies are proposals only. Nothing is cached or synchronized in Phase 03.


## Native identity operations

See the [native contract table](api-contracts.md#native-identity) for all 11 paths, inputs and results. None operate offline. The system browser handles the callback only. Mobile uses its own me and logout operations. The browser website never needs a mobile token. The private listener exposes none of these operations.
