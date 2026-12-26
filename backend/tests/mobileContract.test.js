const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { resolve } = require('node:path');
const { config, setup } = require('./authFixture');
const { privateAddress, healthOnly } = require('../scripts/mobileHealth');

function startup(overrides, source = "require('./config/env')") {
  const { GOOGLE_CLIENT_ID, SESSION_SECRET } = config();
  return spawnSync(process.execPath, ['-e', source], {
    cwd: resolve(__dirname, '..'), encoding: 'utf8',
    env: { NODE_ENV: 'staging', FRONTEND_URL: 'https://web.example.org', GOOGLE_CLIENT_ID, SESSION_SECRET,
      STAGING_SPREADSHEET_ID: 'isolated-fixture', STAGING_GOOGLE_APPLICATION_CREDENTIALS: resolve('fixture'),
      ...overrides },
  });
}

test('staging uses dedicated settings and test strips ambient storage', () => {
  assert.equal(startup({}, "const e=require('./config/env'); if(e.SPREADSHEET_ID!=='isolated-fixture'||e.GOOGLE_SHEETS_ACCESS_MODE!=='readonly') process.exit(1)").status, 0);
  assert.equal(startup({ NODE_ENV: 'test', GOOGLE_APPLICATION_CREDENTIALS: 'ambient', SPREADSHEET_ID: 'ambient' },
    "const e=require('./config/env'); if(e.SPREADSHEET_ID||e.GOOGLE_APPLICATION_CREDENTIALS) process.exit(1)").status, 0);
});

for (const [key, value] of Object.entries({
  FRONTEND_URL: 'http://localhost:5173', SESSION_SECRET: 'private-marker', GOOGLE_CLIENT_ID: '',
  STAGING_SPREADSHEET_ID: '', STAGING_GOOGLE_APPLICATION_CREDENTIALS: '', SPREADSHEET_ID: 'private-marker',
  GOOGLE_APPLICATION_CREDENTIALS: 'private-marker', GOOGLE_SHEETS_ACCESS_MODE: 'readwrite', NODE_ENV: 'prod',
})) test('invalid staging setting fails safely for ' + key, () => {
  const result = startup({ [key]: value });
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(result.stderr, /private-marker/);
});

test('production stays closed even with browser configuration', async t => {
  assert.match(startup({ NODE_ENV: 'production' }).stderr, /Production blocked/);
  assert.match(startup({ NODE_ENV: 'production', SESSION_SECRET: '' }).stderr, /SESSION_SECRET/);
  const { request } = await setup(t, { config: { ...config(), NODE_ENV: 'production' } });
  assert.equal((await request('tasks')).status, 503);
});

test('staging refuses plaintext startup and missing identity', async t => {
  assert.match(startup({}, "require('./server')").stderr, /TLS_CERT_FILE/);
  const { request } = await setup(t, { config: { ...config(), NODE_ENV: 'staging', GOOGLE_CLIENT_ID: '' } });
  assert.equal((await request('auth/me')).status, 503);
});

test('every protected resource denies anonymous reads and writes before storage', async t => {
  const { request } = await setup(t);
  const id = '00000000-0000-4000-8000-000000000001';
  for (const resource of ['projects', 'tasks', 'logs', 'users']) {
    for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
      const path = ['PUT', 'DELETE'].includes(method) ? resource + '/' + id : resource;
      const response = await request(path, method);
      assert.equal(response.status, 401);
      assert.equal(response.body.code, 'AUTH_REQUIRED');
    }
  }
  const denied = await request('health/database');
  assert.equal(denied.status, 401);
  assert.equal(denied.body.data, undefined);
  const large = await request('auth/google', 'POST', { credential: 'x'.repeat(102400) });
  assert.equal(large.status, 413);
  assert.ok(JSON.stringify(large.body).length < 100);
});

test('LAN health listener restricts source and destination and reconstructs public response', async t => {
  for (const ip of ['0.0.0.0', '8.8.8.8', 'localhost', '172.32.0.1', '10.300.0.1']) assert.equal(privateAddress(ip), false);
  const message = 'wildTasks backend is running';
  const probe = t.mock.method(global, 'fetch', async () => Response.json({ success: true, message, data: 'private' }));
  async function send(url, method = 'GET', remoteAddress = '192.168.0.2') {
    const res = { status: 200, setHeader() {}, writeHead(code) { this.status = code; return this; },
      end(body) { this.body = body; } };
    await healthOnly({ socket: { remoteAddress }, url, method }, res);
    return res;
  }
  for (const args of [['/api/users'], ['/api/health/database'], ['/api/health', 'POST'], ['/api/health', 'GET', '8.8.8.8']]) {
    assert.equal((await send(...args)).status, 404);
  }
  assert.equal(probe.mock.callCount(), 0);
  assert.deepEqual(JSON.parse((await send('/api/health')).body), { success: true, message });
  probe.mock.mockImplementation(async () => { throw Error('private'); });
  assert.equal((await send('/api/health')).status, 503);
});
