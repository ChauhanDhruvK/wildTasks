const BaseRepository = require('./baseRepository');
const { DatabaseError } = require('../errors');
const { primaryId, validateData } = require('../utils/rowMapper');

// Explicit test double. No environment switch or failed Sheets call selects it.
class InMemoryRepository extends BaseRepository {
  #records = new Map();

  constructor({ schema, records = [] }) {
    super(schema);
    for (const record of records) {
      const { [schema.primaryKey]: id, ...data } = record;
      const key = primaryId(id);
      this.#insert(key, this._newRecord(data, key));
    }
  }

  #insert(id, record) {
    if (this.#records.has(id)) throw new DatabaseError('DUPLICATE_PRIMARY_ID');
    this.#records.set(id, record);
  }

  async _readRecords() {
    return structuredClone([...this.#records.values()]);
  }

  async create(data) {
    const record = this._newRecord(data);
    this.#insert(record[this.schema.primaryKey], record);
    return structuredClone(record);
  }

  async update(id, data) {
    const key = primaryId(id);
    const patch = validateData(this.schema, data);
    const record = this.#records.get(key);
    if (!record) throw new DatabaseError('RECORD_NOT_FOUND');
    Object.assign(record, patch);
    return structuredClone(record);
  }

  async delete(id) {
    const key = primaryId(id);
    if (!this.#records.delete(key)) throw new DatabaseError('RECORD_NOT_FOUND');
    return { id: key, deleted: true };
  }
}

module.exports = InMemoryRepository;
