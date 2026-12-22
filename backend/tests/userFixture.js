const InMemoryRepository = require('../database/repositories/inMemoryRepository');
const schemas = require('../database/schemas/sheetSchemas');

const input = { email: 'test.user@example.com', mobile: '9876543210' };
const first = { userId: '10000000-0000-4000-8000-000000000001', ...input, type: 'admin' };
const second = {
  userId: '10000000-0000-4000-8000-000000000002',
  email: 'alpha@example.com', mobile: '+12025550123', type: 'user',
};
const third = {
  userId: '10000000-0000-4000-8000-000000000003',
  email: 'beta@example.org', mobile: '9123456789', type: 'admin',
};
const assigned = {
  taskId: '20000000-0000-4000-8000-000000000001',
  userIds: [second.userId, first.userId],
};

function memory(users = [], tasks = []) {
  return {
    logs: new InMemoryRepository({ schema: schemas.log }),
    users: new InMemoryRepository({ schema: schemas.users, records: users }),
    tasks: new InMemoryRepository({ schema: schemas.tasks, records: tasks }),
  };
}

module.exports = { input, first, second, third, assigned, memory };
