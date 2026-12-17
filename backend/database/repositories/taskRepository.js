const SheetRepository = require('./sheetRepository');
const schemas = require('../schemas/sheetSchemas');

class TaskRepository extends SheetRepository {
  constructor(dependencies = {}) {
    super({ ...dependencies, schema: schemas.tasks });
  }
}

module.exports = TaskRepository;
