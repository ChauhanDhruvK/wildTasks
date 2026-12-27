// Explicit opt-in only. Never consume DATABASE_URL or the default application directory.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { Pool } = require('pg');
const { postgres, databaseOptions } = require('../database/auth/postgres');
const createService = require('../services/mobileAuth');

const env = { NODE_ENV: 'test', DATABASE_URL: process.env.AUTH_TEST_DATABASE_URL, AUTH_DB_LOCAL_PLAIN: 'true' };
const options = databaseOptions(env);
assert.equal(options.database, 'wildtasks_auth_test');
assert.equal(options.host, '127.0.0.1');
const sql = new Pool(options);
const store = postgres(env);
const other = postgres(env);
const fresh = () => randomBytes(32).toString('hex');
before(async () => { await store.migrate(); });
after(async () => { await Promise.all([store.close(), other.close(), sql.end()]); });

function fixture() {
  const userId = randomUUID();
  const email = userId + '@example.invalid';
  const user = { email, userId, isActive: true, mobile: '', type: 'user' };
  const mail = [];
  const make = db => createService({ store: db, users: () => ({
    getAll: async () => [user], getById: async id => id === userId ? user : null,
  }), deliver: async m => mail.push(m), revokeWeb: () => {} });
  const api = make(store);
  const password = fresh();
  const name = "Fictional O'Neil";
  async function code(purpose) {
    await api.requestCode(email, purpose);
    return mail.at(-1).code;
  }
  async function enroll() {
    await api.setPassword({ name, email, password, code: await code('register') }, 'register');
    return api.login({ email, password });
  }
  return { user, email, password, name, api, make, code, enroll };
}

test('connect and migrate idempotently from independent pools', async () => {
  await store.ping();
  await Promise.all([store.migrate(), other.migrate()]);
  await other.ready();
  assert.equal((await sql.query('SELECT count(*) FROM wt_auth.migrations')).rows[0].count, '1');
});

test('persist the identity and rotated session after closing the issuing pool', async () => {
  const { make, email, name, user, enroll, password } = fixture();
  await enroll();
  const first = postgres(env);
  const login = await make(first).login({ email, password });
  const rotated = await make(first).refresh(login.refreshToken);
  await first.close();
  const restarted = make(other);
  assert.equal((await restarted.authenticate(rotated.accessToken)).userId, user.userId);
  assert.equal((await restarted.login({ email, password })).user.name, name);
  const { rows } = await sql.query('SELECT encoded FROM wt_auth.credentials WHERE user_id=$1', [user.userId]);
  assert.ok(rows[0].encoded.startsWith('$argon2id$') && !rows[0].encoded.includes(password));
  const result = await sql.query('SELECT payload FROM wt_auth.sessions WHERE user_id=$1', [user.userId]);
  for (const value of [login.refreshToken, rotated.refreshToken, rotated.accessToken]) {
    assert.ok(!JSON.stringify(result.rows).includes(value));
  }
});

test('concurrent cross-pool rotation succeeds once and replay invalidates replacement', async () => {
  const { api, make, enroll } = fixture();
  const session = await enroll();
  const results = await Promise.allSettled([api.refresh(session.refreshToken), make(other).refresh(session.refreshToken)]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(results.find(r => r.reason).reason.code, 'AUTH_REQUIRED');
  await assert.rejects(api.authenticate(results.find(r => r.value).value.accessToken), { code: 'AUTH_REQUIRED' });
});

test('rollback does not publish partial generation changes', async () => {
  const id = randomUUID();
  await assert.rejects(store.transaction(async tx => {
    await tx.put('epoch:' + id, 1);
    throw new Error('abort');
  }), { code: 'AUTH_UNAVAILABLE' });
  assert.equal(await other.transaction(tx => tx.get('epoch:' + id)), undefined);
});

test('expired invitation and reset are rejected before cleanup', async () => {
  const { user, api, email, password, name, code, enroll } = fixture();
  for (const purpose of ['register','reset']) {
    const value = await code(purpose);
    await sql.query('UPDATE wt_auth.challenges SET expires_at=now() WHERE user_id=$1', [user.userId]);
    await assert.rejects(api.setPassword({ email, name, password, code: value }, purpose), { code: 'IDENTITY_REJECTED' });
    if (purpose === 'register') await enroll();
  }
  await store.cleanup();
});

test('reset code is consumed once across processes and revokes previous sessions', async () => {
  const { api, make, email, code, enroll } = fixture();
  const session = await enroll();
  const fields = { email, code: await code('reset'), password: fresh() };
  const results = await Promise.allSettled([api.setPassword(fields, 'reset'), make(other).setPassword(fields, 'reset')]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  await assert.rejects(api.refresh(session.refreshToken), { code: 'AUTH_REQUIRED' });
});

test('logout and expiry block access across pools', async () => {
  const { api, user, make, email, password, enroll } = fixture();
  const old = await enroll();
  await make(other).logout(old.refreshToken);
  await assert.rejects(api.authenticate(old.accessToken), { code: 'AUTH_REQUIRED' });
  const next = await api.login({ email, password });
  await sql.query('UPDATE wt_auth.sessions SET expires_at=now() WHERE user_id=$1', [user.userId]);
  await assert.rejects(make(other).refresh(next.refreshToken), { code: 'AUTH_REQUIRED' });
});

test('unique email blocks duplicate credentials, names remain literal SQL parameters', async () => {
  const { name, user, enroll } = fixture();
  await enroll();
  const record = await store.transaction(tx => tx.get('password:' + user.userId));
  assert.equal(record.name, name);
  await assert.rejects(store.transaction(tx => tx.put('password:' + randomUUID(), record)), { code: 'IDENTITY_REJECTED' });
});

test('durable request counters work across pools and expire', async () => {
  const key = fresh();
  const results = await Promise.all(Array.from({ length: 10 }, (_, i) => (i % 2 ? store : other).limit(key, 3)));
  assert.equal(results.filter(Boolean).length, 3);
  await sql.query('UPDATE wt_auth.limits SET expires_at=now() WHERE bucket=$1', [key]);
  assert.equal(await other.limit(key, 3), true);
});

test('failed connection refuses authentication with sanitized error', async () => {
  const bad = new URL(env.DATABASE_URL);
  bad.port = '1';
  const offline = postgres({ ...env, DATABASE_URL: bad.href });
  try { await assert.rejects(offline.ready(), { code: 'AUTH_UNAVAILABLE' }); }
  finally { await offline.close(); }
});

test('HTTPS enrollment through configured infrastructure and authenticated TLS capture server', { timeout: 15000 }, async t => {
  const tls = require('node:tls');
  const https = require('node:https');
  const { once } = require('node:events');
  const { createInterface } = require('node:readline');
  const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
  const { join } = require('node:path');
  const { infrastructure } = require('../config/mobileInfrastructure');
  const { createApp } = require('../app');
  const { config } = require('../tests/authFixture');
  const pair = await require('selfsigned').generate([{ name: 'commonName', value: 'localhost' }], {
    extensions: [{ name: 'subjectAltName', altNames: [{ type: 7, ip: '127.0.0.1' }] }],
  });
  const cert = { key: pair.private, cert: pair.cert };
  const folder = mkdtempSync(join(require('node:os').tmpdir(), 'wt-mail-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const ca = join(folder, 'ca.pem');
  writeFileSync(ca, pair.cert);
  const smtpPassword = fresh();
  let captured;
  const smtp = tls.createServer(cert, socket => {
    let authenticated = false, data = false;
    const reply = text => socket.write(text + '\r\n');
    reply('220 fixture');
    createInterface({ input: socket }).on('line', line => {
      if (data) {
        if (line === '.') { data = false; reply('250 accepted'); }
        else if (/^[\w-]{43}$/.test(line)) captured = line;
      } else if (line.startsWith('EHLO')) reply('250-localhost\r\n250 AUTH PLAIN');
      else if (line.startsWith('AUTH PLAIN ')) {
        authenticated = Buffer.from(line.slice(11), 'base64').toString().endsWith('\0sandbox\0' + smtpPassword);
        reply(authenticated ? '235 verified' : '535 denied');
      } else if (line === 'QUIT') socket.end('221 bye\r\n');
      else if (!authenticated) reply('530 denied');
      else if (line === 'DATA') { data = true; reply('354 proceed'); }
      else reply('250 OK');
    });
  }).listen(0, '127.0.0.1');
  await once(smtp, 'listening');
  t.after(() => smtp.close());
  const configValues = { ...config(), NODE_ENV: 'staging', FRONTEND_URL: 'https://example.invalid',
    GOOGLE_SHEETS_ACCESS_MODE: 'readonly' };
  const settings = { ...env, MOBILE_AUTH_ENABLED: 'true', SMTP_HOST: '127.0.0.1',
    SMTP_PORT: smtp.address().port, SMTP_SECURE: 'true', SMTP_USER: 'sandbox', SMTP_PASSWORD: smtpPassword,
    SMTP_FROM: 'test@example.invalid', SMTP_CA_FILE: ca };
  await assert.rejects(infrastructure(configValues, { ...settings, SMTP_CA_FILE: '' }));
  const mobileOptions = await infrastructure(configValues, settings);
  t.after(() => mobileOptions.close());
  const { user, email, password, name } = fixture();
  const repositories = { users: { getAll: async () => [user], getById: async id => id === user.userId ? user : null } };
  const app = createApp({ repositories, authOptions: { config: configValues }, mobileOptions });
  const server = https.createServer(cert, app).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  async function post(path, body) {
    const req = https.request({ method: 'POST', host: '127.0.0.1', port: server.address().port,
      path: '/api/mobile/v1/auth/' + path, ca: pair.cert, headers: { 'Content-Type': 'application/json' } });
    req.end(JSON.stringify(body));
    const [res] = await once(req, 'response');
    let text = '';
    for await (const chunk of res) text += chunk;
    assert.equal(res.statusCode, 200);
    return JSON.parse(text).data;
  }
  async function code(route) {
    captured = undefined;
    await post(route, { email });
    for (let i = 0; i < 100 && !captured; i++) await new Promise(resolve => setTimeout(resolve, 30));
    assert.ok(captured);
    return captured;
  }
  await post('register', { name, email, password, confirm: password, terms: true, code: await code('invitation') });
  const login = await post('login', { email, password });
  assert.equal(login.user.userId, user.userId);
  const replacement = fresh();
  await post('reset', { email, password: replacement, confirm: replacement, code: await code('forgot') });
  const peer = createService({ store: other, users: () => repositories.users });
  await assert.rejects(peer.refresh(login.refreshToken), { code: 'AUTH_REQUIRED' });
  const next = await post('login', { email, password: replacement });
  await post('logout', { refreshToken: next.refreshToken });
  await assert.rejects(peer.refresh(next.refreshToken), { code: 'AUTH_REQUIRED' });
});

test('fresh Node process can restore the issued session using only directory and durable data', async () => {
  const { user, enroll } = fixture();
  const session = await enroll();
  const { spawnSync } = require('node:child_process');
  const child = spawnSync(process.execPath, ['-e', `
    const { user, refreshToken } = JSON.parse(require('node:fs').readFileSync(0,'utf8'));
    const db = require('./database/auth/postgres').postgres({
      DATABASE_URL: process.env.AUTH_TEST_DATABASE_URL, AUTH_DB_LOCAL_PLAIN: 'true', NODE_ENV: 'test',
    });
    const auth = require('./services/mobileAuth')({ store: db, users: () => ({ getById: async id => id === user.userId ? user : null }) });
    auth.refresh(refreshToken).then(result => {
      if (result.user.userId !== user.userId) process.exitCode = 1;
    }).catch(() => { process.exitCode = 1; }).finally(() => db.close());
  `], { cwd: require('node:path').resolve(__dirname, '..'), timeout: 10000,
    input: JSON.stringify({ user, refreshToken: session.refreshToken }), stdio: ['pipe', 'ignore', 'ignore'] });
  assert.equal(child.status, 0);
});

test('Google state and app-bound ticket cross pools and cannot be redeemed twice', async () => {
  const { user } = fixture();
  user.googleSub = fresh();
  const secret = fresh();
  const proof = require('node:crypto').createHash('sha256').update(secret).digest('hex');
  let nonce;
  const provider = {
    audience: 'test.apps.googleusercontent.com',
    begin(state, value) { nonce = value; return { url: 'https://accounts.google.com/', verifier: fresh() }; },
    async verify() {
      return { aud: this.audience, iss: 'accounts.google.com', nonce, exp: Date.now()/1000+60,
        sub: user.googleSub, email: user.email, email_verified: true };
    },
  };
  const make = db => createService({ store: db, google: { ios: provider }, users: () => ({ getAll: async () => [user] }) });
  const { state } = await make(store).begin({ platform: 'ios', proof });
  const ticket = await make(other).callback(state, fresh());
  await assert.rejects(make(store).callback(state, fresh()), { code: 'IDENTITY_REJECTED' });
  const results = await Promise.allSettled([store,other].map(db => make(db).exchange({ ticket, secret })));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(results.find(r => r.reason).reason.code, 'IDENTITY_REJECTED');
});
