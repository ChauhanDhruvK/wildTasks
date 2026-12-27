# Mobile project management · Phase 06

## Navigation and presentation

The protected dashboard links to /projects. The Home action returns to the dashboard. The same Expo Router stack retains Profile and Logout. An adaptive FlatList provides safe-area cards, pull-to-refresh, filter controls, result totals and previous/next actions. React Native modals host details, creation, editing and deletion. They use the existing branded keyboard-aware Screen, theme and buttons. Date-only ISO strings avoid timezone conversion. Text indicates status even without color. Android hardware back dismisses a modal via onRequestClose, prompts before discarding edits and refuses dismissal during submission.

## Shared implementation

Under mobile/src/features/management, Management handles route access and presentation, Controls renders inputs, radio groups and summaries, RecordDialog owns fresh reads and submission locks and RecordForm supplies the two form variants. model provides allowlisted response projections, typed query parameters and validation. service binds both resources to createClient and the existing session manager. useDirectory handles debouncing, cancellation, pagination correction, cache policy and refresh state. No new dependency, duplicate auth client or global store.

AuthProvider creates a service bound to the login generation. Signing out or switching accounts cancels late results. The existing centralized client omits cookies, sends a bearer only over HTTPS, bounds read retries and sanitizes errors. A 401 uses the existing shared refresh. Only reads may retry with renewed credentials. A second unauthorized read signs out. A forbidden response rechecks identity. Never replay uncertain writes. Refresh the list and check the record before a manual retry.

## Existing REST operations

All paths are relative to /api. Responses use the existing success, message and data envelope. Server-generated UUIDs are immutable.

| Request | Behavior |
|---|---|
| GET /projects | search by name, status, page, limit, sortBy projectName/status/startDate/endDate, sortOrder asc/desc |
| GET /projects/{id} | Fresh authorized details for view, edit and confirmation |
| POST /projects | projectName, status, startDate and endDate. Expect created record. |
| PUT /projects/{id} | Nonempty changed writable fields only. Preserve input on PROJECT_DATE_CONFLICT. |
| DELETE /projects/{id} | Online-only named confirmation. Require matching id and deleted true. PROJECT_HAS_TASKS prevents removal. |

Use a trimmed 1–150 character name, Yet to start by default, In progress, Hold or Completed. Both dates must be real YYYY-MM-DD calendar days. Same-day projects are valid. Use the date field or its previous day, today and next day controls. Existing task dates must stay inside the merged range. No task count or progress is inferred.

The list defaults to page 1, ten rows, name ascending. Choose 10, 25 or 50. Search waits 300 ms. Criteria changes reset page one. The server returns items and pagination with page, limit, totalItems and totalPages. Superseded reads are aborted. A page beyond the last available page is refetched at the nearest valid page. Successful mutations invalidate the old page before refreshing. A synchronous lock prevents duplicate submissions. User-visible errors are selected from known codes and field names.

## Storage and offline policy

Online server reads remain authoritative. Only an admin on a development build targeting isolated staging can explicitly opt into synthetic caching with EXPO_PUBLIC_DIRECTORY_CACHE=synthetic. This is a build setting, never authorization. Only use a dedicated synthetic staging source. Phase 05 must first return a ready SQLCipher account store. The new transactional cacheDirectory method checks owner and admin, reuses the existing upserts and never replaces unrelated tables. It preserves UUIDs and the draft queue. Confirmed records update the projection. Deleted or uncertain records are evicted when possible. A failed cache write does not convert server success into failure.

Regular users remain online-only because the Phase 05 project cache requires a matching assigned task and there is no mobile task snapshot yet. Production caching remains off pending native security acceptance. No plaintext fallback or disk browsing. A failed same-query admin project refresh may show prior in-memory results labeled with the last successful time and disabled actions. Permission failures clear displayed results. No stale member list or user directory is served. The device is labeled offline only when the runtime reports it. Otherwise failed checks show a connection error and retry. Session changes lock the old store and the next open invalidates stale projections. No changes to migration history, drafts, replay or sync.
