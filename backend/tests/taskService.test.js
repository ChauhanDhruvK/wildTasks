const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseError } = require('../database/errors');
const {
  setup, first, second, third, all, input, ids, project, nextProject, missingId, admin, member,
} = require('./taskFixture');

const id = first.taskId;
const invalid = { code: 'VALIDATION_ERROR' };
const missing = { code: 'TASK_NOT_FOUND' };
const outside = { code: 'TASK_DATE_OUTSIDE_PROJECT' };
const conflict = { code: 'TASK_PROGRESS_CONFLICT' };
const unavailable = async () => { throw new DatabaseError('DATABASE_UNAVAILABLE'); };

test('empty task list has default page and zero totals', async () => {
  const { taskService } = setup();
  assert.deepEqual(await taskService.getAllTasks(), {
    items: [], pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 },
  });
});

test('task listing defaults to name ascending, lookup uses UUID', async () => {
  const { taskService } = setup(all);
  assert.deepEqual((await taskService.getAllTasks()).items, [second, first, third]);
  assert.deepEqual(await taskService.getTaskById(id), first);
});

test('missing task and invalid UUID fail on every item operation', async () => {
  const { taskService } = setup();
  for (const [key, error] of [[id, missing], ['1', invalid]]) {
    await assert.rejects(taskService.getTaskById(key), error);
    await assert.rejects(taskService.updateTask(key, { desc: 'New' }), error);
    await assert.rejects(taskService.deleteTask(key), error);
  }
});

test('creation trims fields, applies defaults, allows a held project and delegates the UUID', async (t) => {
  const { taskService, tasks, users } = setup();
  const write = t.mock.method(tasks, 'create');
  const scan = t.mock.method(users, 'getAll');
  const created = await taskService.createTask({
    ...input, taskName: ' Forest survey ', taskType: ' Field work ', taskFreq: ' Daily ',
  });
  const data = { ...input, desc: '', taskStatus: 'Yet to start', userIds: [], taskCompletedPercentage: 0 };
  assert.deepEqual(write.mock.calls[0].arguments, [data]);
  assert.match(created.taskId, /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  assert.deepEqual(created, { taskId: created.taskId, ...data });
  assert.equal(scan.mock.callCount(), 0);
  const repeat = await taskService.createTask(input);
  assert.notEqual(repeat.taskId, created.taskId);
  assert.equal(await tasks.count(), 2);
});

test('text limits, whitespace normalization, arbitrary categories and same-day endpoints are accepted', async () => {
  const { taskService } = setup();
  for (const date of [project.startDate, project.endDate]) {
    const result = await taskService.createTask({
      ...input, taskName: 'x'.repeat(150), taskType: 'y'.repeat(100), desc: ' ' + 'z'.repeat(2000) + ' ',
      startDate: date, endDate: date, taskStatus: ' Hold ', taskFreq: ' Yearly ',
    });
    assert.equal(result.desc.length, 2000);
    assert.equal(result.taskStatus, 'Hold');
    assert.equal(result.taskFreq, 'Yearly');
  }
});

for (const [label, bad] of [
  ['blank name', { taskName: ' ' }], ['long name', { taskName: 'x'.repeat(151) }],
  ['non-string name', { taskName: 22 }], ['long description', { desc: 'x'.repeat(2001) }],
  ['null description', { desc: null }], ['empty type', { taskType: '   ' }],
  ['long type', { taskType: 'x'.repeat(101) }], ['non-string type', { taskType: 1 }],
  ['short date', { startDate: '2027-1-01' }], ['timestamp', { endDate: '2027-01-10T00:00:00Z' }],
  ['impossible date', { startDate: '2027-02-29' }], ['reversed range', { endDate: '2027-01-01' }],
  ['unknown frequency', { taskFreq: 'Hourly' }], ['invalid status', { taskStatus: 'done' }],
  ['invalid project ID', { projectId: 'missing' }], ['invalid user ID', { userIds: ['1'] }],
  ['null user entry', { userIds: [null] }], ['null assignments', { userIds: null }],
  ['comma-separated IDs', { userIds: ids.join(',') }], ['encoded IDs', { userIds: JSON.stringify(ids) }],
  ['duplicate UUIDs', { userIds: [ids[0], ids[0]] }],
  ['case variants of one UUID', { userIds: [missingId, missingId.toUpperCase()] }],
  ['caller ID', { taskId: id }], ['extra field', { scheduled: true }],
  ['negative progress', { taskCompletedPercentage: -1 }], ['overflow', { taskCompletedPercentage: 101 }],
  ['numeric string', { taskCompletedPercentage: '10' }], ['fraction', { taskCompletedPercentage: 2.5 }],
  ['NaN', { taskCompletedPercentage: NaN }], ['infinity', { taskCompletedPercentage: Infinity }],
  ['boolean', { taskCompletedPercentage: true }], ['null progress', { taskCompletedPercentage: null }],
]) {
  test('rejects ' + label + ' on create and update without changing records', async () => {
    const { taskService, tasks } = setup([first]);
    await assert.rejects(taskService.createTask({ ...input, ...bad }), invalid);
    await assert.rejects(taskService.updateTask(id, bad), invalid);
    assert.deepEqual(await tasks.getAll(), [first]);
  });
}

test('100 assignments use a single user scan, 101 are rejected before lookup', async (t) => {
  const { taskService, users } = setup();
  const people = Array.from({ length: 101 }, (_, i) => ({
    userId: '40000000-0000-4000-8000-' + String(i).padStart(12, '0'),
  }));
  const scan = t.mock.method(users, 'getAll', async () => people);
  const userIds = people.map((user) => user.userId);
  const created = await taskService.createTask({ ...input, userIds: userIds.slice(0, 100) });
  assert.equal(created.userIds.length, 100);
  await assert.rejects(taskService.createTask({ ...input, userIds }), invalid);
  await assert.rejects(taskService.updateTask(created.taskId, { userIds }), invalid);
  assert.equal(scan.mock.callCount(), 1);
});

test('partial update preserves omissions, validates existing relationships and sends only the patch', async (t) => {
  const { taskService, tasks, users, projects } = setup([first]);
  const update = t.mock.method(tasks, 'update');
  const projectRead = t.mock.method(projects, 'getById');
  const userRead = t.mock.method(users, 'getAll');
  await assert.rejects(taskService.updateTask(id, {}), invalid);
  const task = await taskService.updateTask(id, { desc: '  Notes  ' });
  assert.deepEqual(task, { ...first, desc: 'Notes' });
  assert.deepEqual(update.mock.calls[0].arguments, [id, { desc: 'Notes' }]);
  assert.equal(projectRead.mock.callCount(), 1);
  assert.equal(userRead.mock.callCount(), 1);
});

test('single, multiple, replaced and cleared assignments support both user types', async () => {
  const { taskService } = setup();
  const task = await taskService.createTask({ ...input, userIds: [admin.userId] });
  assert.deepEqual(task.userIds, [admin.userId]);
  for (const userIds of [ids, [member.userId], []]) {
    const result = await taskService.updateTask(task.taskId, { userIds });
    assert.deepEqual(result.userIds, userIds);
  }
});

test('a missing project or any missing user prevents creation and update', async () => {
  const { tasks, taskService } = setup([first]);
  for (const [data, code] of [
    [{ projectId: missingId }, 'PROJECT_NOT_FOUND'],
    [{ userIds: [admin.userId, missingId] }, 'ASSIGNED_USER_NOT_FOUND'],
  ]) {
    await assert.rejects(taskService.createTask({ ...input, ...data }), { code });
    await assert.rejects(taskService.updateTask(id, data), { code });
  }
  assert.deepEqual(await tasks.getAll(), [first]);
});

for (const [store, method] of [['projects', 'getById'], ['users', 'getAll']]) {
  test('failed ' + store + ' lookup prevents writes even on unrelated patches', async (t) => {
    const context = setup([first]);
    t.mock.method(context[store], method, unavailable);
    const { taskService, tasks } = context;
    await assert.rejects(taskService.createTask({ ...input, userIds: ids }), { code: 'DATABASE_UNAVAILABLE' });
    await assert.rejects(taskService.updateTask(id, { desc: 'Change' }), { code: 'DATABASE_UNAVAILABLE' });
    assert.deepEqual(await tasks.getAll(), [first]);
  });
}

test('both project date boundaries apply on create, merged update and project reassignment', async () => {
  const { taskService } = setup([first]);
  for (const patch of [{ startDate: '2026-12-31' }, { endDate: '2027-02-01' },
    { projectId: nextProject.projectId }]) {
    await assert.rejects(taskService.createTask({ ...input, ...patch }), outside);
    await assert.rejects(taskService.updateTask(id, patch), outside);
  }
  await assert.rejects(taskService.updateTask(id, { startDate: '2027-01-11' }), invalid);
  const patch = { projectId: nextProject.projectId, startDate: '2027-02-01', endDate: '2027-02-28' };
  assert.deepEqual(await taskService.updateTask(id, patch), { ...first, ...patch });
});

test('project dates must contain every related task and never rewrite tasks', async () => {
  const { projectService, tasks, projects } = setup(all);
  for (const patch of [{ startDate: '2027-01-03' }, { endDate: '2027-01-14' }]) {
    await assert.rejects(projectService.updateProject(project.projectId, patch), { code: 'PROJECT_DATE_CONFLICT' });
  }
  assert.deepEqual(await projects.getById(project.projectId), project);
  const dates = { startDate: second.startDate, endDate: second.endDate };
  assert.deepEqual(await projectService.updateProject(project.projectId, dates), { ...project, ...dates });
  assert.deepEqual(await tasks.getAll(), all);
});

test('failed assignment scan blocks project date edits but leaves name edits available', async (t) => {
  const { projectService, tasks, projects } = setup([first]);
  t.mock.method(tasks, 'findByField', unavailable);
  await assert.rejects(projectService.updateProject(project.projectId, { endDate: '2027-01-25' }),
    { code: 'DATABASE_UNAVAILABLE' });
  assert.deepEqual(await projects.getById(project.projectId), project);
  const result = await projectService.updateProject(project.projectId, { projectName: 'Renamed' });
  assert.equal(result.projectName, 'Renamed');
});

test('assigned projects and users are protected and task deletion affects only the selected task', async () => {
  const { projectService, userService, taskService, projects, tasks, users, logs } = setup(all);
  const before = await Promise.all([projects.getAll(), users.getAll(), logs.getAll()]);
  await assert.rejects(projectService.deleteProject(first.projectId), { code: 'PROJECT_HAS_TASKS' });
  await assert.rejects(userService.deleteUser(ids[1]), { code: 'USER_ASSIGNED_TO_TASKS' });
  assert.deepEqual(await taskService.deleteTask(id), { id, deleted: true });
  assert.deepEqual(await tasks.getAll(), [second, third]);
  assert.deepEqual(await Promise.all([projects.getAll(), users.getAll(), logs.getAll()]), before);
});

test('row disappearance on update or delete returns TASK_NOT_FOUND', async (t) => {
  const { taskService, tasks } = setup([first]);
  const gone = async () => { throw new DatabaseError('RECORD_NOT_FOUND'); };
  t.mock.method(tasks, 'update', gone);
  t.mock.method(tasks, 'delete', gone);
  await assert.rejects(taskService.updateTask(id, { taskName: 'New' }), missing);
  await assert.rejects(taskService.deleteTask(id), missing);
});

const progress = (taskStatus, taskCompletedPercentage) => ({ taskStatus, taskCompletedPercentage });
const fields = (task) => progress(task.taskStatus, task.taskCompletedPercentage);
const start = 'Yet to start';
const active = 'In progress';
const hold = 'Hold';
const done = 'Completed';

for (const [status, allowed, rejected] of [
  [start, [0], [1, 99, 100]], [active, [0, 1, 99], [100]],
  [hold, [0, 1, 99], [100]], [done, [100], [0, 1, 99]],
]) {
  test('explicit percentages for ' + status + ' must agree on both create and update', async () => {
    const { taskService, tasks } = setup([first]);
    for (const percent of allowed) {
      const pair = progress(status, percent);
      assert.deepEqual(fields(await taskService.createTask({ ...input, ...pair })), pair);
      assert.deepEqual(fields(await taskService.updateTask(id, pair)), pair);
    }
    const snapshot = await tasks.getAll();
    for (const percent of rejected) {
      const pair = progress(status, percent);
      await assert.rejects(taskService.createTask({ ...input, ...pair }), conflict);
      await assert.rejects(taskService.updateTask(id, pair), conflict);
    }
    assert.deepEqual(await tasks.getAll(), snapshot);
  });
}

test('creation derives a consistent pair when only one field is supplied', async () => {
  const { taskService } = setup();
  for (const [status, percent] of [[start, 0], [active, 0], [hold, 0], [done, 100]]) {
    const result = await taskService.createTask({ ...input, taskStatus: status });
    assert.deepEqual(fields(result), progress(status, percent));
  }
  for (const [percent, status] of [[0, start], [1, active], [99, active], [100, done]]) {
    const result = await taskService.createTask({ ...input, taskCompletedPercentage: percent });
    assert.deepEqual(fields(result), progress(status, percent));
  }
});

for (const [before, current, expected] of [
  [start, 0, [start, active, active, done]],
  [active, 36, [active, active, active, done]],
  [hold, 75, [hold, hold, hold, done]],
  [done, 100, [start, active, active, done]],
]) {
  test('percentage-only updates from ' + before + ' handle 0, 1, 99 and 100', async () => {
    for (const [i, percent] of [0, 1, 99, 100].entries()) {
      const { taskService } = setup([{ ...first, ...progress(before, current) }]);
      const result = await taskService.updateTask(id, { taskCompletedPercentage: percent });
      assert.deepEqual(fields(result), progress(expected[i], percent));
    }
  });
}

test('status changes preserve valid percentages, derive endpoints and require explicit progress to reopen', async (t) => {
  const { taskService, tasks } = setup([first]);
  const update = t.mock.method(tasks, 'update');
  const change = (taskStatus) => taskService.updateTask(id, { taskStatus });
  assert.deepEqual(fields(await change(hold)), progress(hold, 2));
  assert.deepEqual(update.mock.calls[0].arguments, [id, { taskStatus: hold }]);
  assert.deepEqual(fields(await change(active)), progress(active, 2));
  assert.deepEqual(fields(await change(done)), progress(done, 100));
  assert.deepEqual(update.mock.calls[2].arguments, [id, progress(done, 100)]);
  for (const status of [active, hold]) await assert.rejects(change(status), conflict);
  assert.deepEqual(fields(await taskService.updateTask(id, progress(hold, 99))), progress(hold, 99));
  assert.deepEqual(fields(await change(start)), progress(start, 0));
  await change(done);
  assert.deepEqual(fields(await change(start)), progress(start, 0));
});

for (const [label, query, expected] of [
  ['name search', { search: 'ForEST' }, [first]],
  ['description search', { search: '  CANOPY  ' }, [first]],
  ['type search', { search: 'offICE' }, [second]],
  ['exact type', { taskType: 'Field work' }, [first, third]],
  ['project', { projectId: project.projectId }, [second, first]],
  ['assigned user', { userId: admin.userId }, [first]],
  ['second array member', { userId: member.userId }, [second, first]],
  ['unmatched user', { userId: missingId }, []],
  ['unmatched project', { projectId: missingId }, []],
  ['normalized status', { taskStatus: ' Hold ' }, [second]],
  ['normalized frequency', { taskFreq: ' Daily ' }, [first, third]],
  ['inclusive percentage range', { minPercentage: 2, maxPercentage: 10 }, [second, first]],
  ['zero maximum', { maxPercentage: 0 }, []],
  ['100 minimum', { minPercentage: 100 }, [third]],
  ['numeric ordering', { sortBy: 'taskCompletedPercentage' }, [first, second, third]],
  ['descending percentages', { sortBy: 'taskCompletedPercentage', sortOrder: 'desc' }, [third, second, first]],
  ['start date', { sortBy: 'startDate' }, [second, first, third]],
  ['end date', { sortBy: 'endDate' }, [first, second, third]],
  ['type order', { sortBy: 'taskType' }, [first, third, second]],
  ['status order', { sortBy: 'taskStatus' }, [third, second, first]],
  ['frequency order and ascending ID ties', { sortBy: 'taskFreq', sortOrder: 'desc' }, [second, first, third]],
]) {
  test('listing supports ' + label, async () => {
    const { taskService } = setup([third, second, first]);
    const result = await taskService.getAllTasks(query);
    assert.deepEqual(result.items, expected);
    assert.equal(result.pagination.totalItems, expected.length);
    assert.equal(result.pagination.totalPages, expected.length ? 1 : 0);
  });
}

test('combined filters and sorted paging use one scan without loading project or user data', async (t) => {
  const { taskService, tasks, users, projects } = setup(all);
  t.mock.method(users, 'getAll', unavailable);
  t.mock.method(projects, 'getById', unavailable);
  const read = t.mock.method(tasks, '_readRecords');
  const query = { search: 'e', userId: ids[1], projectId: project.projectId, minPercentage: 1,
    maxPercentage: 75, sortBy: 'taskCompletedPercentage', limit: 1, page: 2 };
  assert.deepEqual(await taskService.getAllTasks(query), {
    items: [second], pagination: { page: 2, limit: 1, totalItems: 2, totalPages: 2 },
  });
  assert.equal(read.mock.callCount(), 1);
  assert.deepEqual(await taskService.getAllTasks({ ...query, page: 3 }), {
    items: [], pagination: { page: 3, limit: 1, totalItems: 2, totalPages: 2 },
  });
});
