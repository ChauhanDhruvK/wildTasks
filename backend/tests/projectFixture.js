const InMemoryRepository = require('../database/repositories/inMemoryRepository');
const schemas = require('../database/schemas/sheetSchemas');

const input = { projectName: 'Forest census', startDate: '2027-01-01', endDate: '2027-01-31' };
const first = { ...input, projectId: '00000000-0000-4000-8000-000000000001', status: 'Hold' };
const second = {
  projectId: '00000000-0000-4000-8000-000000000002', projectName: 'Alpine forest',
  startDate: '2027-02-01', endDate: '2027-03-01', status: 'Hold',
};
const third = {
  projectId: '00000000-0000-4000-8000-000000000003', projectName: 'Forest paths',
  startDate: '2026-05-01', endDate: '2027-01-01', status: 'Completed',
};
const related = { taskId: '00000000-0000-4000-8000-000000000004', projectId: first.projectId };

function memory(projects = [], tasks = []) {
  return {
    projects: new InMemoryRepository({ schema: schemas.projects, records: projects }),
    tasks: new InMemoryRepository({ schema: schemas.tasks, records: tasks }),
  };
}

module.exports = { input, first, second, third, related, memory };
