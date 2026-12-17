const { STATUS_CODES } = require('node:http');

const { NODE_ENV } = require('../config/env');
const { DatabaseError } = require('../database/errors');

function notFound(req, res) {
  res.status(404).json({ success: false, message: 'Route not found' });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  if (error instanceof DatabaseError) {
    if (NODE_ENV === 'development') console.error(`[database] ${error.code}: ${error.message}`);
    return res.status(503).json({
      success: false,
      message: 'Google Sheets database unavailable',
      data: { provider: 'google-sheets', connected: false, schemaValid: false, sheets: [] },
    });
  }

  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error('Unexpected server error');

  const message = error.type === 'entity.parse.failed'
    ? 'Invalid JSON'
    : STATUS_CODES[status];
  res.status(status).json({ success: false, message });
}

module.exports = { notFound, errorHandler };
