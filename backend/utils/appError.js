const messages = {
  LOGIN_LIMIT: 'Try again later.',
  AUTH_REQUIRED: 'Sign in again.',
  IDENTITY_REJECTED: 'Sign-in could not be verified.',
  ACCOUNT_DENIED: 'Sign-in unavailable for this account. Contact an administrator.',
  FORBIDDEN: 'Access denied.',
  AUTH_UNAVAILABLE: 'Authentication is unavailable.',
  LAST_ADMIN: 'Keep at least one active, linked administrator.',
  IDENTITY_LOCKED: 'Linked account email cannot be changed.',
  USER_HAS_LOGS: 'Deactivate the user to preserve field log ownership.',
  LOG_NOT_FOUND: 'Field log not found',
  TASK_DATE_OUTSIDE_PROJECT: 'Task dates must fall within the project dates',
  TASK_PROGRESS_CONFLICT: 'Task status and completion percentage are inconsistent',
  TASK_NOT_FOUND: 'Task not found',
  ASSIGNED_USER_NOT_FOUND: 'An assigned user was not found',
  PROJECT_DATE_CONFLICT: 'The new project dates would exclude an existing task',
  USER_NOT_FOUND: 'User not found',
  DUPLICATE_EMAIL: 'This email address is already in use',
  USER_ASSIGNED_TO_TASKS: 'Cannot delete a user assigned to tasks',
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
