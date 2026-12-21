const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createDashboardService } = require('../services/dashboardService');
const { repositories, sample, clock } = require('./dashboardFixture');
const { first, second, third, missingId, admin, member } = require('./taskFixture');
const summary = (records, query, now = clock) =>
  createDashboardService(repositories(records), now).getDashboardSummary(query);

test('empty snapshot has zero totals, no previews and undefined rates represented by null', async () => {
  const data = await summary({});
  assert.deepEqual(Object.values(data.summary), [0, 0, 0, 0]);
  assert.equal(data.tasks.completionRate, null);
  assert.equal(data.tasks.averageCompletion, null);
  assert.equal(data.projects.completionRate, null);
  assert.deepEqual(data.tasks.upcoming, []);
  assert.equal(data.tasks.statuses.length, 4);
  assert.ok(data.tasks.statuses.every(row => row.count === 0));
});

test('global counts and stored statuses remain separate from calculated progress', async () => {
  const { summary, projects, tasks } = await createDashboardService(repositories(), clock).getDashboardSummary();
  assert.deepEqual(summary, { totalProjects: 3, totalUsers: 3, totalTasks: 3, totalLogs: 2 });
  assert.deepEqual(projects.statuses.map(row => row.count), [0, 1, 1, 1]);
  assert.deepEqual([projects.active, projects.completed, projects.completionRate], [1, 1, 33.3]);
  assert.deepEqual([projects.withTasks, projects.withoutTasks], [2, 1]);
  assert.deepEqual(projects.progress.map(row => row.averageCompletion), [100, 6, null]);
  assert.equal(projects.progress[1].status, 'Hold');
  assert.deepEqual(tasks.statuses.map(row => row.count), [0, 1, 1, 1]);
  assert.deepEqual(tasks.frequencies.map(row => row.count), [2, 1, 0, 0]);
  assert.deepEqual(tasks.types[0], { label: 'Field work', count: 2 });
  assert.deepEqual([tasks.pending, tasks.completed, tasks.averageCompletion, tasks.completionRate], [2, 1, 37.3, 33.3]);
});

test('one global task can contribute once to each workload', async () => {
  const { tasks, users } = await summary();
  assert.deepEqual([tasks.assigned, tasks.unassigned], [2, 1]);
  assert.deepEqual([users.admins, users.regular, users.withTasks, users.withoutTasks], [2, 1, 2, 1]);
  assert.deepEqual(users.workload.map(u => [u.total, u.pending, u.completed, u.overdue]),
    [[2, 2, 0, 1], [0, 0, 0, 0], [1, 1, 0, 1]]);
});

test('zero pair counts and blank subtype stays in distribution without exposing raw observations', async () => {
  const { fieldLogs: logs } = await summary();
  assert.deepEqual([logs.withLocation, logs.withoutLocation, logs.withPhoto, logs.withoutPhoto], [1, 1, 1, 1]);
  assert.equal(logs.divisions.length, 2);
  assert.equal(logs.ranges[0].count, 2);
  assert.equal(logs.types[0].count, 2);
  assert.ok(logs.subtypes.some(row => row.label === '' && row.count === 1));
});

for (const today of ['2028-02-28', '2027-12-31', '2027-04-30']) {
  test('UTC deadline boundaries starting ' + today, async () => {
    const now = new Date(today + 'T23:59:59.999Z');
    const offset = n => new Date(now.getTime() + n * 86400000).toISOString().slice(0, 10);
    const pending = [7, -1, 0, 8, 1, -4].map(n => ({ ...second, endDate: offset(n) }));
    const closed = pending.map(task => ({ ...third, endDate: task.endDate }));
    const data = await summary({ ...sample(), tasks: pending.concat(closed) }, {}, () => now);
    assert.equal(data.asOfDate, today);
    assert.deepEqual(data.tasks.deadlines, { overdue: 2, today: 1, upcoming: 2, later: 1 });
    assert.deepEqual(data.tasks.overdue.map(t => t.days), [4, 1]);
    assert.deepEqual(data.tasks.upcoming.map(t => t.days), [1, 7]);
    assert.equal(data.users.workload[0].overdue, 2);
  });
}

test('combined filters narrow task measures only and retain co-assignees', async () => {
  const data = await summary(sample(), { projectId: first.projectId, taskStatus: 'In progress', userId: admin.userId });
  assert.equal(data.tasks.total, 1);
  assert.equal(data.summary.totalTasks, 3);
  assert.equal(data.projects.progress[1].averageCompletion, 2);
  assert.equal(data.users.workload.find(u => u.userId === member.userId).total, 1);
  const none = await summary(sample(), { userId: missingId });
  assert.equal(none.tasks.total, 0);
  assert.deepEqual(none.fieldLogs, data.fieldLogs);
  assert.deepEqual(none.summary, data.summary);
});

test('orphaned tasks remain global without fabricated related records', async () => {
  const data = await summary({ tasks: [first] });
  assert.equal(data.tasks.overdue[0].projectName, null);
  assert.equal(data.tasks.total, 1);
  assert.equal(data.users.workload.length, 0);
  assert.equal(data.projects.withTasks, 0);
});

test('all rows are scanned once per repository, only previews are capped', async () => {
  const repos = repositories({ tasks: Array.from({ length: 123 }, () => first) });
  let reads = 0;
  for (const repo of Object.values(repos)) {
    const getAll = repo.getAll;
    repo.getAll = async () => { reads++; return getAll(); };
  }
  const data = await createDashboardService(repos, clock).getDashboardSummary();
  assert.equal(reads, 4);
  assert.equal(data.tasks.deadlines.overdue, 123);
  assert.equal(data.tasks.overdue.length, 5);
});

test('rejects corrupt progress and invalid deadline instead of reporting made-up values', async () => {
  for (const patch of [{ endDate: '2027-02-29' }, { taskCompletedPercentage: 101 }]) {
    await assert.rejects(summary({ tasks: [{ ...first, ...patch }] }), { code: 'INVALID_RECORD' });
  }
});
