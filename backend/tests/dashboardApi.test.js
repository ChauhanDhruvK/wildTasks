const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createApp } = require('./adminApp');
const { DatabaseError } = require('../database/errors');
const { repositories, clock } = require('./dashboardFixture');
const { offline, all, first, admin } = require('./taskFixture');
const path = '/api/dashboard/summary';

async function api(t, repos) {
  const server = createApp({ repositories: repos, clock }).listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  return async (url = path, method = 'GET') => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + url, { method });
    if (url.startsWith(path)) assert.equal(response.headers.get('cache-control'), 'no-store');
    return { status: response.status, body: await response.json() };
  };
}

test('summary returns the snapshot contract with no private record details', async t => {
  const get = await api(t, repositories());
  const { status, body } = await get(path + '?taskStatus=In%20progress&userId=' + admin.userId + '&projectId=' + first.projectId);
  assert.equal(status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.generatedAt, clock().toISOString());
  assert.equal(body.data.tasks.total, 1);
  assert.doesNotMatch(JSON.stringify(body), /mobile|9876543210|https:|"(lat|long|desc|surveyno|photo)"/);
});

test('health, invalid or repeated filters and write verbs perform no scans', async t => {
  const get = await api(t, new Proxy({}, { get() { throw new Error('Unexpected read'); } }));
  assert.equal((await get('/api/health')).status, 200);
  for (const query of ['unknown=a', 'userId=x', 'projectId=x', 'taskStatus=Closed', 'taskStatus=Hold&taskStatus=Hold']) {
    const { status, body } = await get(path + '?' + query);
    assert.equal(status, 400);
    assert.equal(body.code, 'VALIDATION_ERROR');
  }
  for (const verb of ['POST', 'PUT', 'DELETE']) assert.equal((await get(path, verb)).status, 404);
});

test('a failed dataset rejects the whole snapshot safely', async t => {
  const repos = repositories();
  repos.logs.getAll = async () => { throw new DatabaseError('DATABASE_UNAVAILABLE'); };
  const get = await api(t, repos);
  const { status, body } = await get();
  assert.equal(status, 503);
  assert.equal(body.code, 'DATABASE_UNAVAILABLE');
  assert.equal(body.data, undefined);
});

for (const mode of ['readonly', 'readwrite']) {
  test('offline Sheets in ' + mode + ' mode excludes reference rows and never writes', async t => {
    const db = offline(all, mode);
    const before = structuredClone(db.tabs);
    const get = await api(t, db.repositories);
    const { status, body } = await get();
    assert.equal(status, 200);
    assert.equal(body.data.summary.totalUsers, 2);
    assert.equal(body.data.summary.totalTasks, 3);
    assert.equal(db.reads.filter(r => r.params.range.includes('A1:')).length, 4);
    assert.deepEqual(db.writes, []);
    assert.deepEqual(db.tabs, before);
  });
}
