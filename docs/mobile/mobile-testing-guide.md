# Mobile Phase 03 · Verification guide

Follow [Windows setup](mobile-setup-guide.md) first. Use only a trusted network. No business data, test Google accounts or spreadsheet changes are involved.

## Reproduce the checks

In PowerShell stop Metro before a clean install. Run from the mobile directory and investigate a nonzero result before continuing.

```powershell
Set-Location C:\Users\admin\wildTasks\mobile
npm ci --include=dev
npm ls --all | Out-Null
npm run typecheck
npm run lint
npm test
npm run test:android
npx expo install --check
npx expo-doctor@1.21.9
npm run export
Get-Content .\dist\metadata.json
```

- Expect four test suites and 59 cases on each platform preset. The same tests run twice. They exercise the Expo Router app tree, the welcome heading, day and aim, public forms, protected redirects, local-only submissions and password controls, return navigation, unknown routes and valid/invalid public environment settings, mocked API behavior, error handling, cancellation, retries and connection status.
- Expect zero TypeScript and ESLint errors. Doctor needs network access. Diagnose connectivity before treating a metadata failure as a version conflict.
- Export must include Android and iOS entries in metadata and the corresponding Hermes bundles. A Metro export does not compile, sign or install an APK, AAB or IPA.
- Review `npm audit` and `npm audit --omit=dev` separately. They return a nonzero code while advisories remain. Check dependency paths and SDK compatibility before upgrades. Avoid forced audit fixes. See [known findings](phase-02-report.md).
- For config review, run `npx expo config --type introspect` locally. Look for permission removal entries, app identifiers, URL scheme, icons and splash. Keep output private. Check the final merged native manifests again when builds exist.

From the repository root:

```powershell
Set-Location C:\Users\admin\wildTasks
npm test --prefix backend
npm test --prefix frontend
npm run build --prefix frontend
git status -sb
```

Expect 552 backend and 296 frontend tests for the reviewed baseline. No live database scripts are required.

## Runtime checklist — pending devices

1. In the mobile directory run `npm start`. Use [the platform startup steps](mobile-setup-guide.md) for Android and iPhone. Test each separately. For the Android emulator start an AVD and press A. For an iOS simulator use a Mac with Xcode and press I.
2. On cold start verify the original pine, readable DM Sans, two-tone heading, current local date, exact forest-management aim, forest scene and the preview notice. No Google or business service should be needed. Expo Go can show its own launch screen and icon. Verify installed branding separately in an owner-approved native build.
3. Confirm Get started has exactly two centered actions. Open Login. Verify empty fields and malformed email give inline feedback. Use only fictional input such as `tester@example.org` and an invented test password. Toggle Show/Hide and Remember me. Tap Forgot password and Continue with Google. Each must explain its preview limitation. A valid submission must stay on the form, clear passwords and never open a session.
4. Switch to Registration. Test empty fields, typo in email, unequal passwords, both reveal controls and missing acknowledgement. With matching test data and acknowledgement, confirm no account is created. No role picker should appear. Switch to Login. Confirm fields are fresh, then use Back to welcome. Repeat with the device back button or gesture from a form opened on Welcome.
5. Background and reopen a partially filled form. Check that the fields and checkboxes reset. On a narrow screen with the keyboard open, advance through fields with Next and scroll to the final controls. Ensure errors remain readable.
6. Open `wildtasks://dashboard` and `wildtasks://profile` in a build with the scheme registered. In Expo Go use the active project URL with `/--/dashboard` and `/--/profile`. Both must return to Welcome without showing private content.
7. Test an unknown link. With an installed build open `wildtasks://not-a-route` using the OS, or use the Expo Go project URL with `/--/not-a-route` appended in a compatible development session. Confirm Page not found and recovery. The custom scheme belongs to a native build.
8. Test a narrow phone, a tablet, landscape, dark mode and large system text. Check artwork alignment, safe areas, wrapping, scroll reachability and contrast. With TalkBack and VoiceOver confirm labels, reading order, link activation and Back.
9. No GPS, camera or push permission dialog should appear. The system camera used to scan a QR code is separate. Local networking may be requested by Expo Go. Verify no business endpoint calls. Retest after closing and relaunching.
10. Record device model, OS, Expo client and SDK versions, outcome and sanitized evidence for each step. Close Metro with Ctrl+C. Do not report native acceptance based on Jest, Doctor or export alone.

Use [connectivity instructions](mobile-api-integration-guide.md) for the private listener, missing settings, stop/retry and recovery tests. Tests clear Expo public overrides in Jest only. If a cold Windows run exceeds Jest’s default 5 seconds, repeat with `npm test -- --testTimeout=60000 --verbose` and `npm run test:android -- --testTimeout=60000 --verbose`. Investigate persistent failures separately.
