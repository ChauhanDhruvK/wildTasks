const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

process.env.GOOGLE_APPLICATION_CREDENTIALS = '';
const { createApp } = require('./adminApp');
const database = require('../database/connection');
const { DatabaseError } = require('../database/errors');
const { mockConnection } = require('./sheetsFixture');
const {
  memory, offline, taskRow, project, nextProject, ids, missingId, first, second, third, all, input,
} = require('./taskFixture');

const path = '/api/tasks';
const item = path + '/' + first.taskId;
const parent = '/api/projects/' + project.projectId;
const user = '/api/users/' + ids[0];
const assigned = { ...input, userIds: ids };
const validation = 'VALIDATION_ERROR';

async function api(t, repositories = memory()) {
  const server = createApp({ repositories }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  return async (method, url, data) => {
    const res = await fetch(base + url, {
      method, headers: data === undefined ? {} : { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    assert.match(res.headers.get('content-type'), /^application\/json/);
    const body = await res.json();
    assert.equal(body.success, res.ok);
    return { status: res.status, body };
  };
}

function failure({ status, body }, expected, code) {
  assert.equal(status, expected);
  assert.equal(body.code, code);
  assert.equal(body.success, false);
  assert.ok(body.message);
  if (code === validation) assert.ok(body.errors.length);
  assert.equal(body.data, undefined);
  assert.doesNotMatch(JSON.stringify(body), /private-|@example|stack|Forest survey/);
}

test('GET tasks returns HTTP 200 with zero pages for an empty repository', async (t) => {
  const send = await api(t);
  assert.deepEqual(await send('GET', path), {
    status: 200, body: { success: true, message: 'Tasks retrieved successfully',
      data: { items: [], pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 } } },
  });
});

test('GET supports combined search, exact filters, numeric sorting and pagination', async (t) => {
  const send = await api(t, memory(all));
  assert.deepEqual((await send('GET', path)).body.data.items, [second, first, third]);
  const query = '?search=E&projectId=' + project.projectId + '&userId=' + ids[1]
    + '&minPercentage=0&maxPercentage=10&sortBy=taskCompletedPercentage&sortOrder=desc&page=2&limit=1';
  const page = await send('GET', path + query);
  assert.equal(page.status, 200);
  assert.deepEqual(page.body.data, {
    items: [first], pagination: { page: 2, limit: 1, totalItems: 2, totalPages: 2 },
  });
  for (const [filter, expected] of [
    ['search=CANOPY', [first]], ['search=offiCE', [second]],
    ['taskType=Field%20work&taskFreq=Daily&taskStatus=Completed', [third]],
    ['taskStatus=In%20progress', [first]], ['taskFreq=Weekly', [second]],
    ['userId=' + missingId, []], ['projectId=' + missingId, []],
    ['minPercentage=100&maxPercentage=100&limit=100', [third]],
    ['sortBy=startDate', [second, first, third]],
  ]) {
    const result = await send('GET', path + '?' + filter);
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.data.items, expected);
  }
});

test('GET rejects invalid, repeated and unknown parameters before repository access', async (t) => {
  const stores = memory();
  const read = t.mock.method(stores.tasks, 'getAll');
  const send = await api(t, stores);
  const valid = { search: 'x', page: 1, limit: 5, sortBy: 'endDate', sortOrder: 'asc',
    taskFreq: 'Daily', taskType: 'Office', taskStatus: 'Hold', projectId: project.projectId,
    userId: ids[1], minPercentage: 0, maxPercentage: 100 };
  for (const query of [
    'unknown=private-field', 'page=-1', 'page=0', 'limit=0', 'limit=101', 'page=1.1',
    'taskFreq=daily', 'taskStatus=finished', 'projectId=no', 'userId=no', 'userIds=1,2',
    'maxPercentage=', 'minPercentage=-1', 'maxPercentage=101', 'minPercentage=1.1',
    'minPercentage=1e2', 'minPercentage=75&maxPercentage=74', 'sortBy=desc', 'sortOrder=up',
    ...Object.entries(valid).map(([k, v]) => k + '=' + v + '&' + k + '=' + v),
  ]) {
    failure(await send('GET', path + '?' + query), 400, validation);
  }
  assert.equal(read.mock.callCount(), 0);
});

test('POST normalizes strings and applies only creation defaults, GET returns the same task', async (t) => {
  const send = await api(t);
  const result = await send('POST', path, { ...input, taskName: ' Forest survey ', taskFreq: ' Daily ' });
  assert.equal(result.status, 201);
  const { taskId } = result.body.data;
  assert.match(taskId, /^[0-9a-f-]{36}$/);
  assert.deepEqual(result.body, {
    success: true, message: 'Task created successfully',
    data: { ...input, taskId, desc: '', taskStatus: 'Yet to start', userIds: [], taskCompletedPercentage: 0 },
  });
  assert.deepEqual(await send('GET', path + '/' + taskId), {
    status: 200, body: { success: true, message: 'Task retrieved successfully', data: result.body.data },
  });
});

test('POST and PUT preserve explicit progress intent through both validation layers', async (t) => {
  const send = await api(t);
  for (const [body, status, value] of [
    [{ taskStatus: ' Completed ' }, 'Completed', 100],
    [{ taskCompletedPercentage: 50 }, 'In progress', 50],
    [{ taskStatus: 'Hold', taskCompletedPercentage: 90 }, 'Hold', 90],
  ]) {
    const created = await send('POST', path, { ...assigned, ...body });
    assert.equal(created.status, 201);
    const task = created.body.data;
    assert.equal(task.taskStatus, status);
    assert.equal(task.taskCompletedPercentage, value);
    assert.deepEqual(task.userIds, ids);
    const url = path + '/' + task.taskId;
    const done = await send('PUT', url, { taskStatus: 'Completed' });
    assert.equal(done.status, 200);
    assert.deepEqual(done.body.data, { ...task, taskStatus: 'Completed', taskCompletedPercentage: 100 });
    failure(await send('PUT', url, { taskStatus: 'Hold' }), 400, 'TASK_PROGRESS_CONFLICT');
    const reopened = await send('PUT', url, { taskCompletedPercentage: 0 });
    assert.equal(reopened.body.data.taskStatus, 'Yet to start');
    const cleared = await send('PUT', url, { userIds: [] });
    assert.deepEqual(cleared.body.data, { ...reopened.body.data, userIds: [] });
  }
});

for (const method of ['GET', 'PUT', 'DELETE']) {
  test(method + ' validates a UUID and distinguishes a missing task', async (t) => {
    const send = await api(t);
    const body = method === 'PUT' ? { desc: 'Update' } : undefined;
    failure(await send(method, path + '/123', body), 400, validation);
    failure(await send(method, item, body), 404, 'TASK_NOT_FOUND');
  });
}

test('missing request bodies, empty updates and non-list query parameters return 400', async (t) => {
  const send = await api(t, memory([first]));
  for (const body of [undefined, {}, [input]]) {
    failure(await send('POST', path, body), 400, validation);
    failure(await send('PUT', item, body), 400, validation);
  }
  failure(await send('POST', path + '?extra=1', input), 400, validation);
  failure(await send('PUT', item + '?extra=1', input), 400, validation);
  failure(await send('DELETE', item + '?force=true'), 400, validation);
  failure(await send('GET', item + '?expand=users'), 400, validation);
});

for (const field of Object.keys(input)) {
  test('POST requires ' + field, async (t) => {
    const send = await api(t);
    const body = { ...input };
    delete body[field];
    failure(await send('POST', path, body), 400, validation);
  });
}

for (const [reason, patch, code = validation, status = 400] of [
  ['unknown field', { 'private-field': 'x' }], ['task ID', { taskId: first.taskId }],
  ['blank name', { taskName: '  ' }], ['long description', { desc: 'a'.repeat(2001) }],
  ['empty type', { taskType: '' }], ['non-ISO date', { startDate: '05/01/2027' }],
  ['invalid date', { endDate: '2027-04-31' }], ['reversed dates', { startDate: '2027-01-11' }],
  ['unsupported status', { taskStatus: 'Done' }], ['unsupported frequency', { taskFreq: 'Quarterly' }],
  ['fractional progress', { taskCompletedPercentage: 0.5 }], ['numeric string', { taskCompletedPercentage: '50' }],
  ['invalid percentage', { taskCompletedPercentage: 101 }],
  ['inconsistent progress', { taskStatus: 'Hold', taskCompletedPercentage: 100 }, 'TASK_PROGRESS_CONFLICT'],
  ['invalid project UUID', { projectId: 'bad' }], ['invalid user UUID', { userIds: ['bad'] }],
  ['encoded assignments', { userIds: JSON.stringify(ids) }], ['duplicate assignments', { userIds: [ids[0], ids[0]] }],
  ['outside project', { endDate: '2027-02-01' }, 'TASK_DATE_OUTSIDE_PROJECT'],
  ['incompatible project', { projectId: nextProject.projectId }, 'TASK_DATE_OUTSIDE_PROJECT'],
  ['missing project', { projectId: missingId }, 'PROJECT_NOT_FOUND', 404],
  ['missing assignee', { userIds: [ids[0], missingId] }, 'ASSIGNED_USER_NOT_FOUND', 404],
]) {
  test('POST and PUT reject ' + reason + ' without writing', async (t) => {
    const stores = memory([first]);
    const send = await api(t, stores);
    failure(await send('POST', path, { ...input, ...patch }), status, code);
    failure(await send('PUT', item, patch), status, code);
    assert.deepEqual(await stores.tasks.getAll(), [first]);
  });
}

test('parent and assignee protections hold until the task is deleted, with no cascade', async (t) => {
  const stores = memory([first, third]);
  const send = await api(t, stores);
  failure(await send('DELETE', parent), 409, 'PROJECT_HAS_TASKS');
  failure(await send('DELETE', user), 409, 'USER_ASSIGNED_TO_TASKS');
  failure(await send('PUT', parent, { endDate: '2027-01-09' }), 409, 'PROJECT_DATE_CONFLICT');
  assert.equal((await send('PUT', parent, { endDate: first.endDate })).status, 200);
  assert.deepEqual(await send('DELETE', item), {
    status: 200, body: { success: true, message: 'Task deleted successfully', data: { id: first.taskId, deleted: true } },
  });
  assert.deepEqual(await stores.tasks.getAll(), [third]);
  assert.equal((await send('GET', parent)).status, 200);
  assert.equal((await send('GET', user)).status, 200);
  assert.equal((await send('DELETE', parent)).status, 200);
  assert.equal((await send('DELETE', user)).status, 200);
});

test('concurrent HTTP assignment and deletion cannot leave an orphaned user ID', async (t) => {
  const stores = memory([{ ...first, userIds: [] }]);
  const send = await api(t, stores);
  const [assign, remove] = await Promise.all([send('PUT', item, { userIds: ids }), send('DELETE', user)]);
  const stored = await stores.tasks.getById(first.taskId);
  if (assign.status === 200) {
    failure(remove, 409, 'USER_ASSIGNED_TO_TASKS');
    assert.ok(await stores.users.getById(ids[0]));
    assert.deepEqual(stored.userIds, ids);
  } else {
    failure(assign, 404, 'ASSIGNED_USER_NOT_FOUND');
    assert.equal(remove.status, 200);
    assert.deepEqual(stored.userIds, []);
  }
});

test('offline Sheets round-trip preserves physical task headers, gaps, reference rows and unrelated data', async (t) => {
  const sheet = offline([second]);
  const before = structuredClone(sheet.tabs);
  assert.equal(before.tasks[0][6], 'taskFreq ');
  const send = await api(t, sheet.repositories);
  assert.deepEqual((await send('GET', path)).body.data.items, [second]);
  const created = await send('POST', path, assigned);
  assert.equal(created.status, 201);
  const task = created.body.data;
  const url = path + '/' + task.taskId;
  const row = sheet.tabs.tasks.at(-1);
  assert.deepEqual(row, taskRow(task));
  assert.equal(row[9], JSON.stringify(ids));
  assert.equal(row[10], 0);
  assert.deepEqual((await send('GET', url)).body.data.userIds, ids);
  assert.equal((await send('PUT', url, { taskCompletedPercentage: 50 })).status, 200);
  assert.equal(row[10], 50);
  assert.equal(row[7], 'In progress');
  assert.equal((await send('PUT', url, { userIds: [] })).status, 200);
  assert.equal(row[9], '[]');
  assert.deepEqual((await send('GET', url)).body.data.userIds, []);
  assert.equal((await send('DELETE', url)).status, 200);
  assert.deepEqual(sheet.tabs, before);
  assert.deepEqual(sheet.writes.map((w) => w.operation), ['append', 'update', 'update', 'delete']);
});

test('malformed stored assignments and fractional progress never become valid task data', async (t) => {
  t.mock.method(console, 'error', () => {});
  const sheet = offline([first]);
  const send = await api(t, sheet.repositories);
  const row = sheet.tabs.tasks.at(-1);
  for (const [cell, value] of [[9, 'private-corrupt'], [9, '["bad-id"]'], [9, JSON.stringify([ids[0], ids[0]])], [10, 4.2]]) {
    const original = row[cell];
    row[cell] = value;
    failure(await send('GET', path), 500, 'INVALID_RECORD');
    failure(await send('PUT', item, { desc: 'New' }), 500, 'INVALID_RECORD');
    row[cell] = original;
  }
  assert.equal(sheet.writes.length, 0);
});

test('readonly Sheets protects all writes while reads still work', async (t) => {
  t.mock.method(console, 'error', () => {});
  const sheet = offline([first], 'readonly');
  const send = await api(t, sheet.repositories);
  assert.equal((await send('GET', item)).status, 200);
  failure(await send('POST', path, assigned), 403, 'DATABASE_READ_ONLY');
  failure(await send('PUT', item, { desc: 'New' }), 403, 'DATABASE_READ_ONLY');
  failure(await send('DELETE', item), 403, 'DATABASE_READ_ONLY');
  assert.equal(sheet.writes.length, 0);
});

test('offline schema drift prevents task writes without disclosing unexpected headers', async (t) => {
  t.mock.method(console, 'error', () => {});
  const sheet = offline();
  sheet.tabs.tasks[0][6] = 'private-header';
  const send = await api(t, sheet.repositories);
  failure(await send('POST', path, assigned), 503, 'SCHEMA_MISMATCH');
  assert.equal(sheet.writes.length, 0);
});

for (const [code, status] of [
  ['PERMISSION_DENIED', 403], ['DATABASE_UNAVAILABLE', 503], ['RATE_LIMIT_EXCEEDED', 503],
  ['DUPLICATE_PRIMARY_ID', 500], ['INVALID_RECORD', 500],
]) {
  test('task route protects provider details for ' + code, async (t) => {
    const logger = t.mock.method(console, 'error', () => {});
    const stores = memory();
    t.mock.method(stores.tasks, 'getAll', async () => {
      const error = new DatabaseError(code);
      error.response = { data: 'private-google-data' };
      error.stack = 'private-stack';
      throw error;
    });
    const send = await api(t, stores);
    failure(await send('GET', path), status, code);
    assert.doesNotMatch(JSON.stringify(logger.mock.calls), /private-/);
  });
}

test('ambiguous Sheets append produces a single row, a safe error and no replay', async (t) => {
  t.mock.method(console, 'error', () => {});
  const sheet = offline();
  const append = sheet.spreadsheets.values.append;
  sheet.spreadsheets.values.append = async (...args) => {
    await append(...args);
    throw Object.assign(new Error('private-provider'), { code: 'ETIMEDOUT' });
  };
  const send = await api(t, sheet.repositories);
  const result = await send('POST', path, assigned);
  failure(result, 500, 'AMBIGUOUS_WRITE_RESULT');
  assert.match(result.body.message, /verify.*before retrying/i);
  assert.equal(sheet.writes.length, 1);
  assert.equal((await send('GET', path)).body.data.pagination.totalItems, 1);
});

test('task router stays lazy and health and unknown routes retain their responses', async (t) => {
  t.mock.method(database, 'checkConnection', mockConnection().connection.checkConnection);
  const stores = memory();
  let resolutions = 0;
  const send = await api(t, { ...stores, get tasks() { resolutions++; return stores.tasks; } });
  assert.deepEqual(await send('GET', '/api/health'), {
    status: 200, body: { success: true, message: 'wildTasks backend is running' },
  });
  const health = await send('GET', '/api/health/database');
  assert.equal(health.status, 200);
  assert.equal(health.body.data.schemaValid, true);
  assert.deepEqual(await send('GET', '/api/unknown-route'), {
    status: 404, body: { success: false, message: 'Route not found' },
  });
  assert.equal(resolutions, 0);
  assert.equal((await send('GET', path)).status, 200);
  assert.equal((await send('GET', path)).status, 200);
  assert.equal(resolutions, 1);
  assert.equal((await send('GET', '/api/projects')).status, 200);
  assert.equal((await send('GET', '/api/users')).status, 200);
});
