const tasks = require('./taskFixture');
const projects = require('./projectFixture');
const users = require('./userFixture');
const logs = require('./logFixture');

const clock = () => new Date('2027-01-11T23:59:59.000Z');

function sample() {
  return {
    projects: [tasks.project, { ...tasks.nextProject, status: 'In progress' }, projects.third],
    users: [tasks.admin, tasks.member, users.third],
    tasks: tasks.all,
    logs: [logs.zero, logs.third],
  };
}

function repositories(records = sample()) {
  return Object.fromEntries(['projects', 'users', 'tasks', 'logs'].map(key =>
    [key, { getAll: async () => records[key] ?? [] }]));
}

module.exports = { sample, repositories, clock };
