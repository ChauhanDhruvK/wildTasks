const schemas = require('../database/schemas/sheetSchemas');
const { DatabaseError } = require('../database/errors');

const day = 86400000;
const previewSize = 5;
const ratio = (sum, count) => count ? Math.round(sum * 10 / count) / 10 : null;
const byName = (key) => (a, b) => a[key].localeCompare(b[key], 'en');

function distribution(records, key, options) {
  const counts = new Map(options?.map(label => [label, 0]));
  for (const record of records) {
    const label = record[key].trim();
    if (options && !counts.has(label)) throw new DatabaseError('INVALID_RECORD');
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const rows = Array.from(counts, ([label, count]) => ({ label, count }));
  return options ? rows : rows.sort((a, b) => b.count - a.count || byName('label')(a, b));
}

function logMetrics(logs) {
  const withLocation = logs.filter(log => Number.isFinite(log.lat) && Number.isFinite(log.long)
    && Math.abs(log.lat) <= 90 && Math.abs(log.long) <= 180).length;
  const withPhoto = logs.filter(log => log.photo?.trim()).length;
  return {
    withLocation, withoutLocation: logs.length - withLocation, withPhoto, withoutPhoto: logs.length - withPhoto,
    divisions: distribution(logs, 'div'), ranges: distribution(logs, 'range'),
    types: distribution(logs, 'logType'), subtypes: distribution(logs, 'logSubType'),
  };
}

function daysFromToday(date, midnight) {
  const due = Date.parse(date + 'T00:00:00Z');
  if (!Number.isFinite(due) || new Date(due).toISOString().slice(0, 10) !== date) {
    throw new DatabaseError('INVALID_RECORD');
  }
  return (due - midnight) / day;
}

function taskMetrics(tasks, projects, users, asOfDate) {
  const midnight = Date.parse(asOfDate + 'T00:00:00Z');
  const deadlines = { overdue: 0, today: 0, upcoming: 0, later: 0 };
  const overdue = [];
  const upcoming = [];
  let sum = 0;
  let completed = 0;
  let assigned = 0;

  for (const task of tasks) {
    const { taskName, taskStatus, endDate, taskCompletedPercentage: progress, userIds, projectId } = task;
    if (!Number.isInteger(progress) || progress < 0 || progress > 100 || !Array.isArray(userIds)) {
      throw new DatabaseError('INVALID_RECORD');
    }
    const project = projects.get(projectId);
    const done = taskStatus === 'Completed';
    const days = daysFromToday(endDate, midnight);
    sum += progress;
    if (userIds.length) assigned++;
    if (done) completed++;
    else {
      const bucket = days < 0 ? 'overdue' : days === 0 ? 'today' : days <= 7 ? 'upcoming' : 'later';
      deadlines[bucket]++;
      if (bucket === 'overdue' || bucket === 'upcoming') {
        const panel = days < 0 ? overdue : upcoming;
        panel.push({ taskName, projectName: project?.projectName ?? null, endDate,
          days: Math.abs(days), taskStatus, progress });
      }
    }
    if (project) {
      project.total++;
      project[done ? 'completed' : 'pending']++;
      project.sum += progress;
    }
    for (const id of new Set(userIds)) {
      const person = users.get(id);
      if (!person) continue;
      person.total++;
      person[done ? 'completed' : 'pending']++;
      if (!done && days < 0) person.overdue++;
    }
  }
  const preview = rows => rows.sort((a, b) => byName('endDate')(a, b) || byName('taskName')(a, b))
    .slice(0, previewSize);
  const total = tasks.length;
  return {
    total, completed, pending: total - completed, assigned, unassigned: total - assigned,
    completionRate: ratio(completed * 100, total), averageCompletion: ratio(sum, total),
    statuses: distribution(tasks, 'taskStatus', schemas.tasks.fields.taskStatus.options),
    frequencies: distribution(tasks, 'taskFreq', schemas.tasks.fields.taskFreq.options),
    types: distribution(tasks, 'taskType'), deadlines,
    overdue: preview(overdue), upcoming: preview(upcoming),
  };
}

function createDashboardService(repositories, clock = () => new Date()) {
  async function getDashboardSummary({ projectId, userId, taskStatus } = {}) {
    const [projects, users, tasks, logs] = await Promise.all([
      repositories.projects.getAll(), repositories.users.getAll(),
      repositories.tasks.getAll(), repositories.logs.getAll(),
    ]);
    const generatedAt = clock().toISOString();
    const asOfDate = generatedAt.slice(0, 10);
    const projectMap = new Map(projects.map(({ projectId, projectName, status, startDate, endDate }) =>
      [projectId, { projectId, projectName, status, startDate, endDate, total: 0, completed: 0, pending: 0, sum: 0 }]));
    const userMap = new Map(users.map(({ userId, email, type }) =>
      [userId, { userId, email, type, total: 0, completed: 0, pending: 0, overdue: 0 }]));
    const linked = new Set();
    const assigned = new Set();
    const matches = tasks.filter(task => {
      if (projectMap.has(task.projectId)) linked.add(task.projectId);
      for (const id of task.userIds) if (userMap.has(id)) assigned.add(id);
      return (!projectId || task.projectId === projectId) && (!userId || task.userIds.includes(userId))
        && (!taskStatus || task.taskStatus === taskStatus);
    });
    const metrics = taskMetrics(matches, projectMap, userMap, asOfDate);
    const statuses = distribution(projects, 'status', schemas.projects.fields.status.options);
    const completed = statuses.find(row => row.label === 'Completed').count;
    const admins = users.filter(user => user.type === 'admin').length;
    const regular = users.filter(user => user.type === 'user').length;
    if (admins + regular !== users.length) throw new DatabaseError('INVALID_RECORD');
    return {
      generatedAt, asOfDate,
      summary: { totalProjects: projects.length, totalUsers: users.length, totalTasks: tasks.length, totalLogs: logs.length },
      projects: {
        statuses, completed, active: statuses.find(row => row.label === 'In progress').count,
        completionRate: ratio(completed * 100, projects.length),
        withTasks: linked.size, withoutTasks: projects.length - linked.size,
        progress: Array.from(projectMap.values(), ({ sum, ...row }) =>
          ({ ...row, averageCompletion: ratio(sum, row.total) })).sort(byName('projectName')),
      },
      tasks: metrics,
      users: {
        admins, regular, withTasks: assigned.size, withoutTasks: users.length - assigned.size,
        workload: [...userMap.values()].sort(byName('email')),
      },
      fieldLogs: logMetrics(logs),
    };
  }
  return { getDashboardSummary };
}

module.exports = { createDashboardService };
