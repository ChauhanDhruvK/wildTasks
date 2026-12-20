const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseError } = require('../database/errors');
const { createLogService } = require('../services/logService');
const {
  minimal, empty, input, first, second, third, zero, all, missingId, setup,
} = require('./logFixture');

const invalid = { code: 'VALIDATION_ERROR' };
const missing = { code: 'LOG_NOT_FOUND' };

test('empty listing has default page, limit and zero totals', async () => {
  const { service } = setup();
  assert.deepEqual(await service.getAllLogs(), {
    items: [], pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 },
  });
});

test('create trims all supplied text, fills optional cells and delegates UUID generation', async (t) => {
  const { logs, service } = setup();
  const write = t.mock.method(logs, 'create');
  const padded = Object.fromEntries(Object.entries(minimal).map(([k, v]) => [k, '  ' + v + '  ']));
  const created = await service.createLog(padded);
  assert.deepEqual(write.mock.calls[0].arguments, [{ ...minimal, ...empty }]);
  assert.match(created.id, /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  assert.deepEqual(created, { id: created.id, ...minimal, ...empty });
  assert.deepEqual(await service.getLogById(created.id), created);
  const duplicate = await service.createLog(minimal);
  assert.notEqual(created.id, duplicate.id);
  assert.equal(await logs.count(), 2);
});

test('a partial PUT persists only normalized fields and preserves the rest', async (t) => {
  const { logs, service } = setup([first, second]);
  const update = t.mock.method(logs, 'update');
  const result = await service.updateLog(first.id, { village: '  New village ', desc: '  New ' });
  const patch = { village: 'New village', desc: 'New' };
  assert.deepEqual(update.mock.calls[0].arguments, [first.id, patch]);
  assert.deepEqual(result, { ...first, ...patch });
  assert.deepEqual(await service.getLogById(second.id), second);
  assert.deepEqual(await service.updateLog(first.id, empty), { ...result, ...empty });
});

test('deletion only removes the requested UUID', async () => {
  const { service, logs } = setup([first, second]);
  assert.deepEqual(await service.deleteLog(first.id), { id: first.id, deleted: true });
  assert.deepEqual(await logs.getAll(), [second]);
  await assert.rejects(service.getLogById(first.id), missing);
});

test('missing records and invalid UUIDs are distinguished for every item operation', async () => {
  const { service } = setup();
  for (const [id, expected] of [[missingId, missing], ['7', invalid]]) {
    await assert.rejects(service.getLogById(id), expected);
    await assert.rejects(service.updateLog(id, { desc: 'Notes' }), expected);
    await assert.rejects(service.deleteLog(id), expected);
  }
});

for (const [field, limit, required] of [
  ['div', 150, true], ['range', 150, true], ['round', 150, true], ['beat', 150, true],
  ['village', 150, false], ['surveyno', 100, false], ['logType', 100, true],
  ['logSubType', 100, false], ['desc', 2000, true],
]) {
  test(field + ' enforces text, trimming, requiredness and length for POST and PUT', async () => {
    const { service } = setup([first]);
    const max = 'x'.repeat(limit);
    assert.equal((await service.createLog({ ...input, [field]: '  ' + max + '  ' }))[field], max);
    const bad = [max + 'x', null, 123, false, [], {}];
    if (required) {
      const incomplete = { ...input };
      delete incomplete[field];
      await assert.rejects(service.createLog(incomplete), invalid);
      bad.push('', '  ');
    } else {
      assert.equal((await service.updateLog(first.id, { [field]: '   ' }))[field], '');
    }
    for (const v of bad) {
      await assert.rejects(service.createLog({ ...input, [field]: v }), invalid);
      await assert.rejects(service.updateLog(first.id, { [field]: v }), invalid);
    }
  });
}

test('survey numbers preserve zeros, punctuation and string type', async () => {
  const { service } = setup();
  for (const surveyno of ['00125', '125/2', '125-A', '00125/2', '0']) {
    const record = await service.createLog({ ...minimal, surveyno });
    assert.equal((await service.getLogById(record.id)).surveyno, surveyno);
  }
});

test('free-text categories and new location names require no predefined hierarchy', async () => {
  const { service } = setup();
  const custom = { ...input, logType: 'Demo category', logSubType: 'Demo subcategory', round: 'R-88' };
  const created = await service.createLog(custom);
  assert.deepEqual(created, { id: created.id, ...custom });
});

test('immutable IDs, foreign keys, unknown fields and empty patches are rejected', async () => {
  const { service, logs } = setup([first]);
  for (const extra of [{ id: first.id }, { projectId: second.id }, { taskId: first.id }, { userId: first.id },
    { createdAt: '2027-01-03' }, { latitude: 45 }]) {
    await assert.rejects(service.createLog({ ...input, ...extra }), invalid);
    await assert.rejects(service.updateLog(first.id, { desc: 'Replacement', ...extra }), invalid);
  }
  await assert.rejects(service.updateLog(first.id, {}), invalid);
  assert.deepEqual(await logs.getAll(), [first]);
});

for (const [lat, long] of [[90, 180], [-90, -180], [0, 0], [0, 1], [2, 0],
  [-22.12345678912, 72.65432100001], [9.5, -88.25]]) {
  test('numeric coordinates round trip at ' + lat + ', ' + long, async () => {
    const { service } = setup([third]);
    const data = { lat, long };
    const result = await service.createLog({ ...minimal, ...data });
    assert.deepEqual(await service.getLogById(result.id), { ...result, ...data });
    assert.deepEqual(await service.updateLog(third.id, data), { ...third, ...data });
  });
}

for (const [name, coords] of [
  ['north overflow', { lat: 90.001, long: 0 }], ['south overflow', { lat: -90.1, long: 0 }],
  ['east overflow', { lat: 0, long: 180.0001 }], ['west overflow', { lat: 0, long: -181 }],
  ['lat only', { lat: 0 }], ['long only', { long: 22 }], ['one blank', { lat: '' }],
  ['one cleared', { long: '' }], ['mixed pair', { lat: 0, long: '' }], ['mixed reverse', { lat: '', long: 0 }],
  ['strings', { lat: '0', long: '0' }], ['nulls', { lat: null, long: null }],
  ['NaN', { lat: NaN, long: 1 }], ['infinity', { lat: 1, long: Infinity }],
  ['negative infinity', { lat: -Infinity, long: 1 }], ['boolean', { lat: true, long: 0 }],
  ['array', { lat: [3], long: 4 }],
]) {
  test('rejects ' + name + ' on create and partial update, including on an already located record', async () => {
    const { service, logs } = setup([first]);
    await assert.rejects(service.createLog({ ...minimal, ...coords }), invalid);
    await assert.rejects(service.updateLog(first.id, coords), invalid);
    assert.deepEqual(await logs.getAll(), [first]);
  });
}

test('clearing both coordinates preserves other cells and never turns blanks into zero', async () => {
  const { service } = setup([first]);
  const pair = { lat: '', long: '' };
  assert.deepEqual(await service.updateLog(first.id, pair), { ...first, ...pair });
  const patched = await service.updateLog(first.id, { desc: 'Dry' });
  assert.equal(patched.lat, '');
  assert.equal(patched.long, '');
  assert.equal((await service.getAllLogs({ hasLocation: false })).items.length, 1);
});

test('HTTP and HTTPS references preserve path and query and are never fetched', async (t) => {
  const { service } = setup();
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected photo fetch'));
  const base = 'https://example.org/';
  for (const photo of ['http://example.org/photo.jpg', 'https://example.org/a@b?x=1&y=%20#abc',
    base + 'x'.repeat(2048 - base.length), '']) {
    const result = await service.createLog({ ...input, photo: ' ' + photo + ' ' });
    assert.equal(result.photo, photo);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

for (const [name, photo] of [
  ['javascript', 'javascript:alert(1)'], ['data', 'data:image/png;base64,AA=='],
  ['file', 'file:///tmp/pic.jpg'], ['ftp', 'ftp://example.org/test'], ['relative', '/photo'],
  ['no authority', 'https:///photo'], ['invalid', 'https://'], ['spaces', 'https://example.org/a b'],
  ['credentials', 'https://test:fictional@example.org/a'], ['username', 'http://test@example.org/'],
  ['backslash', 'https://example.org\\@other.example/a'], ['null', null], ['number', 1],
  ['multiple', ['https://example.org/1']], ['overlength', 'https://example.org/' + 'x'.repeat(2029)],
]) {
  test('rejects photo with ' + name + ' on create and update', async () => {
    const { service } = setup([first]);
    await assert.rejects(service.createLog({ ...minimal, photo }), invalid);
    await assert.rejects(service.updateLog(first.id, { photo }), invalid);
  });
}

for (const [field, partial] of [
  ['div', 'DIVIS'], ['range', 'AMPL'], ['round', 'APlE'], ['beat', 'reeN'],
  ['village', 'EMO'], ['surveyno', '0125/'], ['logType', 'ILDL'], ['logSubType', 'IGHt'], ['desc', 'ANOP'],
]) {
  test('partial search on ' + field + ' and exact case-insensitive filtering where supported', async () => {
    const { service } = setup([first]);
    assert.deepEqual((await service.getAllLogs({ search: ' ' + partial + ' ' })).items, [first]);
    if (field !== 'desc') {
      const query = { [field]: ' ' + first[field].toUpperCase() + ' ' };
      assert.deepEqual((await service.getAllLogs(query)).items, [first]);
      assert.deepEqual((await service.getAllLogs({ [field]: partial })).items, []);
    }
  });
}

test('stored text and supplied filters are trimmed for comparison without a rewrite', async () => {
  const record = { ...first, div: '  Test Division  ' };
  const { service } = setup([record]);
  assert.deepEqual((await service.getAllLogs({ div: 'test division' })).items, [record]);
});

for (const [key, values] of [
  ['lat', [zero, first, second, third]], ['long', [first, second, zero, third]],
  ['surveyno', [zero, first, second, third]], ['village', [second, first, third, zero]],
  ['logType', [second, first, third, zero]], ['logSubType', [first, zero, second, third]],
]) {
  test('sorting by ' + key + ' puts blanks last and breaks ties by ascending UUID', async () => {
    const { service } = setup(all);
    assert.deepEqual((await service.getAllLogs({ sortBy: key })).items, values);
  });
}

test('descending numeric sort retains blanks last and ascending UUID ties', async () => {
  const { service } = setup([...all, { ...first, id: missingId }]);
  const result = await service.getAllLogs({ sortBy: 'lat', sortOrder: 'desc' });
  assert.deepEqual(result.items.map((row) => row.id), [second.id, first.id, missingId, zero.id, third.id]);
});

test('filtering and paging use one scan, with zero coordinates present', async (t) => {
  const { service, logs } = setup(all);
  const read = t.mock.method(logs, '_readRecords');
  const query = { search: 'FIC', range: ' sample RANGE ', logType: 'wildlife observation',
    hasLocation: 'true', hasPhoto: true, page: 2, limit: 1 };
  assert.deepEqual(await service.getAllLogs(query), {
    items: [zero], pagination: { page: 2, limit: 1, totalItems: 2, totalPages: 2 },
  });
  assert.equal(read.mock.callCount(), 1);
  assert.deepEqual((await service.getAllLogs({ ...query, page: 3 })).items, []);
  assert.deepEqual((await service.getAllLogs({ hasPhoto: 'false' })).items, [second, third]);
  assert.deepEqual((await service.getAllLogs({ hasLocation: false })).items, [third]);
  assert.deepEqual((await service.getAllLogs({ search: 'example.com' })).items, []);
});

test('database failures propagate and disappearing rows map to LOG_NOT_FOUND', async (t) => {
  const { service, logs } = setup([first]);
  const fail = async () => { throw new DatabaseError('DATABASE_UNAVAILABLE'); };
  for (const method of ['getAll', 'create', 'getById']) t.mock.method(logs, method, fail);
  const unavailable = { code: 'DATABASE_UNAVAILABLE' };
  await assert.rejects(service.getAllLogs(), unavailable);
  await assert.rejects(service.createLog(minimal), unavailable);
  await assert.rejects(service.updateLog(first.id, { desc: 'New' }), unavailable);
  await assert.rejects(service.deleteLog(first.id), unavailable);
  logs.getById.mock.restore();
  for (const method of ['update', 'delete']) {
    t.mock.method(logs, method, async () => { throw new DatabaseError('RECORD_NOT_FOUND'); });
  }
  await assert.rejects(service.updateLog(first.id, { desc: 'New' }), missing);
  await assert.rejects(service.deleteLog(first.id), missing);
});

test('concurrent edits across services read the latest complete pair before writing', async (t) => {
  const { service, logs } = setup([first]);
  const other = createLogService({ logRepository: logs });
  const entered = Promise.withResolvers();
  const gate = Promise.withResolvers();
  const write = logs.update.bind(logs);
  const read = t.mock.method(logs, 'getById');
  const update = t.mock.method(logs, 'update');
  update.mock.mockImplementationOnce(async (...args) => {
    entered.resolve();
    await gate.promise;
    return write(...args);
  });
  const changing = service.updateLog(first.id, { lat: 0, long: -22.5 });
  await entered.promise;
  const clearing = other.updateLog(first.id, { lat: '', long: '' });
  const describing = service.updateLog(first.id, { desc: 'Next' });
  const deletion = other.deleteLog(first.id);
  const late = service.updateLog(first.id, { lat: 15, long: 89 });
  const settled = Promise.allSettled([changing, clearing, describing, deletion, late]);
  assert.deepEqual((await other.getAllLogs()).items, [first]);
  assert.equal(read.mock.callCount(), 1);
  gate.resolve();
  const [a, b, c, d, e] = await settled;
  assert.deepEqual(a.value, { ...first, lat: 0, long: -22.5 });
  assert.deepEqual(await read.mock.calls[1].result, a.value);
  assert.deepEqual(b.value, { ...first, lat: '', long: '' });
  assert.deepEqual(c.value, { ...b.value, desc: 'Next' });
  assert.equal(d.value.deleted, true);
  assert.equal(e.reason.code, 'LOG_NOT_FOUND');
  assert.equal(await logs.count(), 0);
});

test('a failed coordinate write releases the next operation without replay', async (t) => {
  const { service, logs } = setup([first]);
  const update = t.mock.method(logs, 'update');
  update.mock.mockImplementationOnce(async () => { throw new DatabaseError('PERMISSION_DENIED'); });
  const [a, b] = await Promise.allSettled([
    service.updateLog(first.id, { lat: 3, long: 4 }), service.updateLog(first.id, { desc: 'Safe' }),
  ]);
  assert.equal(a.reason.code, 'PERMISSION_DENIED');
  assert.deepEqual(b.value, { ...first, desc: 'Safe' });
  assert.equal(update.mock.callCount(), 2);
});
