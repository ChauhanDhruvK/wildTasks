const AppError = require('../utils/appError');

function parseInput(schema, input) {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const errors = result.error.issues.map((issue) => {
    // Zod includes the caller's unrecognized keys in the default message.
    if (issue.code === 'unrecognized_keys') {
      return { field: 'request', message: 'Remove unsupported fields or query parameters.' };
    }
    return { field: issue.path.join('.') || 'request', message: issue.message };
  });
  throw new AppError('VALIDATION_ERROR', errors);
}

module.exports = parseInput;
