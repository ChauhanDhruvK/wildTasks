const { setTimeout: wait } = require('node:timers/promises');
const { DatabaseError, toDatabaseError } = require('../errors');

// Keep SDK retries off. Only reads are replayable after a lost response.
const requestOptions = { timeout: 10000, retry: false };

async function readWithRetry(request, sleep = wait) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await request(requestOptions);
    } catch (error) {
      const safe = toDatabaseError(error);
      const status = Number(error?.response?.status ?? error?.status ?? error?.code);
      const retryable = ['NETWORK_ERROR', 'RATE_LIMITED'].includes(safe.code)
        || [408, 500, 502, 503, 504].includes(status);
      if (!retryable || attempt >= 2) throw safe;
      await sleep(250 * 2 ** attempt + Math.floor(Math.random() * 100));
    }
  }
}

// Retain the original Phase 2 error names at the connection boundary.
function repositoryError(error) {
  const safe = toDatabaseError(error);
  if (safe.code === 'RATE_LIMITED') return new DatabaseError('RATE_LIMIT_EXCEEDED');
  if (['NETWORK_ERROR', 'UNAVAILABLE'].includes(safe.code)) return new DatabaseError('DATABASE_UNAVAILABLE');
  return safe;
}

async function writeOnce(request, id) {
  try {
    await request(requestOptions);
  } catch (error) {
    const safe = repositoryError(error);
    if (safe.code !== 'DATABASE_UNAVAILABLE') throw safe;
    // The caller can reconcile an unacknowledged append using its generated ID.
    const uncertain = new DatabaseError('AMBIGUOUS_WRITE_RESULT');
    Object.defineProperty(uncertain, 'attemptedId', { value: id });
    throw uncertain;
  }
}

module.exports = { readWithRetry, repositoryError, writeOnce };
