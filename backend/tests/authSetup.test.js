const { test } = require('node:test');
const assert = require('node:assert/strict');
const { bootstrap, prelink } = require('../services/bootstrap');
const { migrate } = require('../database/authMigration');
const { memory, first, input } = require('./userFixture');
const { headers, mockConnection } = require('./sheetsFixture');
const { rowToObject } = require('../database/utils/rowMapper');
const schemas = require('../database/schemas/sheetSchemas');

function legacy() {
  const { client } = mockConnection();
  const tabs = Object.fromEntries(Object.entries(headers).map(([key, row]) =>
    [key, [row.slice(0, { users: 4, log: 13 }[key]), [], [' ', 'Example']]]));
  tabs.users.push([first.userId, first.email, first.mobile, first.type]);
  const api = client.spreadsheets;
  const metadata = api.get;
  api.get = async params => {
    const { data } = await metadata(params);
    data.properties.title = 'wildTasks_TEST';
    return { data };
  };
  api.values.get = async ({ range, valueRenderOption }) => {
    assert.equal(valueRenderOption, 'FORMULA');
    return { data: { values: tabs[range.slice(1, -1)] } };
  };
  const writes = [];
  api.batchUpdate = async ({ requestBody }, options) => {
    assert.equal(options.retry, false);
    writes.push(requestBody.requests);
  };
  return { client, tabs, writes, spreadsheetId: 'test-sheet', confirmedId: 'test-sheet' };
}

test('dry run changes nothing and only approved header cells can be appended', async () => {
  const fixture = legacy();
  const before = structuredClone(fixture.tabs);
  assert.equal(await migrate(fixture), 2);
  await assert.rejects(migrate({ ...fixture, apply: true }));
  assert.equal(fixture.writes.length, 0);
  await migrate({ ...fixture, apply: true, backup: true });
  assert.equal(fixture.writes.length, 1);
  for (const [index, request] of fixture.writes[0].entries()) {
    const { start, rows, fields } = request.updateCells;
    assert.deepEqual(start, { sheetId: [29, 33][index], columnIndex: [4, 13][index], rowIndex: 0 });
    assert.equal(fields, 'userEnteredValue');
    assert.deepEqual(rows[0].values.map(cell => cell.userEnteredValue.stringValue),
      headers[['users', 'log'][index]].slice(-3));
  }
  assert.deepEqual(fixture.tabs, before);
});

test('migration refuses wrong ID, wrong title, partial schema and occupied or formula cells', async () => {
  for (const change of [
    f => { f.confirmedId = 'different'; },
    f => { f.client.spreadsheets.get = mockConnection().client.spreadsheets.get; },
    f => { f.tabs.users[0] = headers.users; },
    f => { f.tabs.users[3].push('=FORMULA()'); },
    f => { f.tabs.log[0][1] = 'unexpected'; },
  ]) {
    const f = legacy();
    change(f);
    await assert.rejects(migrate({ ...f, apply: true, backup: true }));
    assert.equal(f.writes.length, 0);
  }
});

test('bootstrap requires an exact existing match and refuses any repeat', async () => {
  const { users } = memory([first]);
  await assert.rejects(bootstrap(users, { ...input, id: 'NEW' }));
  await assert.rejects(bootstrap(users, { ...input, id: first.userId, mobile: '9123456789' }));
  const result = await bootstrap(users, { ...input, id: first.userId });
  assert.equal(result.userId, first.userId);
  assert.equal(result.isActive, true);
  await assert.rejects(bootstrap(users, { ...input, id: first.userId }));
});

test('only one simultaneous bootstrap can create a first administrator', async () => {
  const { users } = memory();
  const outcomes = await Promise.allSettled([1, 2].map(() => bootstrap(users, { ...input, id: 'NEW' })));
  assert.equal(outcomes.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal((await users.getAll())[0].type, 'admin');
});

test('subject stays textual, booleans stay strict and ownership requires a UUID', () => {
  const read = (sub, active) => rowToObject(schemas.users, headers.users, ['u', '', '', 'user', sub, active]);
  assert.equal(read('000123', false).googleSub, '000123');
  assert.equal(read('000123', false).isActive, false);
  assert.throws(() => read(123, true));
  assert.throws(() => read('', 'FALSE'));
  assert.throws(() => rowToObject(schemas.log, headers.log, ['l', ...Array(12).fill(''), 'unknown']));
});

test('prelink requires a matching inactive account and never reassigns or activates it', async () => {
  const { users } = memory([first]);
  const input = { id: first.userId, email: first.email, subject: '000000123' };
  await assert.rejects(prelink(users, { ...input, email: 'other@example.com' }));
  const linked = await prelink(users, input);
  assert.equal(linked.googleSub, input.subject);
  assert.ok(!linked.isActive);
  await assert.rejects(prelink(users, { ...input, subject: '000000999' }));
});
