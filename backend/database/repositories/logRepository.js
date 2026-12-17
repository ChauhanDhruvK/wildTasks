const SheetRepository = require('./sheetRepository');
const schemas = require('../schemas/sheetSchemas');

class LogRepository extends SheetRepository {
  constructor(dependencies = {}) {
    super({ ...dependencies, schema: schemas.log });
  }
}

module.exports = LogRepository;
