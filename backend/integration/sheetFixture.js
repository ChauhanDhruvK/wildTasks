const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

// Simulate only the Sheets operations used by the auth adapter, never contact Google.
module.exports = function fixture(initial) {
  let data = initial || { properties: { title: 'wildTasks_TEST' },
    sheets: [{ properties: { title: 'users', sheetId: 5 } }], namedRanges: [] };
  const requestsSeen = [];
  const spreadsheets = {
    async get({ spreadsheetId, ranges, fields }) {
      assert.equal(spreadsheetId, 'fixture');
      if (ranges) assert.deepEqual(ranges, ["'wildtasks_auth_v1'!A1:A24"]);
      else assert.ok(!fields.includes('rowData'));
      return { data: structuredClone(data) };
    },
    async batchUpdate({ spreadsheetId, requestBody: { requests } }, options) {
      assert.equal(options.retry, false);
      assert.equal(spreadsheetId, 'fixture');
      requestsSeen.push(requests);
      const next = structuredClone(data);
      for (const request of requests) {
        const { addSheet, addNamedRange, updateNamedRange, deleteNamedRange, updateCells } = request;
        if (addSheet) {
          assert.equal(addSheet.properties.title, 'wildtasks_auth_v1');
          assert.equal(next.sheets.length, 1);
          next.sheets.push(addSheet);
        } else if (updateNamedRange) {
          assert.equal(next.namedRanges[0].namedRangeId, updateNamedRange.namedRange.namedRangeId);
        } else if (deleteNamedRange) {
          assert.equal(next.namedRanges.pop().namedRangeId, deleteNamedRange.namedRangeId);
        } else if (addNamedRange) {
          next.namedRanges.push({ ...addNamedRange.namedRange, namedRangeId: randomUUID() });
        } else {
          assert.equal(updateCells.range.sheetId, next.sheets[1].properties.sheetId);
          assert.notEqual(updateCells.range.sheetId, 5);
          next.sheets[1].data = [{ rowData: updateCells.rows }];
        }
      }
      data = structuredClone(next);
    },
  };
  return { provider: async () => ({ spreadsheets }), get data() { return data; }, requestsSeen };
};
