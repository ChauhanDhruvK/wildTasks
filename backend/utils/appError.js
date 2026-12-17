const messages = {
  VALIDATION_ERROR: 'Request validation failed',
  PROJECT_NOT_FOUND: 'Project not found',
  PROJECT_HAS_TASKS: 'Cannot delete a project with related tasks',
};

class AppError extends Error {
  constructor(code, errors) {
    super(messages[code]);
    this.code = code;
    this.errors = errors;
  }
}

module.exports = AppError;
