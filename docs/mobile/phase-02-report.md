# wildTasks Mobile Phase 02 — Expo and TypeScript foundation

## 1. Completion

Implemented the standalone preview and verified its dependency installation, automated checks and Android/iOS Metro exports. Physical and emulator acceptance remains pending. No later phase, deployment or live data operation was started.

## 2. Scope and files

Started on clean main at `c9ab430`. There was no mobile directory in this checkout. The earlier Windows installation issue was not reproduced here. Reviewed the five [Phase 01 documents](phase-01-report.md) and repository rules. Only [AGENTS.md](../../AGENTS.md) changed among previously tracked files. It permits strict TypeScript and React Native/Expo under mobile only, with future encrypted SQLite limited to devices. JavaScript and Sheets rules remain intact elsewhere.

Added this report, [Windows setup](mobile-setup-guide.md), [verification guide](mobile-testing-guide.md) and the 27 files below. No root workspace conversion, web or backend edits, credential changes or database changes.

## 3. Mobile tree

```text
mobile/
  .env.example  .gitignore  README.md  app.json
  eslint.config.js  package.json  package-lock.json  tsconfig.json
  app/
    _layout.tsx  index.tsx  +not-found.tsx
    (auth)/login.tsx
    (app)/dashboard.tsx  (app)/profile.tsx
  assets/
    adaptive.png  icon.png  pine.png  forest.webp  forest-portrait.webp
  src/
    components/Icon.tsx  components/Preview.tsx
    components/Screen.tsx  components/WelcomeBanner.tsx
    config/environment.ts  theme/index.ts
  tests/
    environment.test.ts  navigation.test.tsx
```

Generated dependencies, Metro state, native build folders and dist are ignored. Empty future feature and service folders were omitted.

## 4. Dependency versions

Node 24.22.3, npm 11.19.1 and npm lockfile. The selected Expo and React Native versions support Node 22.13+ in the 22.x line, 24.3+ in 24.x, or 26+. Prefer Node 24 LTS. Installed direct versions follow.

| Purpose | Packages |
|---|---|
| Runtime | expo 58.1.5, react 19.3.0, react-native 0.88.2, react-dom 19.3.0 for the Router peer tree |
| Navigation | expo-router 58.1.2, expo-constants 58.0.16, expo-linking 58.0.18, react-native-screens 4.31.0, react-native-safe-area-context 5.11.1 |
| Assets and appearance | expo-asset 58.0.21, expo-font 58.0.12, @expo-google-fonts/dm-sans 0.4.2, expo-image 58.0.19, expo-linear-gradient 58.0.4, expo-symbols 58.0.5, expo-splash-screen 58.0.16, expo-status-bar 58.0.6, expo-system-ui 58.0.7 |
| Static checks | typescript 6.0.3, @types/react 19.3.4, eslint 9.39.5, eslint-config-expo 58.0.4 |
| Test tools | jest 30.5.2, jest-expo 58.0.18, @types/jest 30.0.0, @react-native/jest-preset 0.88.2, @testing-library/react-native 14.1.1, test-renderer 1.3.4 |

## 5. Architecture and design

Independent Expo Router stack with welcome, login preview, dashboard preview, profile preview and unknown-link recovery. Route groups are organizational. No real sign-in, roles, records or network transport exist. The typed environment reader validates the public environment and base URL, with an explicit unconfigured development state.

Shared safe-area screen, native symbols, calendar date and responsive welcome banner preserve the web heading, application aim, green palette and forests. The forest files match their web originals byte for byte. The existing pine SVG was rendered to PNG for native branding. DM Sans is bundled. The shell follows system appearance while the artwork retains its light background. The proposed scheme is `wildtasks`. The owner approved `com.chauhandhruvk.wildtasks` for Android and iOS development only. Production identifiers and store ownership require separate approval. Neither was registered.

## 6. Mobile verification

| Check | Result |
|---|---|
| npm install and clean npm ci --include=dev | Passed. Clean install added 1,343 packages. |
| npm ls --all and expo install --check | Passed. No invalid dependency tree. |
| Strict typecheck and ESLint with zero warnings allowed | Passed, including after Expo normalized tsconfig include patterns |
| Jest default iOS preset | 21/21 passed across 2 suites |
| Jest Android preset | Same 21/21 passed across 2 suites |
| Expo Doctor 1.21.9 | 20/20 passed |
| Metro startup | Loopback status endpoint confirmed running, then server stopped |
| Expo config introspection | Android Internet retained. Legacy external storage, overlay and vibration marked for removal. No camera, GPS or push permission request. No iOS usage-description keys observed. |

## 7. Backend regression

`npm test --prefix backend` passed 538/538 with zero failures or skips. Isolated tests only.

## 8. Web frontend regression

`npm test --prefix frontend` passed 296/296 across 15 files. All 834 existing tests passed. The mobile suite adds 21 distinct cases, giving 855 distinct tests across the three applications. The second platform run repeats the mobile cases.

## 9. Build evidence

`npm run build --prefix frontend` succeeded in 607 ms. `npm run export -- --max-workers 2` in mobile produced one Hermes bundle of about 2.6 MB per platform, 1,189 modules per target and asset metadata in dist. These are JavaScript exports. Native compilation, code signing, launch, installed artwork and store behavior remain unverified.

## 10. Issues, recovery and risks

- Matched react-dom to Expo's React version to resolve a transitive peer mismatch. Explicit expo-asset resolved Jest's missing hoisted asset import. Router tests exercise the actual app folder. Expo Symbols replaced an initial SVG icon dependency, removing its high-severity dependency paths.
- The first Doctor run reached 18/20 due to network access. Node's environment proxy support restored both remote checks without relaxing TLS.
- npm audit exited nonzero. Full tree had 20 moderate and 4 high findings, zero critical. The four high entries were parse5, jsdom, @types/jsdom and jest-environment-jsdom in development tooling. With dev dependencies omitted there were 20 moderate, zero high or critical. Moderate paths involve glob and minimatch. These are dependency findings and do not establish device exploitability. npm also warned about deprecated tooling including ESLint 9 and glob, and an unapproved @parcel/watcher install script. No blanket script approval, incompatible forced upgrades or TLS bypasses were used. Reassess compatible Expo/Jest and lint updates before release.
- Physical devices, Android emulator and macOS iOS simulator were unavailable. Test on both platforms before accepting runtime behavior. The current API is loopback-only and deliberately unused.

### Final pre-commit audit

Both npm audit commands returned findings. The full scan reports 25 affected package entries (20 moderate, 5 high, zero critical). The new fifth high entry is `jest-expo` through the existing development-only jsdom chain. With dev dependencies omitted, npm reports 20 moderate and zero high or critical entries. These counts include inherited findings. The five underlying advisories are listed below.

| Source | Severity | Advisory | Issue |
|---|---|---|---|
| glob | moderate | [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) | Glob: AbortSignal cancellation bypass allows post-timeout filesystem traversal |
| glob | moderate | [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c) | Glob : `ignore` patterns lack the braceExpandMax limit applied to `pattern` |
| minimatch | moderate | [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) | minimatch has potential denial of service via globparts amplification |
| minimatch | moderate | [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) | minimatch: minimatch.escape() output matches more or less than the literal input |
| parse5 | high | [GHSA-wp8c-jm64-5g84](https://github.com/advisories/GHSA-wp8c-jm64-5g84) | parse5: denial of service through incorrect low-surrogate pairing |

Affected entries (high) include `@types/jsdom`, `jest-environment-jsdom`, `jest-expo`, `jsdom`, `parse5`.

Affected entries (moderate) include `@expo/fingerprint`, `@jest/core`, `@jest/expect`, `@jest/globals`, `@jest/reporters`, `@jest/transform`, `babel-jest`, `babel-plugin-istanbul`, `expo`, `glob`, `jest`, `jest-circus`, `jest-cli`, `jest-config`, `jest-resolve-dependencies`, `jest-runner`, `jest-runtime`, `jest-snapshot`, `minimatch`, `test-exclude`.

No dependency changes were made during approval. Use trusted test inputs and review patched Expo-compatible tooling before distribution. Re-run both audits after dependency changes.

## 11. Windows commands

After approval and pull, in PowerShell:

```powershell
Set-Location C:\Users\admin\wildTasks\mobile
npm ci --include=dev
npm run typecheck
npm run lint
npm test
npm run test:android
npx expo install --check
npx expo-doctor@1.21.9
npm run export
npm start
```

See [setup](mobile-setup-guide.md) before pulling over any previous incomplete folder. It covers backup, ECONNRESET, EPERM, network addresses and public environment configuration.

## 12. Android and iOS verification

Use a compatible Expo Go client on trusted Wi-Fi. Scan with Expo Go on Android or Camera on iPhone. For a running Android AVD press A. For a Mac iOS simulator press I. Follow [the acceptance checklist](mobile-testing-guide.md) for navigation, not-found recovery, accessibility, dark appearance and branding. A custom scheme and installed icon/splash require a native build for final verification.

## 13. Git and security

Authenticated GitHub profile and origin owner both verified as `ChauhanDhruvK`. Target main. The owner approved the Phase 02 foundation for a direct push to main. Phase 01 documentation was already present at `c9ab430`. The example has public placeholders only. No private configuration was added. No Sheets access, production deployment or future-phase native integration was performed.

## 14. Readiness

Approved for local testing. Confirm supported devices, review dependency advisories and record runtime acceptance before advancing. Mobile Phase 03 staging and contract work remains subject to separate approval.
