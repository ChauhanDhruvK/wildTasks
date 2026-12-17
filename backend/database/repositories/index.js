const { createConnection } = require('../connection');
const googleSheets = require('../config/googleSheets');
const ProjectRepository = require('./projectRepository');
const TaskRepository = require('./taskRepository');
const UserRepository = require('./userRepository');
const LogRepository = require('./logRepository');

function createRepositories({ client, getClient, spreadsheetId, connection, accessMode } = {}) {
  const defaultClient = accessMode === 'readonly' ? googleSheets.getReadOnlyClient : googleSheets.getClient;
  const provider = client ? () => client : getClient ?? defaultClient;
  const dependencies = {
    getClient: provider,
    spreadsheetId,
    accessMode,
    connection: connection ?? createConnection({ spreadsheetId, getClient: provider }),
  };
  return {
    projects: new ProjectRepository(dependencies),
    tasks: new TaskRepository(dependencies),
    users: new UserRepository(dependencies),
    logs: new LogRepository(dependencies),
  };
}

module.exports = { createRepositories };
