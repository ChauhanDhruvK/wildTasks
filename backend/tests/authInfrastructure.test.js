const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { authSheets } = require('../database/auth/sheets');
const { mailSettings, mailAdapter } = require('../services/authMail');
const { infrastructure, googleSettings } = require('../config/mobileInfrastructure');
const random = () => randomBytes(32).toString('base64url');
const address = 'member@example.invalid';
const smtp = { SMTP_HOST: 'localhost', SMTP_PORT: '1025', SMTP_SECURE: 'false',
  SMTP_USER: 'sandbox', SMTP_PASSWORD: random(), SMTP_FROM: 'auth@example.invalid' };

test('dedicated Sheets writer requires isolated staging, pinned ID and independent credentials', () => {
  const config = { NODE_ENV: 'staging', SPREADSHEET_ID: 'fixture', GOOGLE_SHEETS_ACCESS_MODE: 'readonly',
    GOOGLE_APPLICATION_CREDENTIALS: __filename };
  const env = { AUTH_TEST_SPREADSHEET_ID: 'fixture', AUTH_SHEETS_ACCESS_MODE: 'readwrite',
    AUTH_SHEETS_CREDENTIALS: require.resolve('../database/auth/sheets'), AUTH_SHEETS_KEY: randomBytes(32).toString('hex') };
  assert.doesNotThrow(() => authSheets(config, env));
  for (const override of [{ NODE_ENV: 'production' }, { NODE_ENV: 'test' }, { GOOGLE_SHEETS_ACCESS_MODE: 'readwrite' },
    { SPREADSHEET_ID: 'other' }]) assert.throws(() => authSheets({ ...config, ...override }, env));
  for (const override of [{ AUTH_SHEETS_ACCESS_MODE: 'readonly' }, { AUTH_SHEETS_CREDENTIALS: __filename },
    { AUTH_SHEETS_CREDENTIALS: 'relative' }, { AUTH_SHEETS_KEY: '' }, { AUTH_SHEETS_KEY: '0'.repeat(64) }]) {
    assert.throws(() => authSheets(config, { ...env, ...override }));
  }
});

test('authentication is opt-in and restricted to a valid isolated configuration', async () => {
  assert.equal(await infrastructure({}, {}), undefined);
  for (const NODE_ENV of ['production', 'development', 'test', 'staging']) {
    await assert.rejects(infrastructure({ NODE_ENV }, { MOBILE_AUTH_ENABLED: 'true' }));
  }
  await assert.rejects(infrastructure({}, { MOBILE_AUTH_ENABLED: 'unexpected' }));
});

test('Google clients are distinct from web, require matching credentials and HTTPS', () => {
  const env = { GOOGLE_CLIENT_ID: 'browser.apps.googleusercontent.com',
    MOBILE_GOOGLE_ANDROID_CLIENT_ID: 'android.apps.googleusercontent.com',
    MOBILE_GOOGLE_ANDROID_CLIENT_SECRET: random(),
    MOBILE_GOOGLE_REDIRECT_URI: 'https://example.invalid/api/mobile/v1/auth/callback' };
  assert.ok(googleSettings(env).android);
  for (const patch of [{ MOBILE_GOOGLE_ANDROID_CLIENT_SECRET: '' },
    { MOBILE_GOOGLE_ANDROID_CLIENT_ID: env.GOOGLE_CLIENT_ID },
    { MOBILE_GOOGLE_REDIRECT_URI: env.MOBILE_GOOGLE_REDIRECT_URI.replace('https:', 'http:') }]) {
    assert.throws(() => googleSettings({ ...env, ...patch }));
  }
});

test('SMTP requires authentication, verified TLS, bounded timeouts and a single sender', () => {
  for (const patch of [{ SMTP_HOST: '' }, { SMTP_USER: '' }, { SMTP_PASSWORD: '' },
    { SMTP_FROM: address + '\r\nBcc: ' + address }, { SMTP_PORT: '65536' }, { SMTP_TIMEOUT_MS: '0' },
    { SMTP_SECURE: 'optional' }]) assert.throws(() => mailSettings({ ...smtp, ...patch }));
  for (const secure of [true,false]) {
    const { transport } = mailSettings({ ...smtp, SMTP_SECURE: String(secure) });
    assert.equal(transport.secure, secure);
    assert.equal(transport.requireTLS, !secure);
    assert.equal(transport.forceAuth, true);
    assert.equal(transport.tls.rejectUnauthorized, true);
    assert.equal(transport.debug, false);
  }
});

for (const purpose of ['register','reset']) test('simulated authenticated mail for ' + purpose, async () => {
  const code = random();
  let received;
  const mail = mailAdapter(mailSettings(smtp), () => ({
    sendMail: async message => { received = message; return { accepted: [address] }; }, close() {},
  }));
  await mail.deliver({ email: address, purpose, code });
  assert.equal(received.to, address);
  assert.ok(received.text.includes(code) && !received.subject.includes(code));
  assert.match(received.subject, purpose === 'register' ? /invitation/ : /reset/);
  assert.match(received.text, /15 minutes/);
});

test('SMTP connection and delivery failures omit provider and credential details', async () => {
  const fail = async () => { throw new Error(smtp.SMTP_PASSWORD); };
  const mail = mailAdapter(mailSettings(smtp), () => ({ verify: fail, sendMail: fail, close() {} }));
  for (const result of [mail.verify(), mail.deliver({ email: address, code: random(), purpose: 'reset' })]) {
    await assert.rejects(result, { message: 'Authentication email unavailable.' });
  }
});

test('delivery timeout aborts the pending transport without replay', async () => {
  let count = 0;
  let cancelled = false;
  const mail = mailAdapter({ ...mailSettings(smtp), timeout: 15 }, () => ({
    sendMail({ signal }) {
      count++;
      signal.addEventListener('abort', () => { cancelled = true; });
      return new Promise(() => {});
    }, close() {},
  }));
  await assert.rejects(mail.deliver({ email: address, code: random(), purpose: 'register' }));
  assert.equal(count, 1);
  assert.equal(cancelled, true);
});
