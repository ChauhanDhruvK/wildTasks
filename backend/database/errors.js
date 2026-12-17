// Only fixed guidance may cross the database boundary. SDK errors may contain
// authorization headers, request URLs, file paths, or the response body.
const guidance = {
  INVALID_SPREADSHEET_ID: 'Set SPREADSHEET_ID to the ID between /d/ and /edit in the Sheets URL.',
  MISSING_CREDENTIALS: 'Set GOOGLE_APPLICATION_CREDENTIALS and provide a readable service account JSON key.',
  INVALID_CREDENTIALS: 'Check the service account JSON key, its active status and the system clock.',
  API_DISABLED: 'Enable the Google Sheets API in the service account’s Google Cloud project.',
  PERMISSION_DENIED: 'Check sharing for the service account. Reads require Viewer and writes require Editor.',
  DATABASE_READ_ONLY: 'Writes require readwrite mode and Editor access.',
  RECORD_NOT_FOUND: 'No record has that primary ID.',
  DUPLICATE_PRIMARY_ID: 'Duplicate primary ID detected. Resolve the conflict before proceeding.',
  INVALID_FIELD: 'Use only known fields. The primary ID is generated and immutable.',
  INVALID_RECORD: 'Invalid record, field value, primary ID or query options.',
  SCHEMA_MISMATCH: 'Check the sheet, header order and managed columns before proceeding.',
  DATABASE_UNAVAILABLE: 'Database unavailable. Check connectivity and service status.',
  RATE_LIMIT_EXCEEDED: 'Database read or write quota reached. Wait before trying again.',
  AMBIGUOUS_WRITE_RESULT: 'The write may have completed. Reconcile by primary ID before retrying.',
  NOT_FOUND: 'Check the spreadsheet ID and confirm that the service account can see the spreadsheet.',
  RATE_LIMITED: 'Google Sheets quota reached. Wait before retrying and check API quotas.',
  NETWORK_ERROR: 'Check connectivity to Google APIs and retry.',
  UNAVAILABLE: 'Google Sheets is unavailable. Check the service status and retry.',
};

class DatabaseError extends Error {
  constructor(code) {
    super(guidance[code]);
    this.code = code;
  }
}

function toDatabaseError(error) {
  if (error instanceof DatabaseError) return error;

  const status = Number(error?.response?.status ?? error?.status ?? error?.code);
  const details = error?.response?.data?.error;
  const reason = [
    details?.status, details?.message, details?.details?.[0]?.reason, details?.errors?.[0]?.reason,
    error?.errors?.[0]?.reason, typeof details === 'string' ? details : '', error?.message,
  ].join(' ');

  if (status === 429 || /rateLimitExceeded|quotaExceeded|RESOURCE_EXHAUSTED/i.test(reason)) {
    return new DatabaseError('RATE_LIMITED');
  }
  if (/SERVICE_DISABLED|accessNotConfigured|has not been used|API .*disabled|API .*not enabled/i.test(reason)) {
    return new DatabaseError('API_DISABLED');
  }
  if (status === 401 || /invalid_grant|invalid_client|unauthorized_client|invalid jwt/i.test(reason)) {
    return new DatabaseError('INVALID_CREDENTIALS');
  }
  if (status === 403) return new DatabaseError('PERMISSION_DENIED');
  if (status === 404) return new DatabaseError('NOT_FOUND');
  if (status === 400) return new DatabaseError('INVALID_SPREADSHEET_ID');
  const networkCode = error?.cause?.code ?? error?.code;
  if (error?.name === 'AbortError' || /^(EAI_|ECONN|ENOTFOUND|ETIMEDOUT|ENET|EHOST)/.test(networkCode)) {
    return new DatabaseError('NETWORK_ERROR');
  }
  return new DatabaseError('UNAVAILABLE');
}

module.exports = { DatabaseError, toDatabaseError };
