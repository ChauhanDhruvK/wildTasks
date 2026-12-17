const { mockConnection, headers } = require('./sheetsFixture');
const { createRepositories } = require('../database/repositories');

// The same arrays back metadata checks, range reads and simulated writes.
// Keep blank rows in place and shift the rows beneath a deletion.
function fixture({ rows = {}, ids = { projects: 0, tasks: 51, users: 22, log: 72 }, accessMode = 'readwrite' } = {}) {
  const firstRows = structuredClone(headers);
  const tabs = {};
  for (const name of Object.keys(firstRows)) {
    tabs[name] = [firstRows[name], ...structuredClone(rows[name] ?? [])];
  }
  const { client, calls } = mockConnection({ rows: firstRows, ids });
  const { spreadsheets } = client;
  const writes = [];
  const reads = [];
  const spreadsheetId = 'offline-repository';
  const dependencies = { client, spreadsheetId, accessMode };

  function locate(range) {
    const [, name, cells] = range.match(/^'([a-z]+)'!(.+)$/);
    return { rows: tabs[name], cells };
  }

  spreadsheets.values.get = async (params, options) => {
    reads.push({ params, options });
    const { rows, cells } = locate(params.range);
    let values;
    if (/^A1:[A-Z]+$/.test(cells)) {
      const count = cells.at(-1).charCodeAt(0) - 64;
      values = rows.map((row) => row.slice(0, count));
    } else if (/^A\d+$/.test(cells)) {
      values = [[rows[Number(cells.slice(1)) - 1]?.[0]]];
    } else if (/^\d+:\d+$/.test(cells)) {
      values = [rows[parseInt(cells, 10) - 1] ?? []];
    } else {
      throw new Error('Unexpected range');
    }
    return { data: { values: structuredClone(values) } };
  };

  spreadsheets.values.append = async (params, options) => {
    writes.push({ operation: 'append', params, options });
    const { rows } = locate(params.range);
    rows.push(structuredClone(params.requestBody.values[0]));
    return { data: { updates: { updatedRows: 1 } } };
  };

  spreadsheets.values.batchUpdate = async (params, options) => {
    writes.push({ operation: 'update', params, options });
    for (const { range, values } of params.requestBody.data) {
      const { rows, cells } = locate(range);
      rows[Number(cells.slice(1)) - 1][cells.charCodeAt(0) - 65] = values[0][0];
    }
    return { data: { totalUpdatedRows: 1 } };
  };

  spreadsheets.batchUpdate = async (params, options) => {
    writes.push({ operation: 'delete', params, options });
    const { sheetId, startIndex, endIndex } = params.requestBody.requests[0].deleteDimension.range;
    const name = Object.keys(ids).find((tab) => ids[tab] === sheetId);
    tabs[name].splice(startIndex, endIndex - startIndex);
    return { data: { replies: [{}] } };
  };

  return {
    tabs, ids, calls, reads, writes, spreadsheets, dependencies,
    repositories: createRepositories(dependencies),
  };
}

module.exports = { fixture };
