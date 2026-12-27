# Mobile development builds

## Expo Go and local native builds

The compatible Expo development client is installed in mobile/package.json. After pulling approved changes, run the following in Windows PowerShell. Expo Go still supports preview and health. The custom OAuth return requires the installed wildTasks binary.

```powershell
Set-Location C:\Users\admin\wildTasks\mobile
npm ci --include=dev
$env:EXPO_PUBLIC_MOBILE_AUTH='disabled'
npx expo start --go --clear
```

Stop Metro with Ctrl+C. For Android install Android Studio, a compatible JDK, Android SDK and platform tools. Enable USB debugging, connect the phone and approve only your own computer. Use the [isolated HTTPS settings](mobile-authentication-testing.md) before starting. The Android app ID and iOS bundle ID are both com.chauhandhruvk.wildtasks for development.

```powershell
adb devices
adb reverse tcp:5443 tcp:5443
adb reverse tcp:8081 tcp:8081
npx expo run:android --device --no-bundler
npx expo start --dev-client --localhost --clear
```

The first build generates ignored native files locally and installs a debug APK. Open wildTasks and select the Metro server. The reverse tunnel connects device loopback to computer loopback. HTTPS still needs a certificate trusted by that app and matching the exact hostname. A user-installed CA may be rejected on Android. Use an approved trusted DNS name resolving to loopback with a valid matching certificate or an appropriately managed test device. Do not weaken TLS. Remove the two adb reverse mappings with `adb reverse --remove tcp:5443` and `adb reverse --remove tcp:8081` after testing.

On a Mac with Xcode, CocoaPods, approved signing and a registered device, run `npm ci --include=dev` and `npx expo run:ios --device` in mobile. The simulator can use `npx expo run:ios`. A physical iPhone needs an approved private TLS route to the backend, since localhost refers to the phone. The LAN health port cannot provide authentication.

## Optional EAS path, owner action only

The development profile in mobile/eas.json selects internal distribution and developmentClient. No project is linked automatically. Only after separate approval and confirming account ownership, costs, signing and upload policy, run from mobile:

```powershell
npx eas-cli@latest login
npx eas-cli@latest whoami
npx eas-cli@latest init
npx eas-cli@latest project:info
npx eas-cli@latest build --platform android --profile development
```

Use the owner's approved EAS project. Review changes from init before uploading anything. Ensure secrets and ignored files stay excluded. Install the Android APK using the private build page on the test phone, then start Metro with `npx expo start --dev-client`. For iOS internal distribution, an Apple Developer team, device registration and provisioning profile are required. After separate approval run `npx eas-cli@latest device:create` and `npx eas-cli@latest build --platform ios --profile development`. No EAS or store build was requested or run.

## Callback check

Follow [Google setup](google-sign-in-setup.md). Check cancel, invalid identity, then a prelinked test identity. Confirm the system browser returns to wildTasks and only the matching request signs in. Verify Profile and logout. Reopening an old link or launching a callback without the initiating app state must leave the device unsigned. A cold start may require restarting sign-in.
