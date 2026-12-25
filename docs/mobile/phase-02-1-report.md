# wildTasks Mobile Phase 02.1 — Welcome, Login and Registration UI

## Status and scope

Implementation and automated verification complete. Physical acceptance of these changes is pending. The owner reported a successful physical Android launch of the earlier Phase 02 foundation. This is separate from testing the new forms.

## Experience and routes

- Welcome retains the pine, wordmark, original forest artwork, two-tone title, date, application aim, DM Sans and system appearance. Get started offers only Login and Registration. Both actions use one centered flex row, equal minimum height and an icon. The primary action is filled and the secondary outlined.
- Login shows Welcome back, email, password reveal, Remember me, Forgot password, Login, Continue with Google and a Registration link. Remember me is an in-memory toggle with no persistence. Recovery and Google actions explain their unavailability.
- Create account adds full name, password confirmation with separate visibility, a placeholder terms/privacy acknowledgement and a Login link. There is no role control. The acknowledgement has no legal effect.
- Shared form validation checks required values, email format and length, password equality and the registration checkbox. Invalid submissions show inline messages and focus the first invalid text field. The safe-area scroll view adjusts iOS keyboard insets and uses Android's default resize behavior. Inputs provide Next and Done. Touch controls use at least 48 logical units of height. Verify actual keyboards and screen readers locally.
- Expo Router uses the existing root stack. Welcome pushes /login or /register. Switching forms replaces the active screen. The back arrow returns to / even on direct entry. The (auth) group needs no separate stack. The (app) layout unconditionally redirects to / before rendering children. Dashboard and Profile source files remain intact. The generated sitemap is disabled. Unknown paths retain the not-found screen.

## Files and architecture

```text
mobile/
  app.json                                  changed router config
  README.md                                 changed
  app/
    index.tsx                               changed
    (auth)/login.tsx                        changed
    (auth)/register.tsx                     new
    (app)/_layout.tsx                       new
    (app)/dashboard.tsx, profile.tsx        preserved
    _layout.tsx, +not-found.tsx             preserved
  src/
    components/ActionButton.tsx             new
    components/Icon.tsx, Screen.tsx         changed
    features/auth/
      AuthForm.tsx, FormInput.tsx           new
      validation.ts                         new
    theme/index.ts                          changed
  tests/
    auth.test.tsx                           new
    navigation.test.tsx                     changed
docs/mobile/
  phase-02-1-report.md                      new
  mobile-setup-guide.md                     changed
  mobile-testing-guide.md                   changed
```

One button component handles filled, outlined and Google preview actions. FormInput handles text, secure entry and inline feedback. AuthForm shares layout and logic while keeping field data local to the active route. No new packages or changes to the web application, backend, data model or original assets.

## Security and future requirements

Use fictional values only. No login, identity provider exchange, signup, reset, automatic promotion, session or storage is implemented. Valid submission clears password fields and displays an explicit non-success notice. Backgrounding resets form state. The code requests autofill suppression, but operating systems and third-party keyboards remain outside application control. No application API requests, analytics or credential logging are part of this flow.

The website uses Google Identity Services with a browser challenge, verified registered identity and cookie session. Existing admin user management is not a public registration API. The reviewed backend has no mobile password exchange, self-registration, full-name profile field or password-reset service. Never send these forms to the current Google exchange or admin endpoints.

A future approval must choose Google-only versus an additional managed identity provider. Native Google login needs a supported challenge/exchange flow, token verification and secure revocable sessions. Manual credentials would require dedicated login, verified enrollment, secure password handling outside Sheets, throttling, abuse protection and single-use expiring reset flows. Remember me needs a consent and session policy. Approve a profile data contract and actual terms/privacy notices before collecting names or acceptance. Invitation or administrator approval is proposed only. Roles must always be assigned server-side. Enforce every protected request on the server even after replacing the mobile redirect with verified session routing.

## Verification

| Check | Result |
|---|---|
| npm run typecheck and npm run lint | Passed |
| npm test and npm run test:android | 32/32 under each Jest preset across three suites |
| npx expo install --check | Compatible |
| Expo Doctor 1.21.9 | 20/20 |
| npm run export -- --max-workers 2 | Android and iOS Hermes bundles and metadata produced |
| npm test --prefix backend | 538/538 |
| npm test --prefix frontend | 296/296 |
| npm run build --prefix frontend | Passed |

866 distinct cases passed, counting the mobile suite once. The previous public-placeholder expectations were intentionally replaced with Login/Registration navigation and protected deep-link assertions. Branding, date, description, unknown-route recovery and environment tests remain. Added validation, visibility, local-only submissions, background clearing and form switching checks. Neither simulated platform tests nor exports establish device launch, visual alignment or native installation. No dependency updates were made. The [Phase 02 audit findings](phase-02-report.md#final-pre-commit-audit) remain open for compatibility review.

## Local verification and handoff

```powershell
Set-Location C:\Users\admin\wildTasks
git status -sb
git pull --ff-only origin main
Set-Location mobile
npm ci --include=dev
npm run typecheck
npm run lint
npm test
npm run test:android
npx expo install --check
npx expo-doctor@1.21.9
npm run export
npm start -- --clear
```

Preserve local work before pulling. If dependencies already match the unchanged lockfile, installation is optional. Follow [setup](mobile-setup-guide.md) and the [device checklist](mobile-testing-guide.md). Scan with Expo Go on Android or Camera on iPhone. Test both themes, keyboard reachability, invalid and valid fictional values, visibility, cross-links, background clearing, protected links and Back. No backend or spreadsheet is needed.

Approved push target is ChauhanDhruvK/wildTasks on main, with commit subject `fix(mobile): improve welcome page and authentication UI`. The final Git hash and remote verification are reported after commit. Ready for local review only. Mobile Phase 03 remains unstarted pending explicit approval.
