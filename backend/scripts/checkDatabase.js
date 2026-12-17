const database = require('../database/connection');
const { toDatabaseError } = require('../database/errors');
const schemas = require('../database/schemas/sheetSchemas');

function describe(sheet) {
  if (!sheet.exists) return 'FAIL — missing tab';
  if (sheet.schemaValid) return 'OK';

  // Unrecognized cells may contain sensitive values. Only print known schema names.
  const issues = [];
  if (sheet.missingHeaders.length) issues.push(`missing: ${sheet.missingHeaders.join(', ')}`);
  if (sheet.duplicateHeaders.length) issues.push(`duplicate headers: ${sheet.duplicateHeaders.length}`);
  if (sheet.unexpectedHeaders.length) issues.push(`unexpected headers: ${sheet.unexpectedHeaders.length}`);
  if (!sheet.columnOrderValid) issues.push('column order mismatch');
  return `FAIL — ${issues.join(' | ')}`;
}

async function run(connection = database, output = console) {
  try {
    const { sheets, schemaValid } = await connection.checkConnection();
    output.log('Google Sheets connected (read-only).');
    for (const sheet of sheets) {
      const id = sheet.exists ? ` (ID ${sheet.sheetId})` : '';
      output.log(`${sheet.sheetName}${id}: ${describe(sheet)}`);
    }
    return schemaValid ? 0 : 1;
  } catch (error) {
    const safe = toDatabaseError(error);
    output.error(`Database check failed [${safe.code}]: ${safe.message}`);
    for (const name of Object.keys(schemas)) output.error(`${name}: NOT VERIFIED`);
    return 1;
  }
}

if (require.main === module) {
  run().then((code) => { process.exitCode = code; });
}

module.exports = { run };
