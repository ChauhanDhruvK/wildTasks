const InMemoryRepository = require('../database/repositories/inMemoryRepository');
const { log } = require('../database/schemas/sheetSchemas');
const { createLogService } = require('../services/logService');
const { fixture } = require('./repositoryFixture');

const minimal = {
  div: 'Test Division', range: 'Sample Range', round: 'Maple Round', beat: 'Green Beat',
  logType: 'Wildlife Observation', desc: 'Fictional tracks near the canopy.',
};
const empty = { village: '', surveyno: '', logSubType: '', lat: '', long: '', photo: '' };
const input = {
  ...minimal, village: 'Demo Village', surveyno: '00125/2', logSubType: 'Sighting',
  lat: 2.123456789, long: -10.987654321, photo: 'https://example.com/test.jpg',
};
const first = { id: '70000000-0000-4000-8000-000000000001', ...input };
const second = {
  ...first, id: '70000000-0000-4000-8000-000000000002', beat: 'Blue Beat', village: 'A Village',
  surveyno: '125-A', logType: 'Survey', logSubType: 'Trees', desc: 'Fictional saplings',
  lat: 10, long: -2, photo: '',
};
const third = {
  id: '70000000-0000-4000-8000-000000000003', ...minimal, ...empty,
  div: 'Other', desc: 'Sample without coordinates.',
};
const zero = {
  ...first, id: '70000000-0000-4000-8000-000000000004', lat: 0, long: 0,
  village: '', surveyno: '00125', desc: 'Fictional zero coordinates.',
};
const all = [third, zero, second, first];
const missingId = '70000000-0000-4000-8000-000000000099';

function memory(records = []) {
  return { logs: new InMemoryRepository({ schema: log, records }) };
}

function setup(records) {
  const { logs } = memory(records);
  return { logs, service: createLogService({ logRepository: logs }) };
}

function row(record) {
  return log.headers.map((key) => record[key]);
}

function offline(records = [], accessMode = 'readwrite') {
  return fixture({ accessMode, rows: {
    log: [['', 'Reference'], [], ['   ', 'Leave untouched'], ...records.map(row)],
    users: [['', '', '', 'admin']],
    tasks: [['', '', '', '', '', '', 'Daily']],
    projects: [['unrelated', 'Independent']],
  } });
}

module.exports = { minimal, empty, input, first, second, third, zero, all, missingId, setup, memory, offline, row };
