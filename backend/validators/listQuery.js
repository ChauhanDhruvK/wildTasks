const { z } = require('zod');

function positiveInteger(max = Number.MAX_SAFE_INTEGER) {
  const error = max === Number.MAX_SAFE_INTEGER
    ? 'Use a positive integer.'
    : 'Use an integer from 1 to ' + max + '.';
  return z.preprocess(
    (value) => typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value,
    z.int({ error }).positive({ error }).max(max, { error }),
  );
}

module.exports = {
  search: z.string({ error: 'Use a single search string.' }).trim().optional(),
  page: positiveInteger().default(1),
  limit: positiveInteger(100).default(10),
  sortOrder: z.enum(['asc', 'desc'], { error: 'Use asc or desc.' }).default('asc'),
};
