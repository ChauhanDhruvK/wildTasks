const SheetRepository = require('./sheetRepository');
const schemas = require('../schemas/sheetSchemas');

class ProjectRepository extends SheetRepository {
  constructor(dependencies = {}) {
    super({ ...dependencies, schema: schemas.projects });
  }
}

module.exports = ProjectRepository;
