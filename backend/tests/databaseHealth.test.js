const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

// Disable local credentials in this isolated test process, even if a key exists.
process.env.GOOGLE_APPLICATION_CREDENTIALS = '';
process.env.NODE_ENV = 'development';
const app = require('./adminApp').createApp();
const database = require('../database/connection');
const { mockConnection } = require('./sheetsFixture');

let server;
let url;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = `http://127.0.0.1:${server.address().port}/api/health`;
});

after(() => server.close());

test('database health returns the public summary only when all four schemas match', async (t) => {
  const { connection } = mockConnection();
  t.mock.method(database, 'checkConnection', connection.checkConnection);
  const response = await fetch(`${url}/database`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), {
    success: true,
    message: 'Google Sheets database connected successfully',
    data: {
      provider: 'google-sheets',
      connected: true,
      schemaValid: true,
      sheets: ['projects', 'tasks', 'users', 'log'].map((name) => ({ name, schemaValid: true })),
    },
  });
});

test('schema mismatch returns 503 while retaining connectivity and hiding header values', async (t) => {
  const { connection } = mockConnection({ ids: { users: 77 }, rows: { users: ['private-cell'] } });
  t.mock.method(database, 'checkConnection', connection.checkConnection);
  const logger = t.mock.method(console, 'error', () => {});
  const response = await fetch(`${url}/database`);
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.success, false);
  assert.equal(body.data.connected, true);
  assert.equal(body.data.schemaValid, false);
  assert.equal(body.data.sheets.length, 4);
  assert.ok(body.data.sheets.every((sheet) => !sheet.schemaValid));
  assert.doesNotMatch(JSON.stringify([body, logger.mock.calls]), /private-cell/);
});

test('missing credentials return a controlled 503 without affecting application health', async (t) => {
  const connection = database.createConnection({ spreadsheetId: 'offline-test' });
  t.mock.method(database, 'checkConnection', connection.checkConnection);
  const logger = t.mock.method(console, 'error', () => {});
  const response = await fetch(`${url}/database`);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    success: false,
    message: 'Google Sheets database unavailable',
    data: { provider: 'google-sheets', connected: false, schemaValid: false, sheets: [] },
  });
  assert.match(logger.mock.calls[0].arguments[0], /MISSING_CREDENTIALS/);

  const health = await fetch(url);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { success: true, message: 'wildTasks backend is running' });
  assert.equal(database.checkConnection.mock.callCount(), 1);
});

test('permission errors are actionable locally and raw SDK details never escape', async (t) => {
  const { connection, client } = mockConnection();
  client.spreadsheets.values.batchGet = async () => {
    const error = new Error('private-details');
    error.response = { status: 403, data: { error: { message: 'private-details' } } };
    error.config = { headers: { Authorization: 'private-details' } };
    throw error;
  };
  t.mock.method(database, 'checkConnection', connection.checkConnection);
  const logger = t.mock.method(console, 'error', () => {});
  const response = await fetch(`${url}/database`);
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.equal(body.data.connected, false);
  assert.match(logger.mock.calls[0].arguments[0], /Viewer/);
  assert.doesNotMatch(JSON.stringify([body, logger.mock.calls]), /private-details|Authorization/);
});
