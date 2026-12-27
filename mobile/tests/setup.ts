// Device settings must never turn router tests into live requests.
process.env.EXPO_PUBLIC_APP_ENV = 'development';
delete process.env.EXPO_PUBLIC_API_URL;
delete process.env.EXPO_PUBLIC_MOBILE_AUTH;
