const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { createClientProvider } = require('../database/config/googleSheets');
const { readWithRetry, repositoryError, writeOnce } = require('../database/utils/sheetRequests');
const { run } = require('../scripts/checkRepositories');
const { fixture } = require('./repositoryFixture');

test('environment defaults to readonly, enables readwrite explicitly and rejects unsupported modes', () => {
  const source = `
    const dotenv = require('dotenv');
    dotenv.config = () => {};
    const env = require('./config/env');
    process.stdout.write(env.GOOGLE_SHEETS_ACCESS_MODE);
  `;
  for (const mode of [undefined, 'readonly', 'readwrite', 'other']) {
    const env = { ...process.env, GOOGLE_APPLICATION_CREDENTIALS: '' };
    delete env.GOOGLE_SHEETS_ACCESS_MODE;
    if (mode) env.GOOGLE_SHEETS_ACCESS_MODE = mode;
    const result = spawnSync(process.execPath, ['-e', source], {
      cwd: path.resolve(__dirname, '..'), env, encoding: 'utf8',
    });
    if (mode === 'other') {
      assert.notEqual(result.status, 0);
    } else {
      assert.equal(result.status, 0);
      assert.equal(result.stdout, mode ?? 'readonly');
    }
  }
});

test('each provider caches only its own scope and never signs a request in this test', async () => {
  const { google } = require('googleapis');
  const base = 'https://www.googleapis.com/auth/spreadsheets';
  const scopes = [];
  const sdk = {
    auth: google.auth,
    sheets({ auth }) {
      scopes.push(auth.scopes);
      return {};
    },
  };
  for (const accessMode of ['readwrite', 'readonly']) {
    const getClient = createClientProvider({ google: sdk, accessMode, loadAccount: async () => ({}) });
    const [one, two] = await Promise.all([getClient(), getClient()]);
    assert.equal(one, two);
  }
  assert.deepEqual(scopes, [[base], [base + '.readonly']]);
});

test('transient reads use two bounded exponential delays and no SDK retries', async () => {
  const delays = [];
  let tries = 0;
  const result = await readWithRetry(async ({ retry }) => {
    assert.equal(retry, false);
    if (++tries === 1) throw { response: { status: 429 } };
    if (tries === 2) throw { code: 'ECONNRESET' };
    return 'success';
  }, async (delay) => delays.push(delay));
  assert.equal(result, 'success');
  assert.equal(tries, 3);
  assert.equal(delays.length, 2);
  assert.ok(delays[0] >= 250 && delays[0] < 350);
  assert.ok(delays[1] >= 500 && delays[1] < 600);
});

test('unavailable and rate-limited reads stop after three attempts, denial fails immediately', async () => {
  for (const [status, code, expected] of [
    [503, 'DATABASE_UNAVAILABLE', 3],
    [429, 'RATE_LIMIT_EXCEEDED', 3],
    [403, 'PERMISSION_DENIED', 1],
  ]) {
    let calls = 0;
    const request = async () => {
      calls++;
      throw { response: { status }, message: 'secret details' };
    };
    const operation = readWithRetry(request, async () => {}).catch((error) => {
      throw repositoryError(error);
    });
    await assert.rejects(operation, (error) => {
      assert.equal(error.code, code);
      assert.doesNotMatch(JSON.stringify(error) + error.message, /secret details/);
      return true;
    });
    assert.equal(calls, expected);
  }
});

test('metadata, header and data reads independently recover from a transient provider failure', async () => {
  const { repositories, spreadsheets } = fixture();
  for (const [target, method] of [
    [spreadsheets, 'get'], [spreadsheets.values, 'batchGet'], [spreadsheets.values, 'get'],
  ]) {
    const original = target[method];
    let first = true;
    target[method] = async (...args) => {
      if (first) {
        first = false;
        throw { response: { status: 503 } };
      }
      return original(...args);
    };
  }
  assert.deepEqual(await repositories.projects.getAll(), []);
});

test('write errors distinguish denial, rate limits and uncertain results without retries', async () => {
  for (const [status, code] of [[403, 'PERMISSION_DENIED'], [429, 'RATE_LIMIT_EXCEEDED'], [503, 'AMBIGUOUS_WRITE_RESULT']]) {
    let attempts = 0;
    await assert.rejects(writeOnce(async ({ retry }) => {
      attempts++;
      assert.equal(retry, false);
      throw { response: { status } };
    }, 'never-print-this'), (error) => {
      assert.equal(error.code, code);
      assert.doesNotMatch(JSON.stringify(error), /never-print-this/);
      return true;
    });
    assert.equal(attempts, 1);
  }
});

test('verification prints only aggregate counts, excludes references and performs no writes', async () => {
  const rows = {
    projects: [['p', 'private-project']],
    tasks: [['', '', '', '', '', '', 'Daily'], ['t', 'private-task']],
    users: [['', '', '', 'admin'], ['u', 'private@example.test', '00123456', 'user']],
    log: [['l', 'private-div', '', '', '', 'private-village']],
  };
  const { repositories, tabs, writes } = fixture({ rows });
  const before = structuredClone(tabs);
  const lines = [];
  const output = { log: (line) => lines.push(line), error: (line) => lines.push(line) };
  assert.equal(await run(repositories, output), 0);
  assert.equal(lines.length, 4);
  for (const line of lines) assert.match(line, /: 1 records?\. No blank IDs returned\./);
  assert.doesNotMatch(lines.join(' '), /private|00123456|Daily|admin/);
  assert.deepEqual(tabs, before);
  assert.equal(writes.length, 0);
});

test('verification flags blank IDs and masks failures', async () => {
  const { repositories } = fixture({ accessMode: 'readonly' });
  repositories.tasks.getAll = async () => [{ taskId: ' ' }];
  repositories.tasks.count = async () => 1;
  repositories.users.getAll = async () => { throw new Error('private-message'); };
  const lines = [];
  assert.equal(await run(repositories, { log() {}, error: (line) => lines.push(line) }), 1);
  assert.equal(lines.length, 2);
  assert.match(lines[0], /blank primary ID/);
  assert.match(lines[1], /NOT VERIFIED/);
  assert.doesNotMatch(lines.join(' '), /private-message/);
});

test('verification CLI safely exits 1 without credentials even in a readwrite shell', () => {
  const result = spawnSync(process.execPath, [path.resolve(__dirname, '../scripts/checkRepositories.js')], {
    env: { ...process.env, GOOGLE_APPLICATION_CREDENTIALS: '', SPREADSHEET_ID: 'offline-test', GOOGLE_SHEETS_ACCESS_MODE: 'readwrite' },
    encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr.match(/MISSING_CREDENTIALS/g).length, 4);
  assert.doesNotMatch(result.stderr, /offline-test|credentials\.json|Error:|backend[\\/]/);
});

test('real Sheets SDK constructs only the intended write requests on an offline transport', async () => {
  const { google } = require('googleapis');
  const { createRepositories } = require('../database/repositories');
  const { headers } = require('./sheetsFixture');
  const writes = [];
  // Provide the entire transport. No OAuth credentials, network or live IDs.
  const client = google.sheets({
    version: 'v4',
    auth: {
      async request(options) {
        if (options.method === 'GET') {
          const values = options.params.valueRenderOption === 'FORMULA'
            ? [['key']]
            : [headers.projects, [], ['key']];
          return { data: { values } };
        }
        writes.push(options);
        return { data: {} };
      },
    },
  });
  const connection = {
    async validateSheetSchema(sheetName) {
      return { sheetName, sheetId: 0, schemaValid: true, actualHeaders: headers.projects };
    },
  };
  const { projects } = createRepositories({ client, spreadsheetId: 'offline-test', connection, accessMode: 'readwrite' });
  await projects.create({ projectName: 'created' });
  await projects.update('key', { status: 'Hold' });
  await projects.delete('key');
  assert.equal(writes.length, 3);
  assert.ok(writes.every((request) => request.method === 'POST' && request.retry === false));
  const [append, patch, remove] = writes;
  assert.match(decodeURIComponent(new URL(append.url).pathname), /projects'!A1:E:append$/);
  assert.equal(append.params.valueInputOption, 'RAW');
  assert.equal(append.params.insertDataOption, 'INSERT_ROWS');
  assert.equal(patch.data.valueInputOption, 'RAW');
  assert.deepEqual(patch.data.data, [{ range: "'projects'!C3", values: [['Hold']] }]);
  assert.deepEqual(remove.data.requests[0].deleteDimension.range, {
    sheetId: 0, dimension: 'ROWS', startIndex: 2, endIndex: 3,
  });
});
