const { test } = require('node:test');
const assert = require('node:assert/strict');
const schemas = require('../database/schemas/sheetSchemas');
const {
  normalizeHeaders, primaryId, rowToObject, objectToRow, validateData, serializeArray, deserializeArray,
} = require('../database/utils/rowMapper');
const { headers } = require('./sheetsFixture');

const invalid = { code: 'INVALID_RECORD' };

test('mapping trims a copy of actual headers, preserves column positions and fills trailing cells', () => {
  const names = [' type ', 'mobile', 'userId', 'email  '];
  assert.deepEqual(normalizeHeaders(names), ['type', 'mobile', 'userId', 'email']);
  const record = rowToObject(schemas.users, names, ['admin', '001234', 0]);
  assert.deepEqual(record, { userId: '0', email: '', type: 'admin', mobile: '001234' });
  assert.deepEqual(objectToRow(schemas.users, names, record), ['admin', '001234', '0', '']);
  assert.deepEqual(names, [' type ', 'mobile', 'userId', 'email  ']);
});

test('empty ID references are skipped before malformed cells are parsed', () => {
  for (const id of [undefined, null, '', '   ']) {
    assert.equal(rowToObject(schemas.tasks, headers.tasks, [id, '', '', '', 'bad date']), null);
    assert.throws(() => primaryId(id), invalid);
  }
  assert.equal(primaryId('  record-id  '), 'record-id');
  assert.equal(primaryId(0), '0');
  assert.throws(() => primaryId(false), invalid);
});

test('strings, empty strings, numeric zero and logical false survive a round trip', () => {
  const log = rowToObject(schemas.log, headers.log, ['1', '', '', '007', '', '', '00045', '', '', '', 0, '-1.5']);
  assert.equal(log.round, '007');
  assert.equal(log.surveyno, '00045');
  assert.equal(log.lat, 0);
  assert.equal(log.long, -1.5);
  assert.equal(log.photo, '');
  const row = objectToRow(schemas.log, headers.log, log);
  assert.deepEqual(row.slice(10, 13), [0, -1.5, '']);
  const schema = { primaryKey: 'id', fields: { id: { type: 'string' }, flag: { type: 'boolean' } } };
  const flags = ['id', 'flag'];
  assert.deepEqual(objectToRow(schema, flags, rowToObject(schema, flags, ['k', false])), ['k', false]);
  assert.equal(rowToObject(schemas.users, headers.users, ['u', '', 12345]).mobile, '12345');
});

test('userIds round trip as JSON in one cell, with blank cells read as independent arrays', () => {
  const ids = ['u1', 'u2'];
  assert.equal(serializeArray(ids), '["u1","u2"]');
  const encoded = objectToRow(schemas.tasks, headers.tasks, { taskId: 'one', userIds: ids });
  assert.equal(encoded.length, 11);
  assert.equal(encoded[9], '["u1","u2"]');
  assert.deepEqual(rowToObject(schemas.tasks, headers.tasks, encoded).userIds, ids);
  assert.deepEqual(rowToObject(schemas.tasks, headers.tasks, ['t']).userIds, []);
  assert.deepEqual(deserializeArray(''), []);
  assert.deepEqual(deserializeArray('[]'), []);
  assert.notEqual(deserializeArray(''), deserializeArray(''));
});

test('invalid JSON, legacy lists and non-string IDs fail without including cell contents', () => {
  for (const cell of ['private-value', 'a,b', 'null', '{}', '["a",3]', '["  "]', 0, false]) {
    assert.throws(() => deserializeArray(cell), (error) => {
      assert.equal(error.code, 'INVALID_RECORD');
      assert.equal(error.field, 'userIds');
      assert.doesNotMatch(error.message, /private-value/);
      return true;
    });
  }
  assert.throws(() => serializeArray(['ok', 1]), invalid);
  assert.throws(() => serializeArray(Array(2)), invalid);
});

test('numbers must be finite and within declared bounds, with blanks distinct from zero', () => {
  const read = (value) => rowToObject(schemas.tasks, headers.tasks,
    ['t', '', '', '', '', '', '', '', '', '', value]).taskCompletedPercentage;
  assert.equal(read(''), '');
  assert.equal(read(0), 0);
  assert.equal(read('100'), 100);
  assert.equal(read('0.75'), 0.75);
  for (const input of [' ', '1x', '60%', '0xff', '4,2', false, NaN, Infinity, -1, 100.01]) {
    assert.throws(() => read(input), invalid);
  }
});

test('dates use UTC day serials, strict ISO and unambiguous calendar text only', () => {
  const read = (date) => rowToObject(schemas.projects, headers.projects, ['p', '', '', date]).startDate;
  assert.equal(read(''), '');
  assert.equal(read('2024-02-29'), '2024-02-29');
  assert.equal(read(45292), '2024-01-01');
  assert.equal(read(0), '1899-12-30');
  assert.equal(read('31/12/2025'), '2025-12-31');
  assert.equal(read('12-31-2025'), '2025-12-31');
  for (const date of ['2025-02-29', '31/04/2025', '2/3/2026', '2026-13-01', '45292', 45292.5, 'invalid']) {
    assert.throws(() => read(date), invalid);
  }
  assert.throws(() => validateData(schemas.projects, { endDate: '31/12/2025' }), invalid);
  assert.deepEqual(validateData(schemas.projects, { endDate: '2026-01-01' }), { endDate: '2026-01-01' });
});

test('write validation rejects malformed types, unknown fields, invalid URLs and invalid enum values', () => {
  for (const patch of [{ mobile: 12345 }, { email: null }, { type: 'unknown' }, {}, [], null]) {
    assert.throws(() => validateData(schemas.users, patch), invalid);
  }
  assert.throws(() => validateData(schemas.log, { photo: 'javascript:bad' }), invalid);
  assert.throws(() => validateData(schemas.tasks, { taskFreq: 'Sometimes' }), invalid);
  assert.throws(() => validateData(schemas.tasks, { userIds: '["u"]' }), invalid);
  assert.throws(() => validateData(schemas.tasks, { taskCompletedPercentage: 123 }), invalid);
  assert.throws(() => validateData(schemas.log, { invalid: 2 }), { code: 'INVALID_FIELD' });
  assert.equal(rowToObject(schemas.projects, headers.projects, ['p', '', 'Original']).status, 'Original');
});
