const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

process.env.GOOGLE_APPLICATION_CREDENTIALS = '';
const { createApp } = require('./adminApp');
const database = require('../database/connection');
const { DatabaseError } = require('../database/errors');
const { mockConnection } = require('./sheetsFixture');
const { fixture } = require('./repositoryFixture');
const { input, first, second, third, related, memory } = require('./projectFixture');

const path = '/api/projects';
const item = path + '/' + first.projectId;

async function api(t, repositories = memory()) {
  const server = createApp({ repositories }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  return async (method, endpoint, data) => {
    const response = await fetch(base + endpoint, {
      method,
      headers: data === undefined ? {} : { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    assert.match(response.headers.get('content-type'), /^application\/json/);
    const body = await response.json();
    assert.equal(body.success, response.ok);
    return { status: response.status, body };
  };
}

function assertFailure(response, status, code) {
  assert.equal(response.status, status);
  assert.equal(response.body.code, code);
  assert.ok(response.body.message);
  assert.equal(response.body.success, false);
  assert.equal(response.body.stack, undefined);
  if (code === 'VALIDATION_ERROR') assert.ok(response.body.errors.length > 0);
}

test('GET projects returns 200 with an empty page', async (t) => {
  const request = await api(t);
  assert.deepEqual(await request('GET', path), {
    status: 200,
    body: {
      success: true,
      message: 'Projects retrieved successfully',
      data: { items: [], pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 } },
    },
  });
});

test('GET projects returns 200 with all records sorted by name by default', async (t) => {
  const request = await api(t, memory([first, second]));
  const result = await request('GET', path);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data.items, [second, first]);
});

test('GET projects applies search, exact status, sort and pagination together', async (t) => {
  const other = { ...first, projectId: related.taskId, projectName: 'River', startDate: '2027-01-10' };
  const request = await api(t, memory([other, first, third, second]));
  const result = await request('GET', path + '?search=FoReSt&status=Hold&sortBy=startDate&sortOrder=desc&page=2&limit=1');
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data, {
    items: [first], pagination: { page: 2, limit: 1, totalItems: 2, totalPages: 2 },
  });
  const empty = await request('GET', path + '?status=In%20progress&limit=100');
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body.data, {
    items: [], pagination: { page: 1, limit: 100, totalItems: 0, totalPages: 0 },
  });
});

test('GET projects rejects invalid, repeated or unknown query parameters before reading', async (t) => {
  const repositories = memory();
  const read = t.mock.method(repositories.projects, 'getAll');
  const request = await api(t, repositories);
  for (const query of [
    'page=0', 'page=-1', 'page=1.1', 'page=1e2', 'page=9007199254740992',
    'limit=', 'limit=0', 'limit=101', 'limit=1&limit=2', 'limit=true', 'status=hold',
    'search=A&search=B', 'sortBy=projectId', 'sortOrder=descending', 'extra=1', '__proto__=test',
  ]) {
    assertFailure(await request('GET', path + '?' + query), 400, 'VALIDATION_ERROR');
  }
  assert.equal(read.mock.callCount(), 0);
});

test('GET by UUID returns 200 and the matching record', async (t) => {
  const request = await api(t, memory([second, first]));
  const result = await request('GET', item);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data, first);
});

for (const method of ['GET', 'PUT', 'DELETE']) {
  test(method + ' missing project returns 404', async (t) => {
    const request = await api(t);
    assertFailure(await request(method, item, method === 'PUT' ? input : undefined), 404, 'PROJECT_NOT_FOUND');
  });

  test(method + ' with invalid UUID returns 400 before lookup', async (t) => {
    const repositories = memory();
    const lookup = t.mock.method(repositories.projects, 'getById');
    const request = await api(t, repositories);
    const response = await request(method, path + '/123', method === 'PUT' ? input : undefined);
    assertFailure(response, 400, 'VALIDATION_ERROR');
    assert.equal(response.body.errors[0].field, 'id');
    assert.equal(lookup.mock.callCount(), 0);
  });
}

test('POST creates a project with a trimmed name, default status and generated UUID', async (t) => {
  const request = await api(t);
  const result = await request('POST', path, { ...input, projectName: '  Forest census ' });
  assert.equal(result.status, 201);
  const { projectId } = result.body.data;
  assert.match(projectId, /^[0-9a-f-]{36}$/);
  assert.deepEqual(result.body, {
    success: true, message: 'Project created successfully',
    data: { ...input, projectId, status: 'Yet to start' },
  });
  assert.deepEqual((await request('GET', path + '/' + projectId)).body.data, result.body.data);
});

test('POST accepts 150 trimmed characters, explicit status and same-day dates', async (t) => {
  const request = await api(t);
  const name = 'a'.repeat(150);
  const result = await request('POST', path, {
    ...input, projectName: ' ' + name + ' ', status: 'Completed', endDate: input.startDate,
  });
  assert.equal(result.status, 201);
  assert.equal(result.body.data.projectName, name);
  assert.equal(result.body.data.status, 'Completed');
});

for (const [reason, data] of [
  ['missing body', undefined],
  ['missing fields', {}],
  ['missing name', { startDate: input.startDate, endDate: input.endDate }],
  ['missing start', { projectName: 'Test', endDate: input.endDate }],
  ['missing end', { projectName: 'Test', startDate: input.startDate }],
  ['blank name', { ...input, projectName: '   ' }],
  ['name too long', { ...input, projectName: 'x'.repeat(151) }],
  ['non-string name', { ...input, projectName: 42 }],
  ['invalid status', { ...input, status: 'private-input' }],
  ['invalid date format', { ...input, startDate: '01/01/2027' }],
  ['timestamp', { ...input, endDate: '2027-02-01T00:00:00Z' }],
  ['invalid calendar date', { ...input, endDate: '2027-02-29' }],
  ['reversed dates', { ...input, endDate: '2026-01-01' }],
  ['caller provided projectId', first],
  ['unknown key', { ...input, 'private-input': 'private-input' }],
  ['array body', [input]],
]) {
  test('POST rejects ' + reason + ' with 400 and no write', async (t) => {
    const repositories = memory();
    const request = await api(t, repositories);
    const result = await request('POST', path, data);
    assertFailure(result, 400, 'VALIDATION_ERROR');
    assert.doesNotMatch(JSON.stringify(result.body), /private-input/);
    assert.equal(await repositories.projects.count(), 0);
  });
}

test('PUT supports partial updates and retains omitted fields without applying create defaults', async (t) => {
  const request = await api(t, memory([first]));
  const result = await request('PUT', item, { projectName: '  Survey  ' });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data, { ...first, projectName: 'Survey' });
  assert.deepEqual((await request('GET', item)).body.data, result.body.data);
});

for (const [reason, patch] of [
  ['empty patch', {}],
  ['ID reassignment', { projectId: second.projectId, status: 'Completed' }],
  ['unknown field', { extra: 1 }],
  ['blank name', { projectName: '  ' }],
  ['invalid status', { status: 'Done' }],
  ['invalid date', { endDate: '2027-04-31' }],
  ['invalid merged interval', { startDate: '2027-02-01' }],
]) {
  test('PUT rejects ' + reason + ' with 400 and keeps the original row', async (t) => {
    const repositories = memory([first]);
    const request = await api(t, repositories);
    assertFailure(await request('PUT', item, patch), 400, 'VALIDATION_ERROR');
    assert.deepEqual(await repositories.projects.getAll(), [first]);
  });
}

test('DELETE without related tasks returns 200 and removes only the requested project', async (t) => {
  const repositories = memory([first, second]);
  const request = await api(t, repositories);
  const result = await request('DELETE', item);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data, { id: first.projectId, deleted: true });
  assert.deepEqual(await repositories.projects.getAll(), [second]);
});

test('DELETE with related tasks returns 409 and preserves both records', async (t) => {
  const repositories = memory([first], [related]);
  const task = await repositories.tasks.getAll();
  const request = await api(t, repositories);
  assertFailure(await request('DELETE', item), 409, 'PROJECT_HAS_TASKS');
  assert.deepEqual(await repositories.projects.getAll(), [first]);
  assert.deepEqual(await repositories.tasks.getAll(), task);
});

test('project routes exercise the real repository factory on offline tabs and skip reference rows', async (t) => {
  const offline = fixture({ rows: { tasks: [['', '', '', '', '', '', 'Weekly', 'Hold']] } });
  const before = structuredClone(offline.tabs);
  const request = await api(t, offline.repositories);
  const result = await request('POST', path, input);
  assert.equal(result.status, 201);
  const url = path + '/' + result.body.data.projectId;
  assert.equal((await request('GET', path)).body.data.pagination.totalItems, 1);
  assert.equal((await request('PUT', url, { status: 'In progress' })).status, 200);
  assert.equal((await request('GET', url)).body.data.status, 'In progress');
  assert.equal((await request('DELETE', url)).status, 200);
  assert.deepEqual(offline.writes.map((write) => write.operation), ['append', 'update', 'delete']);
  assert.deepEqual(offline.tabs, before);
});

test('readonly repositories reject POST, PUT and DELETE with 403 and make no writes', async (t) => {
  t.mock.method(console, 'error', () => {});
  const offline = fixture({
    accessMode: 'readonly',
    rows: { projects: [[first.projectId, first.projectName, first.status, first.startDate, first.endDate]] },
  });
  const request = await api(t, offline.repositories);
  assertFailure(await request('POST', path, input), 403, 'DATABASE_READ_ONLY');
  assertFailure(await request('PUT', item, input), 403, 'DATABASE_READ_ONLY');
  assertFailure(await request('DELETE', item), 403, 'DATABASE_READ_ONLY');
  assert.equal(offline.writes.length, 0);
});

for (const [code, status, publicCode = code] of [
  ['PERMISSION_DENIED', 403],
  ['DATABASE_UNAVAILABLE', 503],
  ['MISSING_CREDENTIALS', 503, 'DATABASE_UNAVAILABLE'],
  ['RATE_LIMIT_EXCEEDED', 503],
  ['SCHEMA_MISMATCH', 503],
  ['DUPLICATE_PRIMARY_ID', 500],
  ['INVALID_RECORD', 500],
]) {
  test('database error ' + code + ' produces a safe HTTP ' + status, async (t) => {
    const logger = t.mock.method(console, 'error', () => {});
    const repositories = memory();
    t.mock.method(repositories.projects, 'getAll', async () => {
      const error = new DatabaseError(code);
      error.response = { data: 'private-provider-response' };
      error.stack = 'private-stack';
      throw error;
    });
    const request = await api(t, repositories);
    const result = await request('GET', path);
    assertFailure(result, status, publicCode);
    assert.deepEqual(Object.keys(result.body).sort(), ['code', 'message', 'success']);
    assert.doesNotMatch(JSON.stringify([result.body, logger.mock.calls]), /private-/);
  });
}

test('lost append response tells the client to verify state and never replays the write', async (t) => {
  const logger = t.mock.method(console, 'error', () => {});
  const offline = fixture();
  const append = offline.spreadsheets.values.append;
  offline.spreadsheets.values.append = async (...args) => {
    await append(...args);
    throw Object.assign(new Error('private-provider-error'), { code: 'ETIMEDOUT' });
  };
  const request = await api(t, offline.repositories);
  const result = await request('POST', path, input);
  assertFailure(result, 500, 'AMBIGUOUS_WRITE_RESULT');
  assert.match(result.body.message, /verify.*before retrying/i);
  assert.equal(offline.writes.length, 1);
  assert.equal(offline.tabs.projects.length, 2);
  assert.doesNotMatch(JSON.stringify([result.body, logger.mock.calls]), /private-provider|Forest census/);
});

test('health routes and the unknown-route response are unchanged with project routes mounted', async (t) => {
  const { connection } = mockConnection();
  t.mock.method(database, 'checkConnection', connection.checkConnection);
  const request = await api(t);
  const health = await request('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.deepEqual(health.body, { success: true, message: 'wildTasks backend is running' });
  const db = await request('GET', '/api/health/database');
  assert.equal(db.status, 200);
  assert.equal(db.body.data.schemaValid, true);
  assert.deepEqual(await request('GET', '/api/unknown-route'), {
    status: 404, body: { success: false, message: 'Route not found' },
  });
});

test('unsupported query parameters cannot trigger a project write', async (t) => {
  const repositories = memory([first]);
  const request = await api(t, repositories);
  assertFailure(await request('POST', path + '?extra=true', input), 400, 'VALIDATION_ERROR');
  assertFailure(await request('PUT', item + '?extra=true', input), 400, 'VALIDATION_ERROR');
  assertFailure(await request('DELETE', item + '?force=true'), 400, 'VALIDATION_ERROR');
  assert.deepEqual(await repositories.projects.getAll(), [first]);
});

test('startup and application health do not resolve injected repositories', async (t) => {
  const stores = memory();
  let resolutions = 0;
  const request = await api(t, {
    get projects() { resolutions++; return stores.projects; },
    tasks: stores.tasks,
  });
  assert.equal((await request('GET', '/api/health')).status, 200);
  assert.equal(resolutions, 0);
  assert.equal((await request('GET', path)).status, 200);
  assert.equal((await request('GET', path)).status, 200);
  assert.equal(resolutions, 1);
});
