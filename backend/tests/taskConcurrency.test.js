const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseError } = require('../database/errors');
const { setup, services, offline, input, first, ids, project, admin } = require('./taskFixture');

const projectId = project.projectId;
const taskId = first.taskId;
const assigned = { ...input, userIds: ids };

// Stop the first operation after its checks and before its write. Submit the
// competing operation while the first is suspended, then release it explicitly.
function pauseWrite(t, repository, method) {
  const entered = Promise.withResolvers();
  const gate = Promise.withResolvers();
  const write = repository[method].bind(repository);
  t.mock.method(repository, method, async (...args) => {
    entered.resolve();
    await gate.promise;
    return write(...args);
  });
  return { entered: entered.promise, release: gate.resolve };
}

for (const [store, service, method, key, blocked, absent] of [
  ['projects', 'projectService', 'deleteProject', projectId, 'PROJECT_HAS_TASKS', 'PROJECT_NOT_FOUND'],
  ['users', 'userService', 'deleteUser', ids[1], 'USER_ASSIGNED_TO_TASKS', 'ASSIGNED_USER_NOT_FOUND'],
]) {
  test('task creation first blocks concurrent deletion from ' + store, async (t) => {
    const ctx = setup();
    const gate = pauseWrite(t, ctx.tasks, 'create');
    const creating = ctx.taskService.createTask(assigned);
    await gate.entered;
    const deleting = services(ctx)[service][method](key);
    gate.release();
    await creating;
    await assert.rejects(deleting, { code: blocked });
    assert.ok(await ctx[store].getById(key));
    assert.equal(await ctx.tasks.count(), 1);
  });

  test('deletion first prevents a dangling task reference to ' + store, async (t) => {
    const ctx = setup();
    const gate = pauseWrite(t, ctx[store], 'delete');
    const deleting = ctx[service][method](key);
    await gate.entered;
    const creating = ctx.taskService.createTask(assigned);
    gate.release();
    await deleting;
    await assert.rejects(creating, { code: absent });
    assert.equal(await ctx.tasks.count(), 0);
  });
}

test('reassignment to a user prevents concurrent deletion of that user', async (t) => {
  const ctx = setup([{ ...first, userIds: [ids[0]] }]);
  const gate = pauseWrite(t, ctx.tasks, 'update');
  const updating = ctx.taskService.updateTask(taskId, { userIds: [ids[1]] });
  await gate.entered;
  const deleting = ctx.userService.deleteUser(ids[1]);
  gate.release();
  await updating;
  await assert.rejects(deleting, { code: 'USER_ASSIGNED_TO_TASKS' });
  assert.deepEqual((await ctx.tasks.getById(taskId)).userIds, [ids[1]]);
});

test('project shrink first forces a waiting task update to validate the new project range', async (t) => {
  const ctx = setup([first]);
  const gate = pauseWrite(t, ctx.projects, 'update');
  const shrinking = ctx.projectService.updateProject(projectId, { endDate: first.endDate });
  await gate.entered;
  const changing = ctx.taskService.updateTask(taskId, { endDate: '2027-01-15' });
  gate.release();
  await shrinking;
  await assert.rejects(changing, { code: 'TASK_DATE_OUTSIDE_PROJECT' });
  assert.deepEqual(await ctx.tasks.getById(taskId), first);
});

test('a waiting project shrink sees task dates from the preceding task write', async (t) => {
  const ctx = setup();
  const gate = pauseWrite(t, ctx.tasks, 'create');
  const creating = ctx.taskService.createTask(input);
  await gate.entered;
  const shrinking = ctx.projectService.updateProject(projectId, { startDate: '2027-01-06' });
  gate.release();
  await creating;
  await assert.rejects(shrinking, { code: 'PROJECT_DATE_CONFLICT' });
  assert.deepEqual(await ctx.projects.getById(projectId), project);
});

test('concurrent partial updates re-read latest progress and dates while reads remain available', async (t) => {
  const ctx = setup([first]);
  const gate = pauseWrite(t, ctx.tasks, 'update');
  const completing = ctx.taskService.updateTask(taskId, { taskStatus: 'Completed', startDate: '2027-01-08' });
  await gate.entered;
  const hold = ctx.taskService.updateTask(taskId, { taskStatus: 'Hold' });
  const shorten = ctx.taskService.updateTask(taskId, { endDate: '2027-01-07' });
  const rename = ctx.taskService.updateTask(taskId, { taskName: 'New' });
  const outcomes = Promise.allSettled([hold, shorten, rename]);
  assert.deepEqual(await ctx.taskService.getTaskById(taskId), first);
  assert.equal((await ctx.taskService.getAllTasks()).items.length, 1);
  gate.release();
  await completing;
  const [held, shortened, renamed] = await outcomes;
  assert.equal(held.reason.code, 'TASK_PROGRESS_CONFLICT');
  assert.equal(shortened.reason.code, 'VALIDATION_ERROR');
  assert.deepEqual(renamed.value, { ...first, taskStatus: 'Completed', taskCompletedPercentage: 100,
    startDate: '2027-01-08', taskName: 'New' });
});

test('deletion releases the relationship before the queued parent deletion checks tasks', async (t) => {
  const ctx = setup([first]);
  const gate = pauseWrite(t, ctx.tasks, 'delete');
  const task = ctx.taskService.deleteTask(taskId);
  await gate.entered;
  const parent = ctx.projectService.deleteProject(projectId);
  gate.release();
  assert.equal((await task).deleted, true);
  assert.equal((await parent).deleted, true);
});

test('a failed write releases the queue without an implicit retry', async (t) => {
  const ctx = setup();
  const create = t.mock.method(ctx.tasks, 'create');
  create.mock.mockImplementationOnce(async () => { throw new DatabaseError('PERMISSION_DENIED'); });
  const [failed, succeeded] = await Promise.allSettled([
    ctx.taskService.createTask(input), ctx.taskService.createTask(input),
  ]);
  assert.equal(failed.reason.code, 'PERMISSION_DENIED');
  assert.equal(succeeded.value.taskName, input.taskName);
  assert.equal(create.mock.callCount(), 2);
  assert.equal(await ctx.tasks.count(), 1);
});

test('independent email queue can finish while a task service write is suspended', async (t) => {
  const ctx = setup();
  const gate = pauseWrite(t, ctx.tasks, 'create');
  const creating = ctx.taskService.createTask(assigned);
  await gate.entered;
  const updated = await ctx.userService.updateUser(admin.userId, { email: 'new@example.org' });
  assert.equal(updated.email, 'new@example.org');
  gate.release();
  assert.deepEqual((await creating).userIds, ids);
});

test('offline Sheets write queue serializes email and task writes without circular acquisition', async (t) => {
  const sheet = offline();
  const { userService, taskService } = services(sheet.repositories);
  const gate = pauseWrite(t, sheet.spreadsheets.values, 'append');
  const creating = taskService.createTask(assigned);
  await gate.entered;
  const updating = userService.updateUser(admin.userId, { email: 'new@example.org' });
  const another = taskService.createTask(input);
  gate.release();
  const results = await Promise.all([creating, updating, another]);
  assert.equal(results[1].email, 'new@example.org');
  assert.equal(await sheet.repositories.tasks.count(), 2);
  assert.equal(sheet.writes.length, 3);
});
