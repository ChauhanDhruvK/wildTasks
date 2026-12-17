const { SPREADSHEET_ID } = require('../config/env');
const googleSheets = require('./config/googleSheets');
const sheetSchemas = require('./schemas/sheetSchemas');
const { DatabaseError, toDatabaseError } = require('./errors');
const { normalizeHeaders } = require('./utils/rowMapper');
const { readWithRetry } = require('./utils/sheetRequests');

function compareHeaders(schema, sheet, headers) {
  const expected = schema.headers;
  const seen = new Set();
  const duplicates = new Set();
  for (const header of headers) {
    if (seen.has(header)) duplicates.add(header);
    seen.add(header);
  }

  const columnOrderValid = expected.length === headers.length
    && expected.every((name, index) => headers[index] === name);

  return {
    sheetName: schema.sheetName,
    sheetId: sheet?.sheetId ?? null,
    exists: Boolean(sheet),
    expectedHeaders: [...expected],
    actualHeaders: headers,
    missingHeaders: expected.filter((name) => !seen.has(name)),
    unexpectedHeaders: [...seen].filter((name) => !expected.includes(name)),
    duplicateHeaders: [...duplicates],
    columnOrderValid,
    schemaValid: Boolean(sheet) && columnOrderValid,
  };
}

function createConnection({ spreadsheetId = SPREADSHEET_ID, getClient = googleSheets.getReadOnlyClient } = {}) {
  async function getSpreadsheetMetadata() {
    // A numeric tab gid is not the spreadsheet ID from the document URL.
    if (typeof spreadsheetId !== 'string' || spreadsheetId === 'your_spreadsheet_id_here'
      || !/^[a-zA-Z0-9_-]+$/.test(spreadsheetId) || /^\d{1,10}$/.test(spreadsheetId)) {
      throw new DatabaseError('INVALID_SPREADSHEET_ID');
    }

    try {
      const client = await getClient();
      const { data } = await readWithRetry((options) => client.spreadsheets.get({
        spreadsheetId,
        includeGridData: false,
        fields: 'properties(title),sheets(properties(sheetId,title))',
      }, options));

      return {
        title: data.properties.title,
        sheets: data.sheets.map(({ properties }) => {
          if (!Number.isInteger(properties.sheetId) || typeof properties.title !== 'string') {
            throw new DatabaseError('UNAVAILABLE');
          }
          return { sheetId: properties.sheetId, name: properties.title };
        }),
      };
    } catch (error) {
      throw toDatabaseError(error);
    }
  }

  async function getSheetMetadata(sheetName) {
    const { sheets } = await getSpreadsheetMetadata();
    return sheets.find((sheet) => sheet.name === sheetName) ?? null;
  }

  async function readHeaders(names) {
    if (!names.length) return new Map();

    try {
      const client = await getClient();
      // Only schema names enter A1 ranges. Google returns ranges in request order.
      const { data } = await readWithRetry((options) => client.spreadsheets.values.batchGet({
        spreadsheetId,
        ranges: names.map((name) => `'${name}'!1:1`),
        majorDimension: 'ROWS',
        fields: 'valueRanges(values)',
      }, options));

      if (data.valueRanges?.length !== names.length) throw new DatabaseError('UNAVAILABLE');
      return new Map(names.map((name, index) => {
        const row = data.valueRanges[index].values?.[0] ?? [];
        return [name, normalizeHeaders(row)];
      }));
    } catch (error) {
      throw toDatabaseError(error);
    }
  }

  async function validateSchemas(schemas) {
    const { sheets } = await getSpreadsheetMetadata();
    const byName = new Map(sheets.map((sheet) => [sheet.name, sheet]));
    const present = schemas.map((schema) => schema.sheetName).filter((name) => byName.has(name));
    const headers = await readHeaders(present);

    return schemas.map((schema) => compareHeaders(
      schema, byName.get(schema.sheetName), headers.get(schema.sheetName) ?? [],
    ));
  }

  async function validateSheetSchema(sheetName) {
    if (!Object.hasOwn(sheetSchemas, sheetName)) throw new RangeError('Unknown sheet schema');
    const [result] = await validateSchemas([sheetSchemas[sheetName]]);
    return result;
  }

  async function getSheetHeaders(sheetName) {
    const result = await validateSheetSchema(sheetName);
    return result.exists ? result.actualHeaders : null;
  }

  async function validateAllSchemas() {
    return validateSchemas(Object.values(sheetSchemas));
  }

  async function checkConnection() {
    const sheets = await validateAllSchemas();
    return {
      provider: 'google-sheets',
      connected: true,
      schemaValid: sheets.every((sheet) => sheet.schemaValid),
      sheets,
    };
  }

  return {
    checkConnection,
    getSpreadsheetMetadata,
    getSheetMetadata,
    getSheetHeaders,
    validateSheetSchema,
    validateAllSchemas,
  };
}

module.exports = { createConnection, ...createConnection() };
