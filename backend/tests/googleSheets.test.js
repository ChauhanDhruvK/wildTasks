const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createClientProvider } = require('../database/config/googleSheets');
const { createConnection } = require('../database/connection');
const { DatabaseError, toDatabaseError } = require('../database/errors');

test('relative key locations resolve from the backend regardless of the working directory', () => {
  const backend = path.resolve(__dirname, '..');
  const config = path.join(backend, 'config', 'env.js');
  const child = spawnSync(process.execPath, [
    '-e', 'process.stdout.write(require(process.argv[1]).GOOGLE_APPLICATION_CREDENTIALS)', config,
  ], {
    cwd: path.dirname(backend),
    env: { ...process.env, GOOGLE_APPLICATION_CREDENTIALS: './credentials.json' },
    encoding: 'utf8',
  });
  assert.equal(child.status, 0);
  assert.equal(child.stdout, path.join(backend, 'credentials.json'));
});

test('invalid or missing spreadsheet ID fails before client initialization', async () => {
  const getClient = assert.fail;
  for (const spreadsheetId of ['', '0', '578094871', 'your_spreadsheet_id_here', 'a/b', 'https://docs.google.com/', 'a b']) {
    const connection = createConnection({ spreadsheetId, getClient });
    await assert.rejects(connection.checkConnection(), { code: 'INVALID_SPREADSHEET_ID' });
  }
});

test('absent or invalid service account files fail safely without contacting Google', async () => {
  for (const [credentialsPath, code] of [
    ['', 'MISSING_CREDENTIALS'],
    [path.join(__filename, 'not-a-file'), 'MISSING_CREDENTIALS'],
    [__filename, 'INVALID_CREDENTIALS'],
    [path.join(__dirname, '..', 'package.json'), 'INVALID_CREDENTIALS'],
  ]) {
    const getClient = createClientProvider({ credentialsPath });
    await assert.rejects(getClient(), (error) => {
      assert.ok(error instanceof DatabaseError);
      assert.equal(error.code, code);
      assert.ok(!error.message.includes(__dirname));
      return true;
    });
  }
});

test('client is lazy, retries failed initialization and reuses a read-only v4 client', async () => {
  const scope = ['https://www.googleapis.com/auth/spreadsheets.readonly'];
  let loads = 0;
  let initialized = 0;
  const sdkClient = {};
  const google = {
    auth: {
      JWT: class {
        constructor(options) {
          assert.deepEqual(options.scopes, scope);
        }
      },
      GoogleAuth: class {
        constructor({ authClient, scopes }) {
          assert.ok(authClient instanceof google.auth.JWT);
          assert.deepEqual(scopes, scope);
          this.client = authClient;
        }

        async getClient() {
          return this.client;
        }
      },
    },
    sheets({ version, auth }) {
      initialized++;
      assert.equal(version, 'v4');
      assert.ok(auth instanceof google.auth.JWT);
      return sdkClient;
    },
  };

  const getClient = createClientProvider({
    google,
    accessMode: 'readonly',
    loadAccount: async () => {
      if (++loads === 1) throw new DatabaseError('MISSING_CREDENTIALS');
      return {};
    },
  });
  assert.equal(loads, 0);
  await assert.rejects(getClient(), { code: 'MISSING_CREDENTIALS' });
  const clients = await Promise.all([getClient(), getClient()]);
  for (const client of [...clients, await getClient()]) assert.equal(client, sdkClient);
  assert.equal(loads, 2);
  assert.equal(initialized, 1);
});

test('provider failures become actionable errors without retaining request or response details', () => {
  const failures = [
    [{ status: 401 }, 'INVALID_CREDENTIALS'],
    [{ status: 400, data: { error: 'invalid_grant' } }, 'INVALID_CREDENTIALS'],
    [{ status: 403, data: { error: { details: [{ reason: 'SERVICE_DISABLED' }] } } }, 'API_DISABLED'],
    [{ status: 403 }, 'PERMISSION_DENIED'],
    [{ status: 404 }, 'NOT_FOUND'],
    [{ status: 429 }, 'RATE_LIMITED'],
    [{ status: 403, data: { error: { errors: [{ reason: 'rateLimitExceeded' }] } } }, 'RATE_LIMITED'],
    [{ status: 503 }, 'UNAVAILABLE'],
  ];

  for (const [response, code] of failures) {
    const error = toDatabaseError({ response, message: 'sensitive detail', config: { url: 'sensitive detail' } });
    assert.ok(error instanceof DatabaseError);
    assert.equal(error.code, code);
    assert.doesNotMatch(error.message + JSON.stringify(error), /sensitive detail/);
    assert.equal(error.cause, undefined);
  }
  assert.equal(toDatabaseError({ code: 'ENOTFOUND' }).code, 'NETWORK_ERROR');
  assert.equal(toDatabaseError({ code: 'ETIMEDOUT' }).code, 'NETWORK_ERROR');
});

test('installed SDK prepares only read-only v4 GETs with the JWT transport intercepted', async (t) => {
  const { google } = require('googleapis');
  const { headers } = require('./sheetsFixture');
  const requests = [];

  // Intercept before token acquisition. No account, signing or network is involved.
  t.mock.method(google.auth.JWT.prototype, 'request', async function (options) {
    requests.push({
      method: options.method,
      path: new URL(options.url).pathname,
      scopes: this.scopes,
      ranges: options.params.ranges,
    });
    if (options.params.ranges) {
      return { data: { valueRanges: Object.values(headers).map((row) => ({ values: [row] })) } };
    }
    const sheets = Object.keys(headers).map((title, sheetId) => ({ properties: { title, sheetId } }));
    return { data: { properties: { title: 'wildTasks' }, sheets } };
  });

  const getClient = createClientProvider({ accessMode: 'readonly', loadAccount: async () => ({}) });
  const connection = createConnection({ spreadsheetId: 'offline-test', getClient });
  assert.equal((await connection.checkConnection()).schemaValid, true);
  const scopes = ['https://www.googleapis.com/auth/spreadsheets.readonly'];
  assert.deepEqual(requests, [
    { method: 'GET', path: '/v4/spreadsheets/offline-test', scopes, ranges: undefined },
    {
      method: 'GET',
      path: '/v4/spreadsheets/offline-test/values:batchGet',
      scopes,
      ranges: ["'projects'!1:1", "'tasks'!1:1", "'users'!1:1", "'log'!1:1"],
    },
  ]);
});

test('CLI exits 1 and names all unverified sheets without printing invalid input or paths', () => {
  const script = path.join(__dirname, '..', 'scripts', 'checkDatabase.js');
  for (const [id, code] of [
    ['bad/input', 'INVALID_SPREADSHEET_ID'],
    ['offline-test', 'INVALID_CREDENTIALS'],
  ]) {
    const processResult = spawnSync(process.execPath, [script], {
      env: { ...process.env, SPREADSHEET_ID: id, GOOGLE_APPLICATION_CREDENTIALS: __filename },
      encoding: 'utf8',
    });
    assert.equal(processResult.status, 1);
    assert.ok(processResult.stderr.includes(code));
    assert.equal(processResult.stderr.match(/NOT VERIFIED/g).length, 4);
    assert.equal(processResult.stdout, '');
    assert.ok(!processResult.stderr.includes(__filename));
    assert.ok(!processResult.stderr.includes(id));
  }
});
