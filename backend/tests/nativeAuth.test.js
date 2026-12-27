const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, createHash } = require('node:crypto');
const https = require('node:https');
const { once } = require('node:events');
const { createApp } = require('../app');
const { config, seed, claims } = require('./authFixture');
const { member, admin, third } = require('./taskFixture');
const createQueue = require('../utils/createMutationQueue');
const googleProvider = require('../services/mobileGoogle');

const prefix = '/api/mobile/v1/auth/';
const { email } = member;
const fresh = () => randomBytes(24).toString('hex');
let tls;
before(async () => {
  const pair = await require('selfsigned').generate([{ name: 'commonName', value: 'localhost' }], {
    extensions: [{ name: 'subjectAltName', altNames: [{ type: 7, ip: '127.0.0.1' }] }],
  });
  tls = { key: pair.private, cert: pair.cert };
});

// Serial, rollback-capable test double. No fixture credential is written to disk.
function fixtureStore(now) {
  let rows = new Map();
  const enqueue = createQueue();
  return {
    transaction: fn => enqueue(async () => {
      const next = new Map(rows);
      const result = await fn({
        get(key) {
          const row = next.get(key);
          return row && (!row.until || row.until > now()) ? row.value : undefined;
        },
        put(key, value, until) { next.set(key, { value, until }); },
        remove(key) { next.delete(key); },
      });
      rows = next;
      return result;
    }),
    snapshot: () => JSON.stringify([...rows]),
  };
}

async function setup(t, options = {}) {
  let clock = Date.now();
  const now = () => clock;
  const repositories = await seed();
  const store = fixtureStore(now);
  const mail = [];
  const settings = { ...config(), ...options.settings };
  let nonce;
  const google = {
    audience: settings.GOOGLE_CLIENT_ID,
    begin(state, value) { nonce = value; return { url: 'https://accounts.google.com/?state=' + state, verifier: fresh() }; },
    async verify() { return { ...claims(member, nonce, now()), ...options.claims }; },
  };
  const mobileOptions = { store, now, deliver: async message => mail.push(message), google: { android: google }, ...options };
  const app = createApp({ repositories, authOptions: { config: settings }, mobileOptions });
  const server = https.createServer(tls, app).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  function request(path, body, headers = {}, method = body ? 'POST' : 'GET') {
    return new Promise((resolve, reject) => {
      const req = https.request({ host: '127.0.0.1', port: server.address().port, ca: tls.cert,
        path: path.startsWith('/') ? path : prefix + path, method,
        headers: { 'Content-Type': 'application/json', ...headers },
      }, res => {
        let text = '';
        res.on('data', data => { text += data; });
        res.on('end', () => {
          const json = res.statusCode === 303 ? {} : JSON.parse(text);
          resolve({ status: res.statusCode, body: json, data: json.data, location: res.headers.location });
        });
      });
      req.on('error', reject);
      req.end(body ? JSON.stringify(body) : undefined);
    });
  }
  const password = fresh();
  const fields = { name: 'Test Member', email, terms: true, password, confirm: password };
  async function register() {
    await request('invitation', { email });
    fields.code = mail.at(-1).code;
    assert.equal((await request('register', fields)).status, 200);
  }
  async function login() {
    await register();
    const response = await request('login', { email, password });
    assert.equal(response.status, 200);
    return response.data;
  }
  return { request, login, register, fields, store, mail, repositories, advance: ms => { clock += ms; } };
}

const bearer = session => ({ Authorization: 'Bearer ' + session.accessToken });

test('missing durable store fails closed and ignores forwarded HTTPS', async t => {
  const { request } = await setup(t, { store: undefined });
  assert.equal((await request('login', {})).status, 503);
  const app = createApp({ repositories: await seed(), mobileOptions: { store: fixtureStore(Date.now) } });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const r = await fetch('http://127.0.0.1:' + server.address().port + prefix + 'me',
    { headers: { 'X-Forwarded-Proto': 'https' } });
  assert.equal(r.status, 503);
});

test('verified enrollment, normalized login, safe profile and member scope over HTTPS', async t => {
  const { request, login, store, fields, mail } = await setup(t);
  const session = await login();
  assert.deepEqual(session.user, { ...member, name: fields.name });
  for (const secret of [fields.password, session.accessToken, session.refreshToken, mail[0].code]) {
    assert.ok(!store.snapshot().includes(secret));
  }
  assert.match(store.snapshot(), /argon2id/);
  assert.equal((await request('login', { email: ' '+email.toUpperCase()+' ', password: fields.password })).status, 200);
  const headers = bearer(session);
  assert.deepEqual((await request('me', null, headers)).data, { ...member, name: fields.name });
  assert.equal((await request('/api/users', null, headers)).status, 403);
  assert.equal((await request('/api/tasks/' + third.taskId, null, headers)).status, 404);
  assert.equal((await request('/api/tasks', null, headers)).data.items.length, 2);
  assert.equal((await request('me', null, { ...headers, Cookie: 'example=1' })).status, 403);
  assert.equal((await request('me')).status, 401);
});

test('invalid registration fields, weak and mismatched passwords, role injection and invalid email', async t => {
  const { request, fields } = await setup(t);
  for (const patch of [{ email: 'invalid' }, { name: '' }, { terms: false }, { type: 'admin' },
    { password: 'short', confirm: 'short' }, { confirm: 'different' }]) {
    assert.equal((await request('register', { ...fields, code: 'a'.repeat(43), ...patch })).status, 400);
  }
  assert.equal((await request('login', { email })).status, 400);
});

test('no duplicate registrations, admin enrollment, empty registration or address enumeration', async t => {
  const { request, register, fields, mail } = await setup(t);
  await register();
  assert.equal((await request('register', fields)).status, 401);
  for (const address of [email, admin.email, 'unknown@example.org']) {
    assert.equal((await request('invitation', { email: address })).status, 200);
  }
  assert.equal(mail.length, 1);
  const wrong = await request('login', { email, password: fresh() });
  assert.equal(wrong.status, 401);
  assert.deepEqual((await request('login', { email: 'unknown@example.org', password: fresh() })).body, wrong.body);
});

test('reset expiry, one use and revocation across logins', async t => {
  const { login, fields, request, mail, advance } = await setup(t);
  const old = await login();
  await request('forgot', { email });
  const password = fresh();
  const body = { email, password, confirm: password, code: mail.at(-1).code };
  advance(16 * 60000);
  assert.equal((await request('reset', body)).status, 401);
  await request('forgot', { email });
  body.code = mail.at(-1).code;
  assert.equal((await request('reset', body)).status, 200);
  assert.equal((await request('reset', body)).status, 401);
  assert.equal((await request('refresh', { refreshToken: old.refreshToken })).status, 401);
  assert.equal((await request('login', { email, password: fields.password })).status, 401);
  assert.equal((await request('login', { email, password })).status, 200);
});

test('access expiry, concurrent refresh and replay revoke the family', async t => {
  const { login, request, advance } = await setup(t);
  const session = await login();
  advance(601000);
  assert.equal((await request('me', null, bearer(session))).status, 401);
  const rotate = () => request('refresh', { refreshToken: session.refreshToken });
  const responses = await Promise.all([rotate(), rotate()]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 401]);
  assert.equal((await request('me', null, bearer(responses.find(r => r.data).data))).status, 401);
});

test('logout affects only one family and disablement blocks remaining sessions', async t => {
  const { login, fields, request, repositories } = await setup(t);
  const one = await login();
  const two = (await request('login', { email, password: fields.password })).data;
  assert.equal((await request('logout', { refreshToken: one.refreshToken })).status, 200);
  assert.equal((await request('me', null, bearer(one))).status, 401);
  assert.equal((await request('me', null, bearer(two))).status, 200);
  await repositories.users.update(member.userId, { isActive: false });
  assert.equal((await request('me', null, bearer(two))).status, 401);
});

test('login and recovery limits apply independently, delivery missing refuses issuance', async t => {
  const { request } = await setup(t, { limit: 1, deliver: undefined });
  for (const path of ['login', 'forgot']) {
    assert.equal((await request(path, { email })).status, path === 'login' ? 400 : 503);
    assert.equal((await request(path, { email })).status, 429);
  }
});

test('Google SDK authorization URL contains state, nonce and S256 proof', async () => {
  const provider = googleProvider(config().GOOGLE_CLIENT_ID, fresh(), 'https://example.org/api/mobile/v1/auth/callback');
  const { url } = await provider.begin('state', 'nonce');
  const params = new URL(url).searchParams;
  assert.equal(params.get('state'), 'state');
  assert.equal(params.get('nonce'), 'nonce');
  assert.equal(params.get('code_challenge_method'), 'S256');
});

for (const [label, changes] of Object.entries({ valid: {}, expired: { exp: 0 }, invalid: { aud: 'other' },
  nonce: { nonce: 'bad' }, unverified: { email_verified: false }, unlinked: { sub: 'other' } })) {
  test('Google mocked exchange ' + label, async t => {
    const { request, repositories } = await setup(t, { claims: changes });
    await repositories.users.update(member.userId, { googleSub: 'subject-' + member.userId });
    const secret = randomBytes(32).toString('hex');
    const proof = createHash('sha256').update(secret).digest('hex');
    const { data } = await request('challenge', { platform: 'android', proof });
    const path = 'callback?state=' + data.state + '&code=fixture';
    const callback = await request(path);
    const ticket = new URL(callback.location).searchParams.get('ticket');
    assert.ok((await request(path)).location.includes('error=denied'));
    if (label !== 'valid') return assert.equal(ticket, null);
    assert.equal((await request('exchange', { ticket, secret: randomBytes(32).toString('hex') })).status, 401);
    assert.equal((await request('exchange', { ticket, secret })).status, 200);
    assert.equal((await request('exchange', { ticket, secret })).status, 401);
  });
}

test('injected storage cannot bypass production or invalid staging gates', async t => {
  for (const settings of [{ NODE_ENV: 'production' }, { NODE_ENV: 'staging', SESSION_SECRET: '' }]) {
    const { request } = await setup(t, { settings });
    assert.equal((await request('login', {})).status, 503);
    assert.equal((await request('/api/users', null, bearer({ accessToken: 'x'.repeat(43) }))).status, 503);
  }
});

test('email throttling applies to normalized addresses before any delivery', async t => {
  const buckets = new Set();
  const { request, mail } = await setup(t, { consume: async key => {
    if (!key.includes(':address:')) return true;
    if (buckets.has(key)) return false;
    buckets.add(key);
    return true;
  } });
  assert.equal((await request('invitation', { email })).status, 200);
  assert.equal((await request('invitation', { email: email.toUpperCase() })).status, 429);
  assert.equal(mail.length, 1);
});

test('native member can read assigned projects but cannot change them or access the directory', async t => {
  const { request, login } = await setup(t);
  const headers = bearer(await login());
  const list = await request('/api/projects?limit=10&sortBy=startDate', null, headers);
  assert.equal(list.data.items.length, 1);
  assert.equal((await request('/api/projects/' + third.projectId, null, headers)).status, 404);
  assert.equal((await request('/api/projects', {}, headers)).status, 403);
  assert.equal((await request('/api/users/' + admin.userId, null, headers)).status, 403);
});

test('native admin project and user contracts over HTTPS with isolated repositories and revocation', async t => {
  const { request, repositories } = await setup(t, { claims: { email: admin.email, sub: 'subject-' + admin.userId } });
  await repositories.users.update(admin.userId, { googleSub: 'subject-' + admin.userId });
  const secret = randomBytes(32).toString('hex');
  const proof = createHash('sha256').update(secret).digest('hex');
  const { data } = await request('challenge', { platform: 'android', proof });
  const callback = await request('callback?state=' + data.state + '&code=fixture');
  const ticket = new URL(callback.location).searchParams.get('ticket');
  const headers = bearer((await request('exchange', { ticket, secret })).data);
  for (const [name, input, key, patch] of [
    ['projects', { projectName: 'Sample', startDate: '2026-01-01', endDate: '2026-01-01' }, 'projectId', { status: 'Hold' }],
    ['users', { email: 'sample@example.org', mobile: '+10000000000' }, 'userId', { isActive: true }],
  ]) {
    const base = '/api/' + name;
    const created = await request(base, input, headers);
    assert.equal(created.status, 201);
    const id = created.data[key];
    const path = base + '/' + id;
    const list = await request(base + '?search=sample&page=1&limit=10', null, headers);
    assert.ok(list.data.items.some(row => row[key] === id));
    assert.equal((await request(path, null, headers)).data[key], id);
    const updated = await request(path, patch, headers, 'PUT');
    assert.partialDeepStrictEqual(updated.data, { ...input, ...patch, [key]: id });
    assert.deepEqual((await request(path, null, headers, 'DELETE')).data, { id, deleted: true });
  }
  const path = '/api/users/' + admin.userId;
  assert.equal((await request(path, null, headers)).data.googleSub, undefined);
  assert.equal((await request(path, { type: 'user' }, headers, 'PUT')).body.code, 'LAST_ADMIN');
  await repositories.users.update(admin.userId, { type: 'user' });
  assert.equal((await request('/api/users', null, headers)).status, 401);
});
