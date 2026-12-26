// Shared by startup validation and the request-time fail-closed guard.
module.exports = function validAuth(config) {
  const idle = Number(config.SESSION_IDLE_TIMEOUT_MINUTES);
  const absolute = Number(config.SESSION_ABSOLUTE_TIMEOUT_HOURS);
  const secret = config.SESSION_SECRET;
  return /^[\w-]+\.apps\.googleusercontent\.com$/.test(config.GOOGLE_CLIENT_ID)
    && typeof secret === 'string' && secret.length >= 32 && new Set(secret).size >= 12
    && Number.isInteger(idle) && idle >= 1 && idle <= 1440
    && Number.isInteger(absolute) && absolute >= 1 && absolute <= 168;
};
