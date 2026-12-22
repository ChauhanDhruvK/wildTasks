const { createConnection } = require('../database/connection');

// Independent first-row examples, including the two known trailing spaces.
const headers = {
  projects: ['projectId', 'projectName', 'status', 'startDate', 'endDate'],
  tasks: [
    'taskId', 'taskName', 'desc', 'taskType', 'startDate', 'endDate',
    'taskFreq ', 'taskStatus', 'projectId', 'userIds', 'taskCompletedPercentage',
  ],
  users: ['userId', 'email', 'mobile', 'type', 'googleSub', 'isActive', 'lastLoginAt'],
  log: [
    'id', 'div', 'range', 'round ', 'beat', 'village', 'surveyno',
    'logType', 'logSubType', 'desc', 'lat', 'long', 'photo', 'createdBy', 'createdAt', 'updatedAt',
  ],
};

function mockConnection({ rows = headers, ids = { projects: 0, tasks: 17, users: 29, log: 33 } } = {}) {
  const calls = [];
  const client = {
    spreadsheets: {
      async get(params) {
        calls.push(params);
        return {
          data: {
            properties: { title: 'wildTasks' },
            sheets: Object.entries(ids).map(([title, sheetId]) => ({ properties: { title, sheetId } })),
          },
        };
      },
      values: {
        async batchGet(params) {
          calls.push(params);
          const valueRanges = params.ranges.map((range) => {
            const name = range.match(/^'(projects|tasks|users|log)'!1:1$/)[1];
            return rows[name] ? { values: [rows[name]] } : {};
          });
          return { data: { valueRanges } };
        },
      },
    },
  };
  const connection = createConnection({ spreadsheetId: 'test-sheet', getClient: async () => client });
  return { calls, client, connection };
}

module.exports = { headers, mockConnection };
