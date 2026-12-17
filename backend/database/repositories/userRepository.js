const SheetRepository = require('./sheetRepository');
const schemas = require('../schemas/sheetSchemas');

class UserRepository extends SheetRepository {
  constructor(dependencies = {}) {
    super({ ...dependencies, schema: schemas.users });
  }
}

module.exports = UserRepository;
