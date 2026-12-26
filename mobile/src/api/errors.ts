const messages = {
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
