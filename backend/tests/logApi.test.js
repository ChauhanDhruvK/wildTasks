const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

process.env.GOOGLE_APPLICATION_CREDENTIALS = '';
const { createApp, actor, instant } = require('./adminApp');
const database = require('../database/connection');
const { DatabaseError } = require('../database/errors');
const { mockConnection } = require('./sheetsFixture');
const { minimal, empty, input, first, second, third, zero, all, missingId, memory, offline, row } = require('./logFixture');

const path = '/api/logs';
const item = path + '/' + first.id;

async function api(t, repositories = memory()) {
  const server = createApp({ repositories }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  return async (method, url, data, raw = false) => {
    const res = await fetch(base + url, {
      method, headers: data === undefined ? {} : { 'Content-Type': 'application/json' },
      body: raw ? data : JSON.stringify(data),
    });
    if (url.startsWith(path)) assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.match(res.headers.get('content-type'), /^application\/json/);
    const body = await res.json();
    assert.equal(body.success, res.ok);
    return { status: res.status, body };
  };
}

function success(data, message, status = 200) {
  return { status, body: { success: true, message, data } };
}

function failure(result, status = 400, code = 'VALIDATION_ERROR') {
  assert.equal(result.status, status);
  assert.equal(result.body.code, code);
  assert.ok(result.body.message);
  if (code === 'VALIDATION_ERROR') assert.ok(result.body.errors.length);
  assert.equal(result.body.data, undefined);
  assert.doesNotMatch(JSON.stringify(result.body), /private-|Fictional tracks|example\.org|stack|2\.123456789/);
}

test('empty GET returns default pagination and no-store', async (t) => {
  const send = await api(t);
  assert.deepEqual(await send('GET', path), success({
    items: [], pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 },
  }, 'Field logs retrieved successfully'));
});

test('field log HTTP lifecycle returns the canonical response and preserves omitted fields', async (t) => {
  const send = await api(t);
  const created = await send('POST', path, { ...minimal, desc: '  ' + minimal.desc + '  ' });
  const { id } = created.body.data;
  assert.match(id, /^[\da-f-]{36}$/);
  let record = { id, ...minimal, ...empty, createdBy: actor.userId, createdAt: instant, updatedAt: instant };
  assert.deepEqual(created, success(record, 'Field log created successfully', 201));
  const url = path + '/' + id;
  assert.deepEqual(await send('GET', url), success(record, 'Field log retrieved successfully'));
  for (const patch of [{ lat: 0, long: -22.765432101 }, { photo: input.photo }, { surveyno: '00125/2' },
    { round: 'Other', desc: 'Update' }, { lat: '', long: '', photo: '' }]) {
    record = { ...record, ...patch };
    assert.deepEqual(await send('PUT', url, patch), success(record, 'Field log updated successfully'));
    assert.deepEqual((await send('GET', url)).body.data, record);
  }
  assert.deepEqual(await send('DELETE', url), success({ id, deleted: true }, 'Field log deleted successfully'));
  failure(await send('GET', url), 404, 'LOG_NOT_FOUND');
});

for (const method of ['GET', 'PUT', 'DELETE']) {
  test(method + ' distinguishes invalid and missing log IDs and disallows extra query keys', async (t) => {
    const send = await api(t, memory([first]));
    const data = method === 'PUT' ? { desc: 'Edit' } : undefined;
    failure(await send(method, path + '/bogus', data));
    failure(await send(method, path + '/' + missingId, data), 404, 'LOG_NOT_FOUND');
    failure(await send(method, item + '?limit=1', data));
  });
}

test('missing, empty, malformed and array bodies fail without leaking content', async (t) => {
  const send = await api(t, memory([first]));
  for (const [method, url] of [['POST', path], ['PUT', item]]) {
    for (const data of [undefined, {}, [], [input]]) failure(await send(method, url, data));
    const broken = await send(method, url, '{"desc":"private-notes"', true);
    assert.deepEqual(broken, { status: 400, body: { success: false, message: 'Invalid JSON' } });
  }
  failure(await send('POST', path + '?page=2', input));
});

for (const field of Object.keys(minimal)) {
  test('POST requires ' + field, async (t) => {
    const send = await api(t);
    const body = { ...input };
    delete body[field];
    failure(await send('POST', path, body));
  });
}

for (const [label, bad] of [
  ['ID', { id: first.id }], ['unknown key', { 'private-other': 'private-value' }],
  ['empty description', { desc: ' ' }], ['numeric survey number', { surveyno: 125 }],
  ['invalid location', { range: false }], ['array category', { logType: ['Survey'] }],
  ['oversized description', { desc: 'x'.repeat(2001) }],
  ['partial latitude', { lat: 10 }], ['partial longitude', { long: -30 }],
  ['partial clear', { lat: '' }], ['out of bounds latitude', { lat: -91, long: 0 }],
  ['out of bounds longitude', { lat: 0, long: 181 }], ['numeric strings', { lat: '22', long: '50' }],
  ['wrong coordinate types', { lat: false, long: null }], ['mixed blanks', { lat: '', long: 0 }],
  ['unsupported URL scheme', { photo: 'data:image/png;base64,private-photo' }],
  ['embedded userinfo', { photo: 'https://private-name@example.org/image' }],
]) {
  test('POST and PUT reject ' + label + ' with no writes or disclosed values', async (t) => {
    const stores = memory([first]);
    const send = await api(t, stores);
    failure(await send('POST', path, { ...minimal, ...bad }));
    failure(await send('PUT', item, bad));
    assert.deepEqual(await stores.logs.getAll(), [first]);
  });
}

test('GET searches text and combines exact filters, booleans and numeric sorting before pagination', async (t) => {
  const send = await api(t, memory(all));
  const query = new URLSearchParams({
    search: 'fiCT', div: ' test DIVISION ', range: 'SAMPLE RANGE', round: 'maple round',
    beat: 'green beat', logType: 'Wildlife observation', logSubType: 'sighting',
    hasLocation: 'true', hasPhoto: 'true', sortBy: 'lat', sortOrder: 'desc', page: '2', limit: '1',
  });
  const result = await send('GET', path + '?' + query);
  assert.deepEqual(result, success({
    items: [zero], pagination: { page: 2, limit: 1, totalItems: 2, totalPages: 2 },
  }, 'Field logs retrieved successfully'));
  for (const [filter, items] of [
    ['hasLocation=false&hasPhoto=false', [third]], ['hasPhoto=false', [second, third]],
    ['hasLocation=true', [second, first, zero]], ['village=Demo%20Village&surveyno=00125%2F2', [first]],
    ['sortBy=long', [first, second, zero, third]], ['sortBy=lat&sortOrder=desc', [second, first, zero, third]],
    ['search=canopY', [first]], ['div=Test', []], ['search=other', [third]],
  ]) {
    const data = (await send('GET', path + '?' + filter)).body.data;
    assert.deepEqual(data.items, items);
    assert.equal(data.pagination.totalItems, items.length);
  }
});

test('GET accepts all ten sort fields and rejects invalid or repeated query values', async (t) => {
  const send = await api(t, memory(all));
  for (const field of ['div', 'range', 'round', 'beat', 'village', 'surveyno', 'logType', 'logSubType', 'lat', 'long']) {
    assert.equal((await send('GET', path + '?sortBy=' + field)).status, 200);
  }
  for (const query of [
    'hasLocation=1', 'hasLocation=False', 'hasPhoto=', 'hasPhoto=yes', 'hasPhoto=true&hasPhoto=false',
    'div=a&div=b', 'page=1&page=2', 'sortOrder=DESC', 'sortBy=id', 'sortBy=photo', 'sortBy=desc',
    'limit=101', 'page=0', 'page=1.2', 'limit=-1', 'search=a&search=b', 'unknown=true', 'lat=0',
  ]) failure(await send('GET', path + '?' + query));
});

test('Sheets appends RAW A:P, updates just the requested cells and deletes the correct physical row', async (t) => {
  const sheet = offline([second]);
  const initial = structuredClone(sheet.tabs);
  assert.equal(initial.log[0][3], 'round ');
  const send = await api(t, sheet.repositories);
  assert.deepEqual((await send('GET', path)).body.data.items, [second]);
  const response = await send('POST', path, input);
  assert.equal(response.status, 201);
  const record = response.body.data;
  const url = path + '/' + record.id;
  const cells = sheet.tabs.log.at(-1);
  assert.deepEqual(cells, row(record));
  assert.equal(cells[6], '00125/2');
  assert.equal(cells[10], input.lat);
  assert.equal(cells[11], input.long);
  assert.equal(cells[12], input.photo);
  assert.equal(sheet.writes[0].params.valueInputOption, 'RAW');
  assert.equal(sheet.writes[0].params.insertDataOption, 'INSERT_ROWS');
  assert.equal(sheet.writes[0].params.range, "'log'!A1:P");
  assert.deepEqual((await send('GET', url)).body.data, record);
  const target = sheet.tabs.log.length;
  const pair = { lat: 0, long: 72.654321987 };
  const updated = await send('PUT', url, pair);
  assert.deepEqual(updated.body.data, { ...record, ...pair });
  assert.equal(sheet.writes[1].params.requestBody.valueInputOption, 'RAW');
  assert.deepEqual(sheet.writes[1].params.requestBody.data, [
    { range: "'log'!K" + target, values: [[0]] }, { range: "'log'!L" + target, values: [[pair.long]] },
    { range: "'log'!P" + target, values: [[instant]] },
  ]);
  assert.deepEqual(cells, row(updated.body.data));
  const clearing = await send('PUT', url, { lat: '', long: '' });
  assert.equal(clearing.status, 200);
  assert.deepEqual(cells.slice(10, 12), ['', '']);
  assert.equal((await send('GET', url)).body.data.lat, '');
  assert.deepEqual(sheet.tabs.log.slice(0, -1), initial.log);
  assert.equal((await send('DELETE', url)).status, 200);
  assert.deepEqual(sheet.writes.at(-1).params.requestBody.requests[0].deleteDimension.range,
    { sheetId: sheet.ids.log, dimension: 'ROWS', startIndex: target - 1, endIndex: target });
  assert.deepEqual(sheet.tabs, initial);
});

test('missing trailing coordinates stay blank in both reads and RAW writes', async (t) => {
  const sheet = offline([third]);
  sheet.tabs.log.at(-1).length = 10;
  const send = await api(t, sheet.repositories);
  assert.deepEqual((await send('GET', path + '/' + third.id)).body.data, third);
  const created = await send('POST', path, minimal);
  assert.equal(created.status, 201);
  assert.deepEqual(sheet.tabs.log.at(-1).slice(10), ['', '', '', actor.userId, instant, instant]);
  assert.equal((await send('GET', path + '?hasLocation=true')).body.data.pagination.totalItems, 0);
});

test('invalid stored pairs and photo credentials fail safely without leaking observation details', async (t) => {
  t.mock.method(console, 'error', () => {});
  const sheet = offline([first]);
  const send = await api(t, sheet.repositories);
  for (const [column, bad] of [[10, ''], [11, 181], [12, 'https://private-name@example.org/file']]) {
    const cells = sheet.tabs.log.at(-1);
    const old = cells[column];
    cells[column] = bad;
    failure(await send('GET', path), 500, 'INVALID_RECORD');
    failure(await send('GET', item), 500, 'INVALID_RECORD');
    failure(await send('PUT', item, { desc: 'Edit' }), 500, 'INVALID_RECORD');
    cells[column] = old;
  }
  assert.equal(sheet.writes.length, 0);
});

test('readonly fixture allows GET and prevents all three writes', async (t) => {
  t.mock.method(console, 'error', () => {});
  const sheet = offline([first], 'readonly');
  const send = await api(t, sheet.repositories);
  assert.equal((await send('GET', item)).status, 200);
  failure(await send('POST', path, input), 403, 'DATABASE_READ_ONLY');
  failure(await send('PUT', item, { desc: 'Edit' }), 403, 'DATABASE_READ_ONLY');
  failure(await send('DELETE', item), 403, 'DATABASE_READ_ONLY');
  assert.equal(sheet.writes.length, 0);
});

test('schema mismatch and duplicate IDs prevent writes', async (t) => {
  t.mock.method(console, 'error', () => {});
  const sheet = offline([first, first]);
  const send = await api(t, sheet.repositories);
  failure(await send('DELETE', item), 500, 'DUPLICATE_PRIMARY_ID');
  sheet.tabs.log[0][3] = 'round-renamed';
  failure(await send('POST', path, input), 503, 'SCHEMA_MISMATCH');
  assert.equal(sheet.writes.length, 0);
});

for (const [code, status] of [['PERMISSION_DENIED', 403], ['RATE_LIMIT_EXCEEDED', 503], ['DATABASE_UNAVAILABLE', 503]]) {
  test(code + ' is reported without observation or provider data', async (t) => {
    const logger = t.mock.method(console, 'error', () => {});
    const stores = memory();
    t.mock.method(stores.logs, 'create', async () => {
      const error = new DatabaseError(code);
      error.response = { data: 'private-provider', stack: 'private-stack' };
      throw error;
    });
    const send = await api(t, stores);
    failure(await send('POST', path, input), status, code);
    assert.doesNotMatch(JSON.stringify(logger.mock.calls), /private-|Fictional tracks/);
  });
}

for (const [method, operation] of [['POST', 'append'], ['PUT', 'update'], ['DELETE', 'delete']]) {
  test('lost response after Sheets ' + operation + ' gives one write and no replay', async (t) => {
    t.mock.method(console, 'error', () => {});
    const sheet = offline([first, second]);
    const [target, key] = method === 'DELETE' ? [sheet.spreadsheets, 'batchUpdate']
      : [sheet.spreadsheets.values, method === 'POST' ? 'append' : 'batchUpdate'];
    const real = target[key];
    target[key] = async (...args) => {
      await real(...args);
      throw Object.assign(new Error('private-provider'), { code: 'ETIMEDOUT' });
    };
    const send = await api(t, sheet.repositories);
    const response = method === 'POST' ? await send('POST', path, input)
      : await send(method, item, method === 'PUT' ? { lat: 0, long: 1 } : undefined);
    failure(response, 500, 'AMBIGUOUS_WRITE_RESULT');
    assert.match(response.body.message, /verify.*before retrying/i);
    assert.deepEqual(sheet.writes.map((entry) => entry.operation), [operation]);
    assert.deepEqual((await send('GET', path + '/' + second.id)).body.data, second);
  });
}

test('lazy log router resolves only logs once and leaves health and 404 behavior intact', async (t) => {
  t.mock.method(database, 'checkConnection', mockConnection().connection.checkConnection);
  let reads = 0;
  const { logs } = memory([first]);
  const send = await api(t, {
    get logs() { reads++; return logs; },
    get projects() { assert.fail('Unexpected project dependency'); },
    get tasks() { assert.fail('Unexpected task dependency'); },
    get users() { assert.fail('Unexpected user dependency'); },
  });
  assert.equal((await send('GET', '/api/health')).status, 200);
  assert.equal((await send('GET', '/api/health/database')).status, 200);
  assert.deepEqual(await send('GET', '/api/unknown-route'), {
    status: 404, body: { success: false, message: 'Route not found' },
  });
  assert.equal(reads, 0);
  assert.equal((await send('GET', path)).status, 200);
  assert.equal((await send('GET', item)).status, 200);
  assert.equal(reads, 1);
});
