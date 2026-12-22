const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, config, claims } = require('./authFixture');
const { first, second, third, admin, member, nextProject } = require('./taskFixture');
const logs = require('./logFixture');
const { DatabaseError } = require('../database/errors');

test('session rotates, verifies the current user, is private and cannot survive logout', async t => {
  const { request, identities } = await setup(t);
  for (const path of ['health/database', 'projects', 'users', 'tasks', 'logs', 'dashboard/summary', 'auth/me']) {
    assert.equal((await request(path)).status, 401);
  }
  const before = await request('auth/challenge', 'POST', {});
  const { nonce } = before.body.data;
  identities.set('fixture', claims(admin, nonce));
  const result = await request('auth/google', 'POST', { credential: 'fixture' });
  assert.equal(result.status, 200);
  assert.notEqual(before.cookie, result.cookie);
  const header = result.headers.get('set-cookie');
  assert.match(header, /HttpOnly/);
  assert.match(header, /SameSite=Strict/);
  assert.equal(result.headers.get('cache-control'), 'no-store');
  assert.deepEqual((await request('auth/me')).body.data, admin);
  assert.equal((await request('users')).body.data.items.some(u => 'googleSub' in u), false);
  assert.equal((await request('auth/logout', 'POST', {})).status, 200);
  assert.equal((await request('auth/me', 'GET', undefined, { Cookie: result.cookie })).status, 401);
});

for (const [label, change, expected] of [
  ['issuer', { iss: 'invalid' }, 401], ['audience', { aud: 'other' }, 401],
  ['expired', { exp: 1 }, 401], ['nonce', { nonce: 'other' }, 401],
  ['email verification', { email_verified: false }, 401], ['empty subject', { sub: '' }, 401],
  ['unregistered', { email: 'absent@example.org' }, 403], ['third party without prebinding', { hd: undefined }, 403],
]) test('rejects ' + label, async t => {
  const { login, request } = await setup(t);
  assert.equal((await login(member, change)).status, expected);
  assert.equal((await request('auth/me')).status, 401);
});

test('missing configuration, verification failure and database failures cannot grant access', async t => {
  const absent = await setup(t, { config: { ...config(), SESSION_SECRET: '' } });
  assert.equal((await absent.request('projects')).status, 503);
  assert.equal((await absent.request('health')).status, 200);
  const invalid = await setup(t, { verify: async () => { throw new Error('private diagnostic'); } });
  const result = await invalid.login();
  assert.equal(result.status, 401);
  assert.doesNotMatch(JSON.stringify(result.body), /diagnostic/);
  const down = await setup(t);
  down.repositories.users.getAll = async () => { throw new DatabaseError('DATABASE_UNAVAILABLE'); };
  assert.equal((await down.login()).status, 503);
});

test('origin and non-simple header required before challenge, writes and logout', async t => {
  const { login, request } = await setup(t);
  assert.equal((await request('auth/challenge', 'POST', {}, { Origin: 'https://example.org' })).status, 403);
  await login(admin);
  for (const path of ['projects', 'auth/logout']) {
    assert.equal((await request(path, 'POST', {}, { 'X-WildTasks': '' })).status, 403);
    assert.equal((await request(path, 'POST', {}, { Origin: '' })).status, 403);
  }
  assert.equal((await request('auth/me')).status, 200);
});

test('login challenge is rate limited and expires', async t => {
  const { request, advance } = await setup(t, { limit: 1 });
  assert.equal((await request('auth/challenge', 'POST', {})).status, 200);
  assert.equal((await request('auth/challenge', 'POST', {})).status, 429);
  advance(300001);
  assert.equal((await request('auth/google', 'POST', { credential: 'fixture' })).status, 401);
});

test('concurrent first links have only one winner and cannot transfer by email', async t => {
  const { browser, repositories } = await setup(t);
  const results = await Promise.all(['one', 'two'].map(sub => browser().login(member, { sub })));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 403]);
  const saved = await repositories.users.getById(member.userId);
  assert.ok(saved.lastLoginAt);
  assert.equal((await browser().login(admin, { sub: saved.googleSub })).status, 403);
  assert.equal((await browser().login(member, { sub: saved.googleSub, hd: undefined })).status, 200);
  await repositories.users.update(admin.userId, { googleSub: saved.googleSub });
  assert.equal((await browser().login(member, { sub: saved.googleSub })).status, 403);
});

for (const reason of ['absolute expiry', 'disabled', 'deleted', 'role change']) {
  test('invalidates session after ' + reason, async t => {
    const { request, login, repositories, advance, browser } = await setup(t);
    assert.equal((await login()).status, 200);
    if (reason === 'absolute expiry') advance(8 * 3600000);
    if (reason === 'disabled') {
      await repositories.users.update(member.userId, { isActive: false });
      assert.equal((await browser().login()).status, 403);
    }
    if (reason === 'deleted') await repositories.users.delete(member.userId);
    if (reason === 'role change') await repositories.users.update(member.userId, { type: 'admin' });
    assert.equal((await request('tasks')).status, 401);
  });
}

test('personal scope precedes search, paging, details and dashboard totals', async t => {
  const { login, request } = await setup(t);
  await login();
  assert.equal((await request('users')).status, 403);
  assert.equal((await request('projects?limit=1')).body.data.pagination.totalItems, 1);
  assert.equal((await request('projects/' + nextProject.projectId)).status, 404);
  assert.equal((await request('tasks?limit=1')).body.data.pagination.totalItems, 2);
  assert.equal((await request('tasks?search=Water')).body.data.pagination.totalItems, 0);
  assert.equal((await request('tasks/' + third.taskId)).status, 404);
  assert.deepEqual((await request('tasks/' + first.taskId)).body.data.userIds, [member.userId]);
  assert.equal((await request('dashboard/summary?userId=' + admin.userId)).status, 403);
  const result = (await request('dashboard/summary')).body.data;
  assert.deepEqual(result.summary, { totalTasks: 2, totalUsers: 1, totalProjects: 1, totalLogs: 1 });
  assert.ok(!JSON.stringify(result).includes(admin.email));
  assert.equal((await request('dashboard/summary?projectId=' + nextProject.projectId)).body.data.tasks.total, 0);
});

test('progress alone is writable on currently assigned tasks, including shared work', async t => {
  const { login, request, repositories } = await setup(t);
  await login();
  const path = 'tasks/' + first.taskId;
  for (const name of ['taskName', 'userIds', 'taskType', 'taskFreq', 'projectId', 'startDate', 'endDate', 'desc']) {
    assert.equal((await request(path, 'PUT', { [name]: first[name] })).status, 403);
  }
  for (const resource of ['users', 'tasks', 'projects']) assert.equal((await request(resource, 'POST', {})).status, 403);
  assert.equal((await request(path, 'DELETE')).status, 403);
  assert.equal((await request(path, 'PUT', { taskCompletedPercentage: 100 })).body.data.taskStatus, 'Completed');
  assert.deepEqual((await repositories.tasks.getById(first.taskId)).userIds, first.userIds);
  await repositories.tasks.update(second.taskId, { userIds: [] });
  assert.equal((await request('tasks/' + second.taskId, 'PUT', { taskStatus: 'Hold' })).status, 404);
});

test('owned logs preserve attribution and legacy logs are admin-only', async t => {
  const { login, request, browser } = await setup(t);
  await login();
  const legacy = 'logs/' + logs.first.id;
  assert.equal((await request(legacy)).status, 404);
  assert.equal((await request(legacy, 'PUT', { desc: 'Other' })).status, 404);
  assert.equal((await request('logs', 'POST', { ...logs.input, createdBy: admin.userId })).status, 400);
  const created = (await request('logs', 'POST', logs.input)).body.data;
  assert.equal(created.createdBy, member.userId);
  assert.equal(created.createdAt, created.updatedAt);
  const path = 'logs/' + created.id;
  const changed = await request(path, 'PUT', { desc: 'Revised' });
  assert.equal(changed.body.data.createdAt, created.createdAt);
  assert.equal((await request(path, 'DELETE')).status, 403);
  const owner = browser();
  await owner.login(admin);
  assert.equal((await owner.request(legacy)).status, 200);
  const blocked = await owner.request('users/' + member.userId, 'DELETE');
  assert.equal(blocked.body.code, 'USER_HAS_LOGS');
});

test('admin fields protected and last active admin cannot be removed', async t => {
  const { request, login } = await setup(t);
  await login(admin);
  const path = 'users/' + admin.userId;
  for (const field of ['googleSub', 'lastLoginAt']) assert.equal((await request(path, 'PUT', { [field]: 'x' })).status, 400);
  assert.equal((await request(path, 'PUT', { email: 'another@example.com' })).status, 409);
  for (const patch of [{ type: 'user' }, { isActive: false }]) {
    assert.equal((await request(path, 'PUT', patch)).body.code, 'LAST_ADMIN');
  }
  assert.equal((await request(path, 'DELETE')).body.code, 'LAST_ADMIN');
});

test('concurrent admin deactivations retain a linked administrator', async t => {
  const { repositories, browser } = await setup(t);
  await repositories.users.update(member.userId, { type: 'admin' });
  const a = browser(), b = browser();
  await a.login(admin);
  await b.login(member);
  const responses = await Promise.all([a.request('users/' + admin.userId, 'PUT', { isActive: false }),
    b.request('users/' + member.userId, 'PUT', { isActive: false })]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
  assert.equal((await repositories.users.getAll()).filter(u => u.isActive).length, 1);
});

test('server refuses a stale cookie even if the browser retains it past the idle limit', async t => {
  const session = await setup(t, { config: { ...config(), SESSION_IDLE_TIMEOUT_MINUTES: '1' } });
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  assert.equal((await session.login()).status, 200);
  t.mock.timers.tick(61000);
  assert.equal((await session.request('auth/me')).status, 401);
});

test('admin deactivation then reactivation never revives an old session', async t => {
  const { browser } = await setup(t);
  const a = browser(), b = browser();
  await a.login(admin);
  await b.login(member);
  for (const isActive of [false, true]) {
    assert.equal((await a.request('users/' + member.userId, 'PUT', { isActive })).status, 200);
  }
  assert.equal((await b.request('auth/me')).status, 401);
});

test('log owned by a different account cannot be read or edited and cannot influence personal counts', async t => {
  const { request, login, repositories } = await setup(t);
  const log = await repositories.logs.create({ ...logs.input, createdBy: admin.userId });
  await login();
  const path = 'logs/' + log.id;
  assert.equal((await request(path)).status, 404);
  assert.equal((await request(path, 'PUT', { desc: 'Changed' })).status, 404);
  assert.equal((await request('logs?limit=1')).body.data.pagination.totalItems, 1);
  assert.equal((await request('dashboard/summary')).body.data.summary.totalLogs, 1);
});
