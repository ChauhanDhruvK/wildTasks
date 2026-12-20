const InMemoryRepository = require('../database/repositories/inMemoryRepository');
const schemas = require('../database/schemas/sheetSchemas');
const projects = require('./projectFixture');
const users = require('./userFixture');
const { fixture } = require('./repositoryFixture');
const { createTaskService } = require('../services/taskService');
const { createProjectService } = require('../services/projectService');
const { createUserService } = require('../services/userService');

const project = projects.first;
const nextProject = projects.second;
const admin = users.first;
const member = users.second;
const ids = [admin.userId, member.userId];
const missingId = 'f0000000-0000-4000-8000-000000000999';
const input = {
  taskName: 'Forest survey', taskType: 'Field work', startDate: '2027-01-05', endDate: '2027-01-10',
  taskFreq: 'Daily', projectId: project.projectId,
};
const first = {
  ...input, taskId: '30000000-0000-4000-8000-000000000001', desc: 'Inspect canopy',
  taskStatus: 'In progress', userIds: ids, taskCompletedPercentage: 2,
};
const second = {
  ...first, taskId: '30000000-0000-4000-8000-000000000002', taskName: 'Archive',
  desc: 'File observations', taskType: 'Office', startDate: '2027-01-02', endDate: '2027-01-15',
  taskFreq: 'Weekly', taskStatus: 'Hold', userIds: [member.userId], taskCompletedPercentage: 10,
};
const third = {
  ...first, taskId: '30000000-0000-4000-8000-000000000003', taskName: 'Water survey',
  desc: '', startDate: '2027-02-01', endDate: '2027-02-01', projectId: nextProject.projectId,
  taskStatus: 'Completed', userIds: [], taskCompletedPercentage: 100,
};
const all = [first, second, third];

function memory(tasks = []) {
  return {
    projects: new InMemoryRepository({ schema: schemas.projects, records: [project, nextProject] }),
    users: new InMemoryRepository({ schema: schemas.users, records: [admin, member] }),
    tasks: new InMemoryRepository({ schema: schemas.tasks, records: tasks }),
    logs: new InMemoryRepository({ schema: schemas.log, records: [{ id: missingId, desc: 'Independent' }] }),
  };
}

function services({ tasks, projects, users }) {
  return {
    taskService: createTaskService({ taskRepository: tasks, projectRepository: projects, userRepository: users }),
    projectService: createProjectService({ projectRepository: projects, taskRepository: tasks }),
    userService: createUserService({ userRepository: users, taskRepository: tasks }),
  };
}

function setup(records) {
  const stores = memory(records);
  return { ...stores, ...services(stores) };
}

function taskRow(task) {
  return [task.taskId, task.taskName, task.desc, task.taskType, task.startDate, task.endDate,
    task.taskFreq, task.taskStatus, task.projectId, JSON.stringify(task.userIds), task.taskCompletedPercentage];
}

function offline(tasks = [], accessMode = 'readwrite') {
  return fixture({ accessMode, rows: {
    projects: [project, nextProject].map((p) => [p.projectId, p.projectName, p.status, p.startDate, p.endDate]),
    users: [['', '', '', 'admin'], ...[admin, member].map((u) => [u.userId, u.email, u.mobile, u.type])],
    tasks: [
      ['', '', '', '', '', '', 'Daily', 'Yet to start'], [],
      ['  ', '', '', '', '', '', 'Monthly', 'Hold'], ...tasks.map(taskRow),
    ],
    log: [[missingId, 'Independent']],
  } });
}

module.exports = {
  project, nextProject, admin, member, ids, missingId, input, first, second, third, all,
  memory, services, setup, offline, taskRow,
};
