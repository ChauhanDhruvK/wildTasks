# Phase 06 · Web, server and mobile permissions

Both clients rely on the same Express routers. The web uses a browser session, while mobile uses the existing HTTPS bearer service. The mobile service is available only under the isolated read-only staging configuration. Write rows describe implemented request paths exercised with disposable test repositories. No operational write environment was enabled.

| Capability | Website and existing backend rule | Mobile visibility and actions | Server enforcement | Automated evidence |
|---|---|---|---|---|
| Project list and detail | Admin sees all. Members see projects linked by at least one assigned task. | Both see Projects and can view returned rows. | personal() scopes before query and detail. | nativeAuth, auth, management |
| Create project | Admin only | New project for admin | allow(projects), POST validation | nativeAuth, management |
| Edit project | Admin only | Edit project for admin | PUT, merged dates and task containment | nativeAuth, project service tests, management |
| Delete project | Admin only | Named confirmation for admin | DELETE rejects related tasks | nativeAuth, management |
| Directory list and detail | Admin only | Users action, route and service require admin | allow(users) blocks all member methods | nativeAuth, session, navigation, management |
| Create and approve accounts | Admin creates user rows and can set active state. | New user defaults to inactive User. Admin reviews activation. | POST schema and managedUsers | nativeAuth, management |
| Invite | Existing mobile registration request for eligible active unlinked ordinary accounts. No admin invitation API. | Existing Registration remains separate. No new invite action. | mobileAuth eligibility and rate limiting | nativeAuth |
| Edit member | Admin only, linked email locked | Edit user for another account | IDENTITY_LOCKED, DUPLICATE_EMAIL, account serialization | auth, nativeAuth, management |
| Change role or deactivate | Admin only, retain a linked active admin | Role and Account selectors on another user | managedUsers rechecks actor, protects last admin and revokes sessions | auth, nativeAuth, session, management |
| Delete user | Admin only, last linked admin, tasks and log ownership protected | Confirm another user's email | LAST_ADMIN, USER_HAS_LOGS, USER_ASSIGNED_TO_TASKS, revoke | auth, nativeAuth, management |
| Change or delete self | No unconditional self guard on the server when another linked administrator remains. | Self is read-only. Service also refuses self PUT and DELETE. | Existing general guards only. A universal ban would require separate backend approval. | management |
| Project assignments | No direct project assignment route. Assignment belongs to tasks. | No assignment controls | No new route | Contract audit |
| Account status filtering | List validator supports type only. | Account state displayed, role filter available | Strict query validator | management, user API tests |

Test names abbreviate backend/tests/nativeAuth.test.js, backend/tests/auth.test.js and mobile/tests/{management,session,navigation}.test.tsx. Cache projection and account isolation are covered separately in database.test.ts, directoryCache.test.tsx and storageLifecycle.test.tsx.

## Trust boundaries

The protected layout requires an authenticated profile. Both resource routes recheck session presence. Users also checks the server-derived role before constructing a directory service. No role comes from a route parameter. The client cannot authorize a request independently. Native middleware requires HTTPS, an active service, a valid current bearer and no web cookie or Origin. Each request checks the current account, family and revocation epoch. A changed role, disabled identity or expired session invalidates access. Mobile hides business screens on background and waits for a refreshed profile on resume.

Existing operations are documented in [OpenAPI](openapi.yaml). Phase 06.1 changes authentication persistence only. The HTTP contract, business headers, CORS settings and production restrictions remain unchanged.
