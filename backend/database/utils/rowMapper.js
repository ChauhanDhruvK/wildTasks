const { z } = require('zod');
const { DatabaseError } = require('../errors');

function normalizeHeaders(headers) {
  return headers.map((cell) => String(cell ?? '').trim());
}

function invalid(field) {
  const error = new DatabaseError('INVALID_RECORD');
  // Only a schema field name can be included. Never attach a cell's contents.
  if (field) error.field = field;
  throw error;
}

function isBlankId(value) {
  return value == null || (typeof value === 'string' && value.trim() === '');
}

function primaryId(value) {
  if (isBlankId(value) || (typeof value !== 'string' && !Number.isFinite(value))) invalid();
  return String(value).trim();
}

function stringArray(value) {
  if (!Array.isArray(value)) invalid('userIds');
  const ids = [...value];
  if (ids.some((id) => typeof id !== 'string' || !id.trim())) invalid('userIds');
  return ids;
}

function serializeArray(value) {
  return JSON.stringify(stringArray(value));
}

function deserializeArray(cell) {
  if (cell === '' || cell == null) return [];
  if (typeof cell !== 'string') invalid('userIds');
  try {
    return stringArray(JSON.parse(cell));
  } catch {
    invalid('userIds');
  }
}

function parseDate(value, field, stored) {
  // Read native date cells as Google Sheets serial days, independent of locale.
  if (stored && Number.isInteger(value)) {
    if (value < 0 || value > 2958465) invalid(field);
    return new Date(Date.UTC(1899, 11, 30) + value * 86400000).toISOString().slice(0, 10);
  }
  if (typeof value !== 'string') invalid(field);

  let iso = value;
  const formatted = stored && /^(\d{1,2})([/-])(\d{1,2})\2(\d{4})$/.exec(value);
  if (formatted) {
    const [, first, , second, year] = formatted;
    const a = Number(first);
    const b = Number(second);
    // Accept day-first or month-first text only if the date is unambiguous.
    if (a !== b && a <= 12 && b <= 12) invalid(field);
    const [month, day] = a > 12 ? [second, first] : [first, second];
    iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) invalid(field);
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) invalid(field);
  return iso;
}

function convertValue(field, definition, value, stored) {
  if (definition.type === 'array') return stored ? deserializeArray(value) : stringArray(value);
  if (value === '') return '';
  if (definition.format === 'YYYY-MM-DD') return parseDate(value, field, stored);
  if (definition.type === 'number') {
    if (typeof value === 'string' && /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value)) value = Number(value);
    if (!Number.isFinite(value) || value < definition.min || value > definition.max) invalid(field);
    return value;
  }
  if (definition.type === 'boolean') {
    if (typeof value !== 'boolean') invalid(field);
    return value;
  }
  if (definition.format === 'uuid' && !z.uuid().safeParse(value).success) invalid(field);
  if (definition.format === 'instant' && !z.iso.datetime().safeParse(value).success) invalid(field);
  if (definition.format === 'subject' && (typeof value !== 'string' || !/^[\x21-\x7e]{1,255}$/.test(value))) invalid(field);
  if (stored && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') invalid(field);
  if (definition.format === 'url' && (!URL.canParse(value) || !/^https?:\/\//i.test(value))) invalid(field);
  if (definition.options && !definition.options.includes(value) && !(stored && definition.optionsSource === 'proposed')) {
    invalid(field);
  }
  return value;
}

// Allow sparse updates. Missing fields are absent from the patch, never cleared.
function validateData(schema, data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Object.keys(data).length) invalid();
  const result = {};
  for (const [field, value] of Object.entries(data)) {
    if (!Object.hasOwn(schema.fields, field) || field === schema.primaryKey) {
      throw new DatabaseError('INVALID_FIELD');
    }
    result[field] = convertValue(field, schema.fields[field], value, false);
  }
  return result;
}

function rowToObject(schema, headers, row) {
  const names = normalizeHeaders(headers);
  const id = row[names.indexOf(schema.primaryKey)];
  if (isBlankId(id)) return null; // Skip references before inspecting other cells.
  const record = {};
  for (const [index, field] of names.entries()) {
    if (!Object.hasOwn(schema.fields, field)) throw new DatabaseError('SCHEMA_MISMATCH');
    if (schema.fields[field].optional && (row[index] ?? '') === '') continue;
    record[field] = field === schema.primaryKey
      ? primaryId(id)
      : convertValue(field, schema.fields[field], row[index] ?? '', true);
  }
  return record;
}

function objectToRow(schema, headers, record) {
  return normalizeHeaders(headers).map((field) => {
    if (!Object.hasOwn(schema.fields, field)) throw new DatabaseError('SCHEMA_MISMATCH');
    if (field === schema.primaryKey) return primaryId(record[field]);
    if (schema.fields[field].type === 'array') return serializeArray(record[field] ?? []);
    return record[field] ?? '';
  });
}

module.exports = {
  normalizeHeaders, primaryId, isBlankId, validateData, serializeArray, deserializeArray,
  rowToObject, objectToRow,
};
