const { STATUS_CODES } = require('node:http');

const { NODE_ENV } = require('../config/env');
const { DatabaseError } = require('../database/errors');
const AppError = require('../utils/appError');

const appStatuses = {
  LOGIN_LIMIT: 429,
  AUTH_REQUIRED: 401,
  IDENTITY_REJECTED: 401,
  ACCOUNT_DENIED: 403,
  FORBIDDEN: 403,
  AUTH_UNAVAILABLE: 503,
  LAST_ADMIN: 409,
  IDENTITY_LOCKED: 409,
  USER_HAS_LOGS: 409,
  LOG_NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  TASK_DATE_OUTSIDE_PROJECT: 400,
  TASK_PROGRESS_CONFLICT: 400,
  TASK_NOT_FOUND: 404,
  ASSIGNED_USER_NOT_FOUND: 404,
  PROJECT_DATE_CONFLICT: 409,
  PROJECT_NOT_FOUND: 404,
  PROJECT_HAS_TASKS: 409,
  USER_NOT_FOUND: 404,
  DUPLICATE_EMAIL: 409,
  USER_ASSIGNED_TO_TASKS: 409,
};
const databaseResponses = {
  DATABASE_READ_ONLY: [403, 'Database is read-only'],
  PERMISSION_DENIED: [403, 'Database access denied'],
  DATABASE_UNAVAILABLE: [503, 'Database unavailable'],
  RATE_LIMIT_EXCEEDED: [503, 'Database request limit reached'],
  SCHEMA_MISMATCH: [503, 'Database schema does not match the expected structure'],
  DUPLICATE_PRIMARY_ID: [500, 'Duplicate record IDs prevent this operation'],
  INVALID_RECORD: [500, 'Stored data could not be processed'],
  AMBIGUOUS_WRITE_RESULT: [500, 'Write outcome unknown. Verify the current record state before retrying.'],
};

function notFound(req, res) {
  res.status(404).json({ success: false, message: 'Route not found' });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  if (error instanceof AppError) {
    return res.status(appStatuses[error.code] ?? 500).json({
      success: false, code: error.code, message: error.message, errors: error.errors,
    });
  }

  if (error instanceof DatabaseError) {
    if (NODE_ENV === 'development') console.error(`[database] ${error.code}: ${error.message}`);
    if (res.locals.databaseHealth) {
      return res.status(503).json({
        success: false,
        message: 'Google Sheets database unavailable',
        data: { provider: 'google-sheets', connected: false, schemaValid: false, sheets: [] },
      });
    }

    const code = Object.hasOwn(databaseResponses, error.code) ? error.code : 'DATABASE_UNAVAILABLE';
    const [status, message] = databaseResponses[code];
    return res.status(status).json({ success: false, code, message });
  }

  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error('Unexpected server error');

  const message = error.type === 'entity.parse.failed'
    ? 'Invalid JSON'
    : STATUS_CODES[status];
  res.status(status).json({ success: false, message });
}

module.exports = { notFound, errorHandler };
