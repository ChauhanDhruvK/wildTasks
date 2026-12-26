# wildTasks mobile

Mobile Phase 03 is a stand-alone Android and iOS preview built with Expo SDK 58, Expo Router and strict TypeScript. It can check public backend health and works unconfigured. See [API setup](../docs/mobile/mobile-api-integration-guide.md). Welcome offers Login and Registration only. Use fictional inputs. Forms demonstrate local validation, with no authentication, account creation, recovery or saved credentials. Private links return to Welcome.

Use Node 24 LTS (24.3+ within that major) and npm. From this directory run:

```powershell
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

Scan the QR code in a compatible Expo Go client on a trusted network. Stop Metro with Ctrl+C. The export contains Hermes bundles and assets, not native packages. For Windows setup, partial installation recovery and device networking see [setup](../docs/mobile/mobile-setup-guide.md). Use the [test checklist](../docs/mobile/mobile-testing-guide.md) and [report](../docs/mobile/phase-03-report.md) to distinguish automated evidence from outstanding device checks.

- `app/` holds the layout, welcome, public forms, a closed private group and unknown-link recovery. Shared form controls and validation live in `src/features/auth/`. Tests live outside the router tree.
- `src/components/` provides safe-area scrolling, the branded banner, native symbols and a shared preview screen. `src/theme/` defines the palettes, spacing, radii and locally bundled DM Sans weights.
- `assets/` includes exact copies of the two web forest illustrations and PNG renders of `frontend/public/pine.svg`. The adaptive foreground is transparent and the app icon is opaque.
- `src/config/environment.ts` checks two public values. Leave local configuration absent for a standalone demo. Never put credentials in Expo public variables.
- `app.json` proposes `com.chauhandhruvk.wildtasks` on both platforms and the `wildtasks` scheme. Confirm ownership and availability before registration.

No storage, synchronization, sign-in, business data, GPS, camera or notification code is included.
