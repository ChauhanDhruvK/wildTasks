const { test } = require('node:test');
const assert = require('node:assert/strict');
const schemas = require('../database/schemas/sheetSchemas');
const { headers, mockConnection } = require('./sheetsFixture');
const { run } = require('../scripts/checkDatabase');

test('metadata and lookup use live tab titles and IDs including zero', async () => {
  const { connection } = mockConnection({ ids: { tasks: 921, projects: 0 } });
  const metadata = await connection.getSpreadsheetMetadata();
  assert.equal(metadata.title, 'wildTasks');
  assert.deepEqual(metadata.sheets, [{ name: 'tasks', sheetId: 921 }, { name: 'projects', sheetId: 0 }]);
  assert.deepEqual(await connection.getSheetMetadata('tasks'), { name: 'tasks', sheetId: 921 });
  assert.equal(await connection.getSheetMetadata('log'), null);
});

test('a valid database check reads only metadata and the four first rows in two requests', async () => {
  const { connection, calls } = mockConnection();
  const result = await connection.checkConnection();
  assert.equal(result.connected, true);
  assert.equal(result.schemaValid, true);
  assert.deepEqual(result.sheets.map((sheet) => sheet.sheetId), [0, 17, 29, 33]);
  assert.deepEqual(calls, [
    {
      spreadsheetId: 'test-sheet',
      fields: 'properties(title),sheets(properties(sheetId,title))',
      includeGridData: false,
    },
    {
      spreadsheetId: 'test-sheet',
      ranges: ["'projects'!1:1", "'tasks'!1:1", "'users'!1:1", "'log'!1:1"],
      majorDimension: 'ROWS',
      fields: 'valueRanges(values)',
    },
  ]);
  for (const sheet of result.sheets) {
    assert.ok(sheet.columnOrderValid && sheet.schemaValid);
    assert.deepEqual(sheet.actualHeaders, sheet.expectedHeaders);
    assert.deepEqual(sheet.missingHeaders, []);
    assert.deepEqual(sheet.duplicateHeaders, []);
    assert.deepEqual(sheet.unexpectedHeaders, []);
  }
});

test('normalization preserves source values and never reads an arbitrary supplied range', async () => {
  const { connection, calls } = mockConnection();
  assert.equal((await connection.getSheetHeaders('tasks'))[6], 'taskFreq');
  assert.equal((await connection.getSheetHeaders('log'))[3], 'round');
  assert.equal(headers.tasks[6], 'taskFreq ');
  assert.equal(headers.log[3], 'round ');
  await assert.rejects(connection.getSheetHeaders('users!2:2'), RangeError);
  await assert.rejects(connection.getSheetHeaders('__proto__'), RangeError);
  assert.equal(calls.length, 4);
});

test('missing sheets stay in the report but never enter a range request', async () => {
  const { connection, calls } = mockConnection({ ids: { projects: 0, other: 1 } });
  const result = await connection.checkConnection();
  assert.equal(result.connected, true);
  assert.equal(result.schemaValid, false);
  assert.deepEqual(calls[1].ranges, ["'projects'!1:1"]);
  assert.equal(result.sheets[0].schemaValid, true);
  for (const sheet of result.sheets.slice(1)) {
    assert.equal(sheet.exists, false);
    assert.equal(sheet.sheetId, null);
    assert.equal(sheet.schemaValid, false);
    assert.deepEqual(sheet.missingHeaders, sheet.expectedHeaders);
  }
  assert.equal(await connection.getSheetHeaders('users'), null);
  assert.equal(calls.length, 3);
});

test('missing, unexpected, duplicate and blank columns are reported after trimming', async () => {
  const { connection } = mockConnection({ rows: { users: ['userId', ' email ', 'email', 'unknown', ' '] } });
  const result = await connection.validateSheetSchema('users');
  assert.deepEqual(result.actualHeaders, ['userId', 'email', 'email', 'unknown', '']);
  assert.deepEqual(result.missingHeaders, ['mobile', 'type', 'googleSub', 'isActive', 'lastLoginAt']);
  assert.deepEqual(result.duplicateHeaders, ['email']);
  assert.deepEqual(result.unexpectedHeaders, ['unknown', '']);
  assert.equal(result.schemaValid, false);
});

test('wrong column order fails even when all headers exist exactly once', async () => {
  const { connection } = mockConnection({ rows: { users: ['userId', 'mobile', 'email', 'type', 'googleSub', 'isActive', 'lastLoginAt'] } });
  const sheet = await connection.validateSheetSchema('users');
  assert.equal(sheet.columnOrderValid, false);
  assert.equal(sheet.schemaValid, false);
  assert.deepEqual(sheet.missingHeaders, []);
  assert.deepEqual(sheet.unexpectedHeaders, []);
  assert.deepEqual(sheet.duplicateHeaders, []);
});

test('an empty header row differs from a missing tab', async () => {
  const { connection } = mockConnection({ rows: {} });
  const sheets = await connection.validateAllSchemas();
  assert.equal(sheets.length, 4);
  for (const sheet of sheets) {
    assert.ok(sheet.exists);
    assert.deepEqual(sheet.actualHeaders, []);
    assert.equal(sheet.schemaValid, false);
  }
});

test('an incomplete batch response is unavailable and cannot validate a partial result', async () => {
  const { connection, client } = mockConnection();
  client.spreadsheets.values.batchGet = async () => ({ data: { valueRanges: [] } });
  await assert.rejects(connection.checkConnection(), { code: 'UNAVAILABLE' });
});

test('schemas keep logical types and proposed defaults separate from header checks', () => {
  assert.deepEqual(Object.values(schemas).map((s) => s.primaryKey), ['projectId', 'taskId', 'userId', 'id']);
  assert.equal(schemas.users.fields.mobile.type, 'string');
  assert.equal(schemas.projects.fields.status.optionsSource, 'proposed');
  assert.equal(schemas.tasks.fields.userIds.items, 'string');
  assert.equal(schemas.tasks.fields.taskCompletedPercentage.max, 100);
  assert.equal(schemas.log.fields.photo.format, 'url');
});

test('verification script returns success only for a complete match and redacts unknown cells', async () => {
  const logs = [];
  const output = { log: (line) => logs.push(line), error: (line) => logs.push(line) };
  assert.equal(await run(mockConnection().connection, output), 0);
  assert.equal(logs.filter((line) => line.endsWith(': OK')).length, 4);
  assert.ok(logs.includes('projects (ID 0): OK'));

  const invalid = mockConnection({ rows: { users: ['private-cell'] }, ids: { users: 7 } });
  assert.equal(await run(invalid.connection, output), 1);
  assert.match(logs.join('\n'), /missing tab/);
  assert.match(logs.join('\n'), /unexpected headers: 1/);
  const offline = mockConnection();
  offline.client.spreadsheets.get = async () => { throw new Error('secret-detail'); };
  assert.equal(await run(offline.connection, output), 1);
  assert.equal(logs.filter((line) => line.endsWith('NOT VERIFIED')).length, 4);
  assert.doesNotMatch(logs.join('\n'), /private-cell|secret-detail/);
});
