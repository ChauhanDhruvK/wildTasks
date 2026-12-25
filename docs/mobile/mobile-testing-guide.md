# Mobile Phase 02 · Verification guide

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

- Expect two test suites and 21 cases on each platform preset. The same tests run twice. They exercise the Expo Router app tree, the welcome heading, day and aim, links to all three placeholders, return navigation, unknown routes and valid/invalid public environment settings.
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

Expect 538 backend and 296 frontend tests for the reviewed baseline. No live database scripts are required.

## Runtime checklist — pending devices

1. In the mobile directory run `npm start`. Use [the platform startup steps](mobile-setup-guide.md) for Android and iPhone. Test each separately. For the Android emulator start an AVD and press A. For an iOS simulator use a Mac with Xcode and press I.
2. On cold start verify the original pine, readable DM Sans, two-tone heading, current local date, exact forest-management aim, forest scene and the preview notice. No Google or business service should be needed. Expo Go can show its own launch screen and icon. Verify installed branding separately in an owner-approved native build.
3. Open Login, Dashboard and Profile in turn. Each should identify itself as a preview. No credentials, analytics, real account details or permission prompts should appear. Use Back to welcome and the platform back gesture/button. Confirm one return takes you home.
4. Test an unknown link. With an installed build open `wildtasks://not-a-route` using the OS, or use the Expo Go project URL with `/--/not-a-route` appended in a compatible development session. Confirm Page not found and recovery. The custom scheme belongs to a native build.
5. Test a narrow phone, a tablet, landscape, dark mode and large system text. Check artwork alignment, safe areas, wrapping, scroll reachability and contrast. With TalkBack and VoiceOver confirm labels, reading order, link activation and Back.
6. No GPS, camera or push permission dialog should appear. The system camera used to scan a QR code is separate. Local networking may be requested by Expo Go. Verify no business endpoint calls. Retest after closing and relaunching.
7. Record device model, OS, Expo client and SDK versions, outcome and sanitized evidence for each step. Close Metro with Ctrl+C. Do not report native acceptance based on Jest, Doctor or export alone.
