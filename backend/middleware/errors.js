const { STATUS_CODES } = require('node:http');

function notFound(req, res) {
  res.status(404).json({ success: false, message: 'Route not found' });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error(error);

  const message = error.type === 'entity.parse.failed'
    ? 'Invalid JSON'
    : STATUS_CODES[status];
  res.status(status).json({ success: false, message });
}

module.exports = { notFound, errorHandler };
