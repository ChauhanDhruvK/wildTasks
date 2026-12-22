function schema(name, primaryKey, fields) {
  return {
    entity: name,
    sheetName: name,
    primaryKey,
    headers: Object.keys(fields),
    fields,
  };
}

const text = { type: 'string' };
const date = { type: 'string', format: 'YYYY-MM-DD' };

const sheetSchemas = {
  projects: schema('projects', 'projectId', {
    projectId: text,
    projectName: text,
    status: {
      type: 'string',
      options: ['Yet to start', 'In progress', 'Hold', 'Completed'],
      optionsSource: 'proposed',
    },
    startDate: date,
    endDate: date,
  }),
  tasks: schema('tasks', 'taskId', {
    taskId: text,
    taskName: text,
    desc: text,
    taskType: text,
    startDate: date,
    endDate: date,
    taskFreq: { type: 'string', options: ['Daily', 'Weekly', 'Monthly', 'Yearly'] },
    taskStatus: { type: 'string', options: ['Yet to start', 'Hold', 'In progress', 'Completed'] },
    projectId: text,
    userIds: { type: 'array', items: 'string', storage: 'JSON string in one cell' },
    taskCompletedPercentage: { type: 'number', min: 0, max: 100 },
  }),
  users: schema('users', 'userId', {
    userId: text,
    email: text,
    mobile: text,
    type: { type: 'string', options: ['user', 'admin'] },
    googleSub: { type: 'string', optional: true, format: 'subject' },
    isActive: { type: 'boolean', optional: true },
    lastLoginAt: { type: 'string', optional: true, format: 'instant' },
  }),
  log: schema('log', 'id', {
    id: text,
    div: text,
    range: text,
    round: text,
    beat: text,
    village: text,
    surveyno: text,
    logType: text,
    logSubType: text,
    desc: text,
    lat: { type: 'number' },
    long: { type: 'number' },
    photo: { type: 'string', format: 'url' },
    createdBy: { type: 'string', optional: true, format: 'uuid' },
    createdAt: { type: 'string', optional: true, format: 'instant' },
    updatedAt: { type: 'string', optional: true, format: 'instant' },
  }),
};

module.exports = sheetSchemas;
