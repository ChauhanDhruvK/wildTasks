const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRepositories } = require('../database/repositories');
const SheetRepository = require('../database/repositories/sheetRepository');
const { fixture } = require('./repositoryFixture');

const references = [
  ['', '', '', '', '', '', 'Daily', 'Yet to start'],
  ['   ', '', '', '', '', '', 'Weekly', 'Hold'],
  ['', '', '', '', '', '', 'Monthly', 'In progress'],
  ['', '', '', '', '', '', 'Yearly', 'Completed'],
];

test('all four adapters share lazy injection, use the right schemas and preserve the other tabs', async () => {
  const { dependencies, calls, tabs, writes } = fixture();
  let initialized = 0;
  const getClient = async () => { initialized++; return dependencies.client; };
  const repositories = createRepositories({ ...dependencies, client: undefined, getClient });
  assert.equal(initialized, 0);
  assert.deepEqual(Object.keys(repositories), ['projects', 'tasks', 'users', 'logs']);
  const cases = [
    ['projects', 'projectId', { projectName: 'p' }, "'projects'!A1:E"],
    ['tasks', 'taskId', { desc: '=1+1', userIds: ['123', '456'] }, "'tasks'!A1:K"],
    ['users', 'userId', { mobile: '0070', type: 'user' }, "'users'!A1:G"],
    ['logs', 'id', { surveyno: '00021', round: 'R', lat: 0, long: 12.5 }, "'log'!A1:P"],
  ];
  for (const [entity, key, input, range] of cases) {
    const repository = repositories[entity];
    assert.ok(repository instanceof SheetRepository);
    const created = await repository.create(input);
    assert.ok(created[key]);
    assert.deepEqual(await repository.getById(created[key]), created);
    const write = writes.at(-1);
    assert.equal(write.operation, 'append');
    assert.equal(write.params.range, range);
    assert.equal(write.params.valueInputOption, 'RAW');
    assert.equal(write.params.insertDataOption, 'INSERT_ROWS');
    assert.equal(write.params.spreadsheetId, 'offline-repository');
    assert.equal(write.options.retry, false);
    assert.equal(write.params.requestBody.values[0][0], created[key]);
  }
  assert.equal(tabs.tasks[1][2], '=1+1');
  assert.equal(tabs.tasks[1][9], '["123","456"]');
  assert.equal(tabs.log[0][3], 'round ');
  assert.equal(tabs.log[1][6], '00021');
  assert.equal(tabs.users[1][2], '0070');
  assert.equal(calls.length, 16);
  assert.ok(Object.values(tabs).every((rows) => rows.length === 2));
});

test('readonly blocks every mutation before authentication or reads', async () => {
  const { repositories, reads, calls, writes } = fixture({ accessMode: 'readonly' });
  for (const repo of Object.values(repositories)) {
    await assert.rejects(repo.create({}), { code: 'DATABASE_READ_ONLY' });
    await assert.rejects(repo.update('key', {}), { code: 'DATABASE_READ_ONLY' });
    await assert.rejects(repo.delete('key'), { code: 'DATABASE_READ_ONLY' });
  }
  assert.equal(reads.length + calls.length + writes.length, 0);
  assert.deepEqual(await repositories.users.getAll(), []);
});

test('references, gaps and trailing spaces survive CRUD with exact physical row numbers', async () => {
  const rows = {
    tasks: [references[0], [], ['t1', 'first'], ...references.slice(1), ['t2', 'second']],
    users: [['', '', '', 'admin'], [], ['u1', ''], [' ', '', '', 'user']],
  };
  const { repositories: { tasks, users }, tabs, writes } = fixture({ rows });
  const header = [...tabs.tasks[0]];
  assert.equal(await tasks.count(), 2);
  assert.equal(await users.count(), 1);
  assert.equal(await tasks.getById('4'), null);
  assert.equal(await tasks.getById('Daily'), null);
  await assert.rejects(users.delete(' '), { code: 'INVALID_RECORD' });
  const updated = await tasks.update('t2', { taskFreq: 'Weekly', userIds: ['a'], taskCompletedPercentage: 0 });
  assert.equal(updated.taskName, 'second');
  assert.deepEqual(writes[0].params.requestBody, {
    valueInputOption: 'RAW',
    data: [
      { range: "'tasks'!G8", values: [['Weekly']] },
      { range: "'tasks'!J8", values: [['["a"]']] },
      { range: "'tasks'!K8", values: [[0]] },
    ],
  });
  assert.equal(writes[0].options.retry, false);
  await tasks.delete('t1');
  assert.deepEqual(writes[1].params.requestBody.requests, [{
    deleteDimension: { range: { sheetId: 51, dimension: 'ROWS', startIndex: 3, endIndex: 4 } },
  }]);
  await tasks.update('t2', { desc: 'after shift' });
  assert.equal(writes[2].params.requestBody.data[0].range, "'tasks'!C7");
  await tasks.delete('t2');
  assert.deepEqual(tabs.tasks, [header, references[0], [], ...references.slice(1)]);
  assert.equal(header[6], 'taskFreq ');
  const created = await tasks.create({ taskName: 'new' });
  assert.equal(tabs.tasks.at(-1)[0], created.taskId);
  assert.deepEqual(tabs.tasks.slice(1, -1), [references[0], [], ...references.slice(1)]);
  await users.delete('u1');
  assert.deepEqual(tabs.users.slice(1), [rows.users[0], [], rows.users[3]]);
  assert.equal(await users.count(), 0);
});

test('deletion uses current metadata including a valid sheet ID of zero', async () => {
  const { repositories, writes, ids } = fixture({ rows: { projects: [['a'], ['b']] } });
  await repositories.projects.delete('a');
  ids.projects = 342;
  await repositories.projects.delete('b');
  assert.deepEqual(writes.map((w) => w.params.requestBody.requests[0].deleteDimension.range), [
    { sheetId: 0, dimension: 'ROWS', startIndex: 1, endIndex: 2 },
    { sheetId: 342, dimension: 'ROWS', startIndex: 1, endIndex: 2 },
  ]);
});

test('schema drift blocks all mutations without touching the source', async () => {
  for (const change of [
    (header) => header.pop(),
    (header) => header.push('other'),
    (header) => { header[2] = 'email '; },
    (header) => header.reverse(),
  ]) {
    const { repositories: { users }, tabs, writes } = fixture({ rows: { users: [['u']] } });
    change(tabs.users[0]);
    const before = structuredClone(tabs);
    await assert.rejects(users.create({ email: 'test' }), { code: 'SCHEMA_MISMATCH' });
    await assert.rejects(users.update('u', { mobile: '123' }), { code: 'SCHEMA_MISMATCH' });
    await assert.rejects(users.delete('u'), { code: 'SCHEMA_MISMATCH' });
    assert.equal(writes.length, 0);
    assert.deepEqual(tabs, before);
  }
  const { repositories, writes } = fixture({ ids: { projects: 0 } });
  await assert.rejects(repositories.users.delete('u'), { code: 'SCHEMA_MISMATCH' });
  assert.equal(writes.length, 0);
});

test('duplicate IDs across gaps fail reads and mutations without choosing a record', async () => {
  const { repositories: { projects }, writes } = fixture({ rows: { projects: [['x'], [], [' x ']] } });
  for (const action of [
    () => projects.getAll(), () => projects.getById('x'), () => projects.count(),
    () => projects.create({ projectName: 'new' }), () => projects.update('x', { projectName: 'new' }),
    () => projects.delete('x'),
  ]) await assert.rejects(action(), { code: 'DUPLICATE_PRIMARY_ID' });
  assert.equal(writes.length, 0);
});

test('the last ID check prevents a stale write to a shifted reference row', async () => {
  for (const deleting of [false, true]) {
    const { repositories: { tasks }, spreadsheets, tabs, writes } = fixture({ rows: { tasks: [['x']] } });
    const original = spreadsheets.values.get;
    spreadsheets.values.get = async (params, options) => {
      if (params.valueRenderOption === 'FORMULA') tabs.tasks.splice(1, 0, ...references);
      return original(params, options);
    };
    const operation = deleting ? tasks.delete('x') : tasks.update('x', { desc: 'bad' });
    await assert.rejects(operation, { code: 'RECORD_NOT_FOUND' });
    assert.equal(writes.length, 0);
    assert.deepEqual(tabs.tasks.slice(1, 5), references);
  }
});

test('patches preserve unrelated cells and row deletion refuses unmanaged values or formulas', async () => {
  const user = ['u', '=FORMULA()', '007', 'user', '', '', '', '=EXTRA()'];
  const { repositories: { users }, tabs, writes } = fixture({ rows: { users: [user] } });
  await users.update('u', { type: 'admin' });
  assert.deepEqual(tabs.users[1], ['u', '=FORMULA()', '007', 'admin', '', '', '', '=EXTRA()']);
  await assert.rejects(users.delete('u'), { code: 'SCHEMA_MISMATCH' });
  assert.equal(writes.length, 1);
});

test('a malformed stored value fails without disclosing the stored content', async () => {
  const { repositories: { tasks } } = fixture({
    rows: { tasks: [['t', '', '', '', '', '', '', '', '', 'private-value']] },
  });
  await assert.rejects(tasks.getAll(), (error) => {
    assert.equal(error.code, 'INVALID_RECORD');
    assert.equal(error.field, 'userIds');
    assert.doesNotMatch(String(error) + JSON.stringify(error), /private-value/);
    return true;
  });
});

test('an append or delete that succeeds before a timeout is never replayed', async () => {
  const { repositories: { users }, spreadsheets, tabs, writes } = fixture();
  for (const [target, method] of [[spreadsheets.values, 'append'], [spreadsheets, 'batchUpdate']]) {
    const original = target[method];
    target[method] = async (...args) => {
      await original(...args);
      throw Object.assign(new Error('sensitive transport details'), { code: 'ETIMEDOUT' });
    };
  }
  let id;
  await assert.rejects(users.create({ type: 'admin' }), (error) => {
    assert.equal(error.code, 'AMBIGUOUS_WRITE_RESULT');
    id = error.attemptedId;
    assert.doesNotMatch(error.message, /sensitive/);
    return true;
  });
  assert.equal(tabs.users.length, 2);
  assert.equal((await users.getById(id)).type, 'admin');
  await assert.rejects(users.delete(id), { code: 'AMBIGUOUS_WRITE_RESULT' });
  assert.equal(await users.getById(id), null);
  assert.equal(writes.length, 2);
  assert.ok(writes.every((write) => write.options.retry === false));
});

test('separate factories serialize writes, including lookup after a prior row deletion', async () => {
  const { repositories, dependencies, spreadsheets, writes, tabs } = fixture({
    rows: { projects: [['one'], ['two'], ['three']] },
  });
  const second = createRepositories(dependencies);
  const remove = spreadsheets.batchUpdate;
  let active = 0;
  let maxActive = 0;
  spreadsheets.batchUpdate = async (...args) => {
    active++;
    maxActive = Math.max(active, maxActive);
    await new Promise((resolve) => setImmediate(resolve));
    const result = await remove(...args);
    active--;
    return result;
  };
  await Promise.all([
    repositories.projects.delete('one'),
    second.projects.delete('two'),
    repositories.projects.update('three', { projectName: 'last' }),
  ]);
  assert.equal(maxActive, 1);
  assert.equal(writes[1].params.requestBody.requests[0].deleteDimension.range.startIndex, 1);
  assert.deepEqual(tabs.projects.slice(1), [['three', 'last']]);
});
