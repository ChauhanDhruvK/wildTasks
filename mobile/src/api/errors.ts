const conflicts = {
  PROJECT_HAS_TASKS: 'This project has tasks. Remove the related tasks before deleting it.',
  PROJECT_DATE_CONFLICT: 'These dates would exclude an existing task. Adjust the project dates.',
  DUPLICATE_EMAIL: 'This email address is already in use.',
  LAST_ADMIN: 'Keep at least one active administrator linked to Google.',
  USER_HAS_LOGS: 'This member owns field logs. Deactivate the account instead.',
  USER_ASSIGNED_TO_TASKS: 'This member is assigned to tasks and cannot be deleted.',
  IDENTITY_LOCKED: 'A linked account’s email cannot be changed.',
};
const messages = {
  ...conflicts,
  READ_ONLY: 'The database is read-only. Changes are unavailable.',
  CONFIG: 'Check the API address and request settings.',
  CANCELLED: 'Request cancelled.',
  TIMEOUT: 'The server took too long to respond.',
  NETWORK: 'Unable to reach the server. Check the address and connection.',
  INVALID: 'Unexpected response from the server.',
  BAD_REQUEST: 'Check the request.',
  VALIDATION: 'Check the supplied values.',
  UNAUTHORIZED: 'Please sign in again.',
  FORBIDDEN: 'Access denied.',
  NOT_FOUND: 'The requested item was not found.',
  CONFLICT: 'Refresh and check the current record.',
  LIMITED: 'Request limit reached. Try again later.',
  SERVER: 'The server encountered a problem.',
  CONFIGURATION_UNAVAILABLE: 'The service is unavailable. Contact the operator.',
  UNAVAILABLE: 'Service temporarily unavailable.',
  UNCERTAIN: 'The change may have succeeded. Verify the record before trying again.',
};

type Kind = keyof typeof messages;
const byStatus: Partial<Record<number, Kind>> = {
  400: 'BAD_REQUEST', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND',
  409: 'CONFLICT', 422: 'VALIDATION', 429: 'LIMITED', 503: 'UNAVAILABLE',
};

export class ApiError extends Error {
  constructor(readonly kind: Kind, readonly status?: number, readonly fields: string[] = []) {
    super(messages[kind]);
  }
}

export function httpError(status: number, value: unknown): ApiError {
  const body = value as { code?: unknown; errors?: unknown };
  if (status === 409 && typeof body?.code === 'string' && Object.hasOwn(conflicts, body.code)) {
    return new ApiError(body.code as keyof typeof conflicts, status);
  }
  if (status === 403 && body?.code === 'DATABASE_READ_ONLY') return new ApiError('READ_ONLY', status);
  if (status === 400 && body?.code === 'VALIDATION_ERROR' || status === 422) {
    const fields = Array.isArray(body?.errors) ? body.errors.flatMap(issue =>
      typeof issue?.field === 'string' && /^[a-zA-Z][\w.]{0,63}$/.test(issue.field) ? [issue.field] : []) : [];
    return new ApiError('VALIDATION', status, fields);
  }
  if (status === 503 && (body?.code === 'AUTH_UNAVAILABLE' || body?.code === 'SCHEMA_MISMATCH')) {
    return new ApiError('CONFIGURATION_UNAVAILABLE', status);
  }
  if (status === 503 && body?.code === 'RATE_LIMIT_EXCEEDED') return new ApiError('LIMITED', status);
  if (status === 500 && body?.code === 'AMBIGUOUS_WRITE_RESULT') return new ApiError('UNCERTAIN', status);
  return new ApiError(byStatus[status] ?? 'SERVER', status);
}
