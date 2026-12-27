const { randomBytes, randomInt, createCipheriv, createDecipheriv } = require('node:crypto');
const { isAbsolute } = require('node:path');
const { createClientProvider } = require('../config/googleSheets');
const AppError = require('../../utils/appError');

const tab = 'wildtasks_auth_v1';
const prefix = 'WT_AUTH_REV_';
const rows = 24;
const options = { timeout: 10000, retry: false };
const unavailable = () => { throw new AppError('AUTH_UNAVAILABLE'); };

function authSheets(config, env) {
  const file = env.AUTH_SHEETS_CREDENTIALS;
  if (config.NODE_ENV !== 'staging' || config.GOOGLE_SHEETS_ACCESS_MODE !== 'readonly' ||
      env.AUTH_SHEETS_ACCESS_MODE !== 'readwrite' || !config.SPREADSHEET_ID ||
      config.SPREADSHEET_ID !== env.AUTH_TEST_SPREADSHEET_ID ||
      !file || !isAbsolute(file) || file === config.GOOGLE_APPLICATION_CREDENTIALS ||
      !/^[a-f0-9]{64}$/i.test(env.AUTH_SHEETS_KEY || '') ||
      /^([a-f0-9])\1+$/i.test(env.AUTH_SHEETS_KEY)) {
    throw new Error('Check isolated staging, auth writer, test spreadsheet ID and auth encryption key.');
  }
  const provider = createClientProvider({ credentialsPath: file, accessMode: 'readwrite' });
  return createStore(provider, config.SPREADSHEET_ID, Buffer.from(env.AUTH_SHEETS_KEY, 'hex'));
}

// Serialize all handles in this server. Sheets is not a distributed transaction manager.
let tail = Promise.resolve();
function serial(work) {
  const result = tail.then(work).catch(error => {
    if (error instanceof AppError) throw error;
    unavailable();
  });
  tail = result.catch(() => {});
  return result;
}

function createStore(provider, spreadsheetId, key, now = Date.now) {
  let closed = false;
  async function inspect(withData = false) {
    if (closed) unavailable();
    const { spreadsheets } = await provider();
    const { data } = await spreadsheets.get({
      spreadsheetId,
      fields: 'properties(title),namedRanges(namedRangeId,name,range),sheets(properties(sheetId,title,gridProperties)' +
        (withData ? ',data(rowData(values(userEnteredValue)))' : '') + ')',
      ...(withData && { ranges: ["'" + tab + "'!A1:A" + rows] }),
    }, { ...options });
    if (data.properties.title !== 'wildTasks_TEST') unavailable();
    const sheet = data.sheets.find(s => s.properties.title === tab);
    const guards = (data.namedRanges || []).filter(g => g.name.startsWith(prefix));
    if (!sheet && !guards.length && !withData) return { spreadsheets };
    const grid = sheet?.properties.gridProperties;
    const guard = guards[0];
    if (grid?.columnCount !== 1 || grid.rowCount !== rows || guards.length !== 1 ||
        !guard.namedRangeId || guard.range.sheetId !== sheet.properties.sheetId) unavailable();
    return { spreadsheets, sheet, guard };
  }

  const aad = (id, name) => Buffer.from(JSON.stringify([spreadsheetId, tab, id, name]));
  async function read() {
    const state = await inspect(true);
    const cells = state.sheet.data[0].rowData;
    if (!cells.length || cells.length > rows ||
        cells.some(row => !row.values?.[0]?.userEnteredValue?.stringValue)) unavailable();
    const encoded = cells.map(row => row.values[0].userEnteredValue.stringValue).join('');
    const bytes = Buffer.from(encoded, 'base64');
    if (bytes.toString('base64') !== encoded) unavailable();
    const cipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    cipher.setAAD(aad(state.sheet.properties.sheetId, state.guard.name));
    cipher.setAuthTag(bytes.subarray(12, 28));
    const text = Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]);
    const entries = JSON.parse(text.toString());
    if (!Array.isArray(entries)) unavailable();
    return { ...state, records: new Map(entries) };
  }

  async function publish({ spreadsheets, sheet, guard, records }) {
    const sheetId = sheet ? sheet.properties.sheetId : randomInt(1, 2 ** 31);
    const range = { sheetId, startColumnIndex: 0, endColumnIndex: 1, startRowIndex: 0, endRowIndex: rows };
    const name = prefix + randomBytes(16).toString('hex');
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(aad(sheetId, name));
    const body = Buffer.concat([cipher.update(JSON.stringify([...records])), cipher.final()]);
    const parts = Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64').match(/.{1,40000}/g);
    if (parts.length > rows) unavailable();
    // Refer to the old range ID in the same atomic batch so a stale writer
    // targets a missing resource. Never retry an ambiguous write.
    const requests = guard ? [
      { updateNamedRange: { namedRange: { namedRangeId: guard.namedRangeId, range }, fields: 'range' } },
      { deleteNamedRange: { namedRangeId: guard.namedRangeId } },
    ] : [{ addSheet: { properties: { sheetId, title: tab, hidden: true,
      gridProperties: { columnCount: 1, rowCount: rows } } } }];
    requests.push({ addNamedRange: { namedRange: { name, range } } },
      { updateCells: { range, fields: 'userEnteredValue',
        rows: parts.map(stringValue => ({ values: [{ userEnteredValue: { stringValue } }] })) } });
    await spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests } }, { ...options });
  }

  function transaction(work, { forceWrite = false } = {}) {
    return serial(async () => {
      const state = await read();
      const { records } = state;
      let dirty = forceWrite;
      function remove(k) {
        if (!records.delete(k)) return;
        dirty = true;
        if (k.startsWith('family:')) {
          const family = k.slice(7);
          for (const [id, item] of records) {
            if (/^(access|refresh):/.test(id) && item.value.family === family) records.delete(id);
          }
        }
      }
      for (const [k, entry] of records) {
        if (entry.until != null && entry.until <= now()) remove(k);
      }
      function get(k) {
        const entry = records.get(k);
        if (entry && (entry.until == null || entry.until > now())) return structuredClone(entry.value);
      }
      function put(k, value, until) {
        if (k.startsWith('password:')) {
          if (!value.encoded.startsWith('$argon2id$')) unavailable();
          for (const [other, entry] of records) {
            if (other !== k && other.startsWith('password:') && entry.value.email === value.email) {
              throw new AppError('IDENTITY_REJECTED');
            }
          }
        } else if (!k.startsWith('epoch:') && !Number.isSafeInteger(until)) unavailable();
        records.set(k, { value: structuredClone(value), until });
        dirty = true;
      }
      const result = await work({ get, put, remove });
      if (dirty) await publish(state);
      return result;
    });
  }

  return {
    transaction,
    ping: () => serial(async () => { await inspect(); }),
    ready: () => serial(async () => { await read(); }),
    migrate: () => serial(async () => {
      const state = await inspect();
      if (!state.sheet) await publish({ ...state, records: new Map() });
      await read();
    }),
    cleanup: () => transaction(() => {}),
    limit: (bucket, max) => transaction(tx => {
      const k = 'limit:' + bucket;
      const counter = tx.get(k) || { hits: 0, until: now() + 60000 };
      if (counter.hits >= max) return false;
      counter.hits++;
      tx.put(k, counter, counter.until);
      return true;
    }),
    async close() { closed = true; await tail; },
  };
}
module.exports = { authSheets, createStore };
