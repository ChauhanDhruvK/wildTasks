const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const app = require('../app');
const { FRONTEND_URL } = require('../config/env');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

test('health returns the expected response, CORS origin and Helmet headers', async () => {
  const response = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: FRONTEND_URL },
  });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    message: 'wildTasks backend is running',
  });
  assert.equal(response.headers.get('access-control-allow-origin'), FRONTEND_URL);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
});

test('other origins receive no CORS permission', async () => {
  const response = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'https://example.invalid' },
  });
  assert.equal(response.headers.get('access-control-allow-origin'), null);
});

test('unknown paths return a JSON 404', async () => {
  const response = await fetch(`${baseUrl}/missing`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { success: false, message: 'Route not found' });
});

test('malformed request bodies receive a safe JSON error', async () => {
  const response = await fetch(`${baseUrl}/api/health`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{',
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { success: false, message: 'Invalid JSON' });
});
