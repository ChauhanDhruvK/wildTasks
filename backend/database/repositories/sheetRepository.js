const BaseRepository = require('./baseRepository');
const { DatabaseError } = require('../errors');
const { createConnection } = require('../connection');
const googleSheets = require('../config/googleSheets');
const { SPREADSHEET_ID, GOOGLE_SHEETS_ACCESS_MODE } = require('../../config/env');
const {
  normalizeHeaders, primaryId, isBlankId, rowToObject, objectToRow, validateData,
} = require('../utils/rowMapper');
const { readWithRetry, repositoryError, writeOnce } = require('../utils/sheetRequests');

// One queue for all instances loaded by this process. A rejected mutation
// cannot block later work. Remote editors are outside this queue.
let lastMutation = Promise.resolve();
function serializeMutation(operation) {
  const result = lastMutation.then(operation);
  lastMutation = result.catch(() => {});
  return result;
}

function column(index) {
  let label = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    label = String.fromCharCode(65 + (n - 1) % 26) + label;
  }
  return label;
}

class SheetRepository extends BaseRepository {
  #getClient;
  #spreadsheetId;
  #connection;
  #canWrite;

  constructor({
    schema, client, getClient, spreadsheetId = SPREADSHEET_ID, connection,
    accessMode = GOOGLE_SHEETS_ACCESS_MODE,
  }) {
    super(schema);
    this.#getClient = client ? () => client : getClient ?? googleSheets.getClient;
    this.#spreadsheetId = spreadsheetId;
    this.#connection = connection ?? createConnection({ spreadsheetId, getClient: this.#getClient });
    // Explicit test doubles can simulate either mode. A caller cannot grant
    // the default production client privileges beyond its environment.
    const readOnlyClient = this.#getClient === googleSheets.getReadOnlyClient;
    this.#canWrite = accessMode === 'readwrite' && !readOnlyClient;
  }

  #assertWritable() {
    if (!this.#canWrite) throw new DatabaseError('DATABASE_READ_ONLY');
  }

  #range(cells) {
    return `'${this.schema.sheetName}'!${cells}`;
  }

  async #snapshot() {
    try {
      const { schema } = this;
      const validation = await this.#connection.validateSheetSchema(schema.sheetName);
      const { sheetId, actualHeaders } = validation ?? {};
      if (!validation?.schemaValid || !Array.isArray(actualHeaders)
        || !Number.isInteger(sheetId) || sheetId < 0
        || validation.sheetName !== schema.sheetName || actualHeaders.length !== schema.headers.length
        || !schema.headers.every((field, i) => actualHeaders[i] === field)) {
        throw new DatabaseError('SCHEMA_MISMATCH');
      }

      const { spreadsheets } = await this.#getClient();
      const range = this.#range(`A1:${column(actualHeaders.length - 1)}`);
      const { data } = await readWithRetry((options) => spreadsheets.values.get({
        spreadsheetId: this.#spreadsheetId,
        range,
        majorDimension: 'ROWS',
        valueRenderOption: 'UNFORMATTED_VALUE',
        dateTimeRenderOption: 'SERIAL_NUMBER',
      }, options));

      // Anchor the result at row one so empty rows never shift a physical index.
      const rows = data.values ?? [];
      const headers = normalizeHeaders(rows[0] ?? []);
      if (headers.length !== actualHeaders.length || headers.some((v, i) => v !== actualHeaders[i])) {
        throw new DatabaseError('SCHEMA_MISMATCH');
      }
      const entries = new Map();
      for (let index = 1; index < rows.length; index++) {
        const record = rowToObject(schema, headers, rows[index]);
        if (!record) continue;
        const id = record[schema.primaryKey];
        if (entries.has(id)) throw new DatabaseError('DUPLICATE_PRIMARY_ID');
        entries.set(id, { record, row: index + 1 });
      }
      return { spreadsheets, sheetId, headers, range, entries };
    } catch (error) {
      throw repositoryError(error);
    }
  }

  async _readRecords() {
    const { entries } = await this.#snapshot();
    return Array.from(entries.values(), ({ record }) => record);
  }

  async create(data) {
    this.#assertWritable();
    const record = this._newRecord(data);
    const id = record[this.schema.primaryKey];
    return serializeMutation(async () => {
      const { entries, spreadsheets, range, headers } = await this.#snapshot();
      if (entries.has(id)) throw new DatabaseError('DUPLICATE_PRIMARY_ID');
      const values = [objectToRow(this.schema, headers, record)];
      await writeOnce((options) => spreadsheets.values.append({
        spreadsheetId: this.#spreadsheetId,
        range,
        valueInputOption: 'RAW',
        insertDataOption: 'INSERT_ROWS',
        requestBody: { values },
      }, options), id);
      return record;
    });
  }

  async #locate(id, deleting) {
    const { entries, spreadsheets, sheetId, headers } = await this.#snapshot();
    const entry = entries.get(id);
    if (!entry || entry.row < 2) throw new DatabaseError('RECORD_NOT_FOUND');

    // Recheck the target immediately before writing. A dimension deletion
    // removes the whole row, so also look for unmanaged cells and formulas.
    const { row, record } = entry;
    const keyColumn = column(headers.indexOf(this.schema.primaryKey));
    const range = deleting ? `${row}:${row}` : `${keyColumn}${row}`;
    try {
      const { data } = await readWithRetry((options) => spreadsheets.values.get({
        spreadsheetId: this.#spreadsheetId,
        range: this.#range(range),
        valueRenderOption: 'FORMULA',
      }, options));
      const cells = data.values?.[0] ?? [];
      const key = cells[deleting ? headers.indexOf(this.schema.primaryKey) : 0];
      if (isBlankId(key) || primaryId(key) !== id) throw new DatabaseError('RECORD_NOT_FOUND');
      if (deleting && cells.length > headers.length) throw new DatabaseError('SCHEMA_MISMATCH');
    } catch (error) {
      throw repositoryError(error);
    }
    return { spreadsheets, sheetId, headers, row, record };
  }

  async update(id, data) {
    this.#assertWritable();
    const key = primaryId(id);
    const patch = validateData(this.schema, data);
    return serializeMutation(async () => {
      const { spreadsheets, headers, row, record } = await this.#locate(key, false);
      const updated = { ...record, ...patch };
      const cells = objectToRow(this.schema, headers, updated);
      // Explicit cell ranges leave untouched formulas, display formats and IDs alone.
      const changes = Object.keys(patch).map((name) => {
        const index = headers.indexOf(name);
        return { range: this.#range(`${column(index)}${row}`), values: [[cells[index]]] };
      });
      await writeOnce((options) => spreadsheets.values.batchUpdate({
        spreadsheetId: this.#spreadsheetId,
        requestBody: { valueInputOption: 'RAW', data: changes },
      }, options), key);
      return updated;
    });
  }

  async delete(id) {
    this.#assertWritable();
    const key = primaryId(id);
    return serializeMutation(async () => {
      const { spreadsheets, sheetId, row } = await this.#locate(key, true);
      const range = { sheetId, dimension: 'ROWS', startIndex: row - 1, endIndex: row };
      await writeOnce((options) => spreadsheets.batchUpdate({
        spreadsheetId: this.#spreadsheetId,
        requestBody: { requests: [{ deleteDimension: { range } }] },
      }, options), key);
      return { id: key, deleted: true };
    });
  }
}

module.exports = SheetRepository;
