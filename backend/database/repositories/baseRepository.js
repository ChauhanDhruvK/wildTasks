const { randomUUID } = require('node:crypto');
const { DatabaseError } = require('../errors');
const { primaryId, validateData } = require('../utils/rowMapper');

function checkField(schema, field) {
  if (typeof field !== 'string' || !Object.hasOwn(schema.fields, field)) {
    throw new DatabaseError('INVALID_FIELD');
  }
}

// Common asynchronous contract. Storage adapters return independent logical
// records from _readRecords() and implement create, update and delete.
class BaseRepository {
  constructor(schema) {
    this.schema = schema;
  }

  _newRecord(data, id = randomUUID()) {
    const fields = validateData(this.schema, data);
    const record = {};
    for (const [name, definition] of Object.entries(this.schema.fields)) {
      if (definition.optional && fields[name] === undefined) continue;
      record[name] = fields[name] ?? (definition.type === 'array' ? [] : '');
    }
    record[this.schema.primaryKey] = id;
    return record;
  }

  /** Return an array. Apply all filters, then sort, then slice by offset and limit. */
  async getAll(options = {}) {
    if (!options || typeof options !== 'object' || Array.isArray(options)
      || Object.keys(options).some((key) => !['filter', 'sortBy', 'direction', 'offset', 'limit'].includes(key))) {
      throw new DatabaseError('INVALID_RECORD');
    }
    const { filter = {}, sortBy, direction = 'asc', offset = 0, limit } = options;
    if (!filter || typeof filter !== 'object' || Array.isArray(filter)
      || !['asc', 'desc'].includes(direction) || !Number.isSafeInteger(offset) || offset < 0
      || (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 0))) {
      throw new DatabaseError('INVALID_RECORD');
    }

    const filters = Object.entries(filter);
    for (const [field] of filters) checkField(this.schema, field);
    if (sortBy !== undefined) {
      checkField(this.schema, sortBy);
      if (this.schema.fields[sortBy].type === 'array') throw new DatabaseError('INVALID_FIELD');
    }

    const records = await this._readRecords();
    const matches = records.filter((record) => filters.every(([key, value]) =>
      Array.isArray(record[key]) ? record[key].includes(value) : record[key] === value));

    if (sortBy !== undefined) {
      const sign = direction === 'asc' ? 1 : -1;
      matches.sort((a, b) => {
        const left = a[sortBy];
        const right = b[sortBy];
        if (left === right) return 0;
        if (left === '') return 1;
        if (right === '') return -1;
        return left < right ? -sign : sign;
      });
    }
    return matches.slice(offset, limit === undefined ? undefined : offset + limit);
  }

  /** Match a primary ID, returning null on absence. Duplicate IDs are errors. */
  async getById(id) {
    const key = primaryId(id);
    const records = await this._readRecords();
    return records.find((record) => record[this.schema.primaryKey] === key) ?? null;
  }

  /** Strict scalar equality or exact membership of a string array. */
  async findByField(field, value) {
    checkField(this.schema, field);
    return this.getAll({ filter: { [field]: value } });
  }

  /** Count all application records, independent of pagination. */
  async count() {
    return (await this._readRecords()).length;
  }

  async _readRecords() { throw new Error('Implement record retrieval'); }

  /** Insert supplied fields with a generated ID. Return the complete record. */
  async create(data) { throw new Error('Implement create'); }

  /** Patch supplied fields only. Reject missing records and primary ID changes. */
  async update(id, data) { throw new Error('Implement update'); }

  /** Return { id, deleted: true } or reject with RECORD_NOT_FOUND. */
  async delete(id) { throw new Error('Implement delete'); }
}

module.exports = BaseRepository;
