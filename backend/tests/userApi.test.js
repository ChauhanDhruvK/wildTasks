const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

process.env.GOOGLE_APPLICATION_CREDENTIALS = '';
const { createApp } = require('./adminApp');
const { DatabaseError } = require('../database/errors');
const database = require('../database/connection');
const { fixture } = require('./repositoryFixture');
const { mockConnection } = require('./sheetsFixture');
const { input, first, second, third, assigned, memory } = require('./userFixture');
const projects = require('./projectFixture');

const path = '/api/users';
const item = path + '/' + first.userId;

async function api(t, repositories = memory()) {
  const server = createApp({ repositories }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;

  return async (method, endpoint, data) => {
    const response = await fetch(base + endpoint, {
      method,
      headers: data === undefined ? {} : { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    assert.match(response.headers.get('content-type'), /^application\/json/);
    if (endpoint.startsWith(path)) assert.equal(response.headers.get('cache-control'), 'no-store');
    const body = await response.json();
    assert.equal(body.success, response.ok);
    return { status: response.status, body };
  };
}

function assertFailure({ status, body }, expected, code) {
  assert.equal(status, expected);
  assert.equal(body.success, false);
  assert.equal(body.code, code);
  assert.ok(body.message);
  assert.equal(body.data, undefined);
  assert.equal(body.stack, undefined);
  if (code === 'VALIDATION_ERROR') assert.ok(body.errors.length);
  assert.doesNotMatch(JSON.stringify(body), /private-|@example\.|9876543210/);
}

test('GET users returns an empty page with HTTP 200', async (t) => {
  const request = await api(t);
  assert.deepEqual(await request('GET', path), {
    status: 200,
    body: {
      success: true, message: 'Users retrieved successfully',
      data: { items: [], pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 } },
    },
  });
});

test('GET users uses email order by default and returns matching totals', async (t) => {
  const request = await api(t, memory([first, second]));
  const result = await request('GET', path);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data.items, [second, first]);
  assert.equal(result.body.data.pagination.totalItems, 2);
});

test('GET filters by email and type before descending sort and pagination', async (t) => {
  const other = { ...first, userId: assigned.taskId, email: 'a@other.org' };
  const request = await api(t, memory([first, second, third, other]));
  const response = await request('GET', path + '?type=admin&search=EXAMPLE&sortBy=email&sortOrder=desc&page=2&limit=1');
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data, {
    items: [third], pagination: { page: 2, limit: 1, totalItems: 2, totalPages: 2 },
  });
  const empty = await request('GET', path + '?search=missing&limit=100');
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body.data, {
    items: [], pagination: { page: 1, limit: 100, totalItems: 0, totalPages: 0 },
  });
});

test('GET mobile search supports partial digits and a URL-encoded plus', async (t) => {
  const request = await api(t, memory([first, second]));
  for (const term of ['%2B1202', '5550']) {
    const result = await request('GET', path + '?search=' + term);
    assert.deepEqual(result.body.data.items, [second]);
  }
});

test('GET rejects unknown, malformed and repeated parameters before scanning users', async (t) => {
  const stores = memory();
  const read = t.mock.method(stores.users, 'getAll');
  const request = await api(t, stores);
  for (const query of [
    'unknown=private-key', 'status=Hold', 'type=Admin', 'type=', 'sortBy=userId', 'sortOrder=ascending',
    'page=0', 'page=-2', 'page=1.5', 'page=1e2', 'page=9007199254740992', 'limit=', 'limit=0',
    'limit=101', 'limit=true', 'limit=1&limit=2', 'type=user&type=admin', 'page=1&page=2',
    'sortBy=email&sortBy=type', 'sortOrder=asc&sortOrder=asc', 'search=one&search=two', 'search[]=test',
  ]) {
    assertFailure(await request('GET', path + '?' + query), 400, 'VALIDATION_ERROR');
  }
  assert.equal(read.mock.callCount(), 0);
});

test('GET by UUID returns only the requested user', async (t) => {
  const request = await api(t, memory([first, second]));
  assert.deepEqual(await request('GET', item), {
    status: 200, body: { success: true, message: 'User retrieved successfully', data: first },
  });
});

for (const method of ['GET', 'PUT', 'DELETE']) {
  const data = method === 'PUT' ? { mobile: '9123456789' } : undefined;
  test(method + ' rejects an invalid UUID before user lookup', async (t) => {
    const stores = memory();
    const lookup = t.mock.method(stores.users, 'getById');
    const request = await api(t, stores);
    assertFailure(await request(method, path + '/bad-id', data), 400, 'VALIDATION_ERROR');
    assert.equal(lookup.mock.callCount(), 0);
  });

  test(method + ' returns 404 when the user does not exist', async (t) => {
    const request = await api(t);
    assertFailure(await request(method, item, data), 404, 'USER_NOT_FOUND');
  });
}

test('POST returns 201 with a generated UUID, normalized email and default user type', async (t) => {
  const request = await api(t);
  const response = await request('POST', path, { email: ' Test.User@Example.COM ', mobile: ' 9876543210 ' });
  const userId = response.body.data.userId;
  assert.deepEqual(response, {
    status: 201, body: { success: true, message: 'User created successfully', data: { ...input, userId, type: 'user', isActive: false } },
  });
  const lookup = await request('GET', path + '/' + userId);
  assert.equal(lookup.status, 200);
  assert.deepEqual(lookup.body.data, response.body.data);
});

test('POST permits an inactive administrator with a plus-prefixed mobile string', async (t) => {
  const request = await api(t);
  const result = await request('POST', path, { ...input, type: 'admin', mobile: ' +0012345678 ' });
  assert.equal(result.status, 201);
  assert.equal(result.body.data.mobile, '+0012345678');
  assert.equal(result.body.data.type, 'admin');
});

for (const [reason, body] of [
  ['missing body', undefined], ['empty object', {}], ['array', [input]],
  ['missing email', { mobile: input.mobile }], ['missing mobile', { email: input.email }],
  ['invalid email', { ...input, email: 'invalid@' }], ['blank email', { ...input, email: '   ' }],
  ['oversize email', { ...input, email: 'a'.repeat(250) + '@example.org' }],
  ['numeric mobile', { ...input, mobile: 9876543210 }], ['blank mobile', { ...input, mobile: ' ' }],
  ['invalid mobile', { ...input, mobile: '98765432xx' }], ['short international number', { ...input, mobile: '+123' }],
  ['unsupported type', { ...input, type: 'administrator' }], ['caller ID', first],
  ['unknown key', { ...input, 'private-key': true }], ['password', { ...input, password: 'private-value' }],
]) {
  test('POST rejects ' + reason + ' with 400 and no writes', async (t) => {
    const stores = memory();
    const request = await api(t, stores);
    assertFailure(await request('POST', path, body), 400, 'VALIDATION_ERROR');
    assert.equal(await stores.users.count(), 0);
  });
}

test('POST and PUT reject another user’s normalized email with 409', async (t) => {
  const original = { ...second, email: '  Alpha@Example.com  ' };
  const stores = memory([original, first]);
  const request = await api(t, stores);
  const duplicate = { ...input, email: ' ALPHA@EXAMPLE.com ' };
  assertFailure(await request('POST', path, duplicate), 409, 'DUPLICATE_EMAIL');
  assertFailure(await request('PUT', item, duplicate), 409, 'DUPLICATE_EMAIL');
  assert.deepEqual(await stores.users.getAll(), [original, first]);
});

test('simultaneous POST requests for equivalent emails yield one 201 and one 409', async (t) => {
  const stores = memory();
  const request = await api(t, stores);
  const results = await Promise.all([
    request('POST', path, input),
    request('POST', path, { ...input, email: ' TEST.USER@EXAMPLE.COM ' }),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  assertFailure(results.find((r) => r.status === 409), 409, 'DUPLICATE_EMAIL');
  assert.equal(await stores.users.count(), 1);
});

test('PUT accepts a partial update, retains admin type and allows keeping the same email', async (t) => {
  const request = await api(t, memory([first]));
  const mobile = '9123456789';
  const updated = { ...first, mobile };
  assert.deepEqual(await request('PUT', item, { mobile }), {
    status: 200, body: { success: true, message: 'User updated successfully', data: updated },
  });
  assert.deepEqual((await request('PUT', item, { email: ' TEST.USER@example.com ' })).body.data, updated);
  assert.deepEqual((await request('GET', item)).body.data, updated);
});

for (const [reason, patch] of [
  ['empty patch', {}], ['ID modification', { userId: second.userId, type: 'user' }],
  ['bad email', { email: 'private-input' }], ['unknown type', { type: 'User' }],
  ['null mobile', { mobile: null }], ['invalid mobile', { mobile: '+1 1234567' }],
  ['unknown field', { role: 'admin' }],
]) {
  test('PUT rejects ' + reason + ' with 400 and preserves the original record', async (t) => {
    const stores = memory([first]);
    const request = await api(t, stores);
    assertFailure(await request('PUT', item, patch), 400, 'VALIDATION_ERROR');
    assert.deepEqual(await stores.users.getAll(), [first]);
  });
}

test('non-list endpoints reject unsupported queries including force on delete', async (t) => {
  const stores = memory([first]);
  const request = await api(t, stores);
  for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
    const url = (method === 'POST' ? path : item) + '?force=true';
    assertFailure(await request(method, url, ['POST', 'PUT'].includes(method) ? input : undefined),
      400, 'VALIDATION_ERROR');
  }
  assert.deepEqual(await stores.users.getAll(), [first]);
});

test('DELETE returns the repository result and removes only the requested user', async (t) => {
  const stores = memory([first, second]);
  const request = await api(t, stores);
  assert.deepEqual(await request('DELETE', item), {
    status: 200,
    body: { success: true, message: 'User deleted successfully', data: { id: first.userId, deleted: true } },
  });
  assertFailure(await request('GET', item), 404, 'USER_NOT_FOUND');
  assert.deepEqual(await stores.users.getAll(), [second]);
});

test('DELETE returns 409 without exposing related task details or changing either record', async (t) => {
  const stores = memory([first], [{ ...assigned, desc: 'private-task' }]);
  const before = await stores.tasks.getAll();
  const request = await api(t, stores);
  assertFailure(await request('DELETE', item), 409, 'USER_ASSIGNED_TO_TASKS');
  assert.deepEqual(await stores.users.getAll(), [first]);
  assert.deepEqual(await stores.tasks.getAll(), before);
});

test('offline Sheets CRUD preserves headers, blank-ID references, gaps, unrelated cells and text values', async (t) => {
  const offline = fixture({ rows: {
    users: [['', '', '', 'admin'], [], [' ', input.email, '', 'user']],
    tasks: [['', '', '', '', '', '', 'Weekly', 'Hold']],
  } });
  const before = structuredClone(offline.tabs);
  const request = await api(t, offline.repositories);
  assert.deepEqual((await request('GET', path)).body.data.items, []);
  const created = await request('POST', path, input);
  assert.equal(created.status, 201);
  const { userId } = created.body.data;
  assert.deepEqual(offline.tabs.users.at(-1), [userId, input.email, input.mobile, 'user', '', false, '']);
  const url = path + '/' + userId;
  assert.deepEqual((await request('GET', url)).body.data, created.body.data);
  assert.equal((await request('PUT', url, { mobile: '+0012345678' })).status, 200);
  assert.deepEqual(offline.tabs.users.at(-1), [userId, input.email, '+0012345678', 'user', '', false, '']);
  assert.equal((await request('DELETE', url)).status, 200);
  assert.deepEqual(offline.tabs, before);
  assert.deepEqual(offline.writes.map((entry) => entry.operation), ['append', 'update', 'delete']);
});

const userRow = [first.userId, first.email, first.mobile, first.type];
test('offline Sheets array cells block deletion on exact membership or malformed JSON', async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const [cell, status, code] of [
    [JSON.stringify(assigned.userIds), 409, 'USER_ASSIGNED_TO_TASKS'],
    ['private-corrupt-json', 500, 'INVALID_RECORD'],
  ]) {
    const offline = fixture({ rows: {
      users: [userRow], tasks: [[assigned.taskId, '', '', '', '', '', '', '', '', cell]],
    } });
    const request = await api(t, offline.repositories);
    assertFailure(await request('DELETE', item), status, code);
    assert.equal(offline.writes.length, 0);
  }
});

test('offline Sheets readonly mode rejects all three mutations and keeps reads available', async (t) => {
  t.mock.method(console, 'error', () => {});
  const offline = fixture({ accessMode: 'readonly', rows: { users: [userRow] } });
  const request = await api(t, offline.repositories);
  assert.equal((await request('GET', item)).status, 200);
  assertFailure(await request('POST', path, { ...input, email: second.email }), 403, 'DATABASE_READ_ONLY');
  assertFailure(await request('PUT', item, { type: 'user' }), 403, 'DATABASE_READ_ONLY');
  assertFailure(await request('DELETE', item), 403, 'DATABASE_READ_ONLY');
  assert.equal(offline.writes.length, 0);
});

test('offline Sheets schema mismatch blocks creation and hides unexpected headers', async (t) => {
  t.mock.method(console, 'error', () => {});
  const offline = fixture();
  offline.tabs.users[0][1] = 'private-header';
  const request = await api(t, offline.repositories);
  assertFailure(await request('POST', path, input), 503, 'SCHEMA_MISMATCH');
  assert.equal(offline.writes.length, 0);
});

for (const [code, status, publicCode = code] of [
  ['PERMISSION_DENIED', 403], ['DATABASE_UNAVAILABLE', 503],
  ['MISSING_CREDENTIALS', 503, 'DATABASE_UNAVAILABLE'], ['RATE_LIMIT_EXCEEDED', 503],
  ['DUPLICATE_PRIMARY_ID', 500], ['INVALID_RECORD', 500],
]) {
  test('GET users safely reports ' + code + ' with HTTP ' + status, async (t) => {
    const logger = t.mock.method(console, 'error', () => {});
    const stores = memory();
    t.mock.method(stores.users, 'getAll', async () => {
      const error = new DatabaseError(code);
      error.response = { data: 'private-provider-details' };
      error.stack = 'private-stack';
      throw error;
    });
    const request = await api(t, stores);
    const result = await request('GET', path);
    assertFailure(result, status, publicCode);
    assert.doesNotMatch(JSON.stringify([result.body, logger.mock.calls]), /private-/);
  });
}

test('ambiguous offline append is never replayed and the next check sees the saved email', async (t) => {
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
  assert.equal((await request('GET', path)).body.data.pagination.totalItems, 1);
  assertFailure(await request('POST', path, input), 409, 'DUPLICATE_EMAIL');
  assert.equal(offline.writes.length, 1);
  assert.doesNotMatch(JSON.stringify(logger.mock.calls), /private-|@example\.|9876543210/);
});

test('user dependencies resolve once and independently of the health and project routes', async (t) => {
  const { connection } = mockConnection();
  t.mock.method(database, 'checkConnection', connection.checkConnection);
  const stores = memory([first]);
  let resolutions = 0;
  const request = await api(t, {
    ...projects.memory([projects.first]),
    get users() { resolutions++; return stores.users; },
  });
  const health = await request('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.message, 'wildTasks backend is running');
  const db = await request('GET', '/api/health/database');
  assert.equal(db.status, 200);
  assert.equal(db.body.data.schemaValid, true);
  const list = await request('GET', '/api/projects');
  assert.deepEqual(list.body.data.items, [projects.first]);
  assert.deepEqual(await request('GET', '/api/unknown-route'), {
    status: 404, body: { success: false, message: 'Route not found' },
  });
  assert.equal(resolutions, 0);
  assert.equal((await request('GET', path)).status, 200);
  assert.equal((await request('GET', item)).status, 200);
  assert.equal(resolutions, 1);
  assert.deepEqual((await request('GET', '/api/projects/' + projects.first.projectId)).body.data, projects.first);
});
