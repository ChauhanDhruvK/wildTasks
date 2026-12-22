const schemas = require('./schemas/sheetSchemas');
const { normalizeHeaders } = require('./utils/rowMapper');
const { createConnection } = require('./connection');

async function verifyTarget(client, spreadsheetId, confirmedId) {
  if (!confirmedId || spreadsheetId !== confirmedId) throw new Error('Target mismatch');
  const connection = createConnection({ spreadsheetId, getClient: async () => client });
  const metadata = await connection.getSpreadsheetMetadata();
  if (metadata.title !== 'wildTasks_TEST') throw new Error('Wrong spreadsheet');
  return { connection, metadata };
}

// Inspect formulas too, including formulas displaying an empty string. Only write
// the six new header cells, together in a single non-retried batch.
async function migrate({ client, spreadsheetId, confirmedId, apply = false, backup = false }) {
  const { metadata } = await verifyTarget(client, spreadsheetId, confirmedId);
  const requests = [];
  for (const [name, schema] of Object.entries(schemas)) {
    const sheet = metadata.sheets.find(s => s.name === name);
    if (!sheet) throw new Error('Missing tab');
    const { data } = await client.spreadsheets.values.get({
      spreadsheetId, range: "'" + name + "'", valueRenderOption: 'FORMULA',
    });
    const [header, ...rows] = data.values ?? [];
    const width = { users: 4, log: 13 }[name];
    const actual = normalizeHeaders(header ?? []);
    if (actual.length === schema.headers.length && actual.every((h, i) => h === schema.headers[i])) continue;
    if (!width || actual.length !== width || !actual.every((h, i) => h === schema.headers[i])
        || rows.some(row => row.length > width)) throw new Error('Unexpected occupied cells');
    requests.push({ updateCells: {
      start: { sheetId: sheet.sheetId, rowIndex: 0, columnIndex: width },
      rows: [{ values: schema.headers.slice(width).map(stringValue => ({ userEnteredValue: { stringValue } })) }],
      fields: 'userEnteredValue',
    } });
  }
  if (requests.length === 1) throw new Error('Mixed schema');
  if (apply) {
    if (!backup || requests.length !== 2) throw new Error('Unsafe migration');
    await client.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests } }, { retry: false });
  }
  return requests.length;
}

module.exports = { verifyTarget, migrate };
