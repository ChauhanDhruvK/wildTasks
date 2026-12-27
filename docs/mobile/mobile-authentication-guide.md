# Mobile authentication guide

## What works now

Expo Go can still use the private HTTP health listener. Backend connected means liveness only. With the default settings, Login and Registration are labeled previews. No private API is exposed on that listener. Leave the existing web and Sheets settings intact.

The real client requires both a valid HTTPS API base and EXPO_PUBLIC_MOBILE_AUTH=enabled. It sends credentials only through the native HTTPS API. The backend provides Sheets and SMTP adapters behind an explicit staging opt-in. Changing a public variable alone cannot enable server authentication. See [testing](mobile-authentication-testing.md) for exact commands.

## Isolated integration

1. Follow the approved [storage and mail design](session-security-design.md). Supply a dedicated isolated test backend with a trusted TLS certificate and separate readonly test directory. Keep the authenticated development server on loopback. Use an approved secure device connection. Forwarded headers alone do not establish TLS.
2. Configure the existing backend-only Google web client and session settings per the [staging guide](staging-backend-guide.md). Production remains blocked. The server checks the [encrypted Sheets store](auth-sheets-setup.md) and [SMTP](smtp-setup-guide.md) before injecting storage, delivery and configured Google clients into createApp.
3. The deliver function receives email, purpose and code. Use authenticated TLS, a verified sender and separate invitation and reset templates. Deliver only to sandbox recipients during verification. Hide eligibility and delivery results, monitor failures without personal data, and suppress repeats. Only a local TLS capture server has been verified.
4. Follow [Google setup](google-sign-in-setup.md). Only approved existing members may enroll passwords. No public directory insert, privilege selection or automatic linking. Google-only identities use Google recovery. The server remains authoritative for all permissions.
5. Welcome stays public. An authenticated user goes to Dashboard and can inspect Profile or log out. The dashboard displays role context only. Projects and authorized Users are available after authentication. Protected links redirect to Login when authentication is enabled and to Welcome during preview.

Use only fictional test accounts. Acknowledgement capture still needs approved, accessible terms and privacy documents before release. Never put secrets or personal details in Expo variables.
