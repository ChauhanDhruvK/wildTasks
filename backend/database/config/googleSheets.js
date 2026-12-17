const { readFile } = require('node:fs/promises');
const { createPrivateKey } = require('node:crypto');
const { GOOGLE_APPLICATION_CREDENTIALS, GOOGLE_SHEETS_ACCESS_MODE } = require('../../config/env');
const { DatabaseError } = require('../errors');

const readOnlyScope = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const readWriteScope = 'https://www.googleapis.com/auth/spreadsheets';

async function readServiceAccount(file) {
  if (!file) throw new DatabaseError('MISSING_CREDENTIALS');

  let contents;
  try {
    contents = await readFile(file, 'utf8');
  } catch {
    throw new DatabaseError('MISSING_CREDENTIALS');
  }

  try {
    const account = JSON.parse(contents);
    if (account.type !== 'service_account' || typeof account.client_email !== 'string'
      || !account.client_email.includes('@')
      || typeof account.private_key !== 'string'
      || createPrivateKey(account.private_key).asymmetricKeyType !== 'rsa') {
      throw new Error();
    }
    return account;
  } catch {
    throw new DatabaseError('INVALID_CREDENTIALS');
  }
}

function createClientProvider({
  credentialsPath = GOOGLE_APPLICATION_CREDENTIALS,
  accessMode = GOOGLE_SHEETS_ACCESS_MODE,
  loadAccount = readServiceAccount,
  google,
} = {}) {
  const scopes = [accessMode === 'readwrite' ? readWriteScope : readOnlyScope];
  let pending;

  async function initialize() {
    const account = await loadAccount(credentialsPath);
    const api = google ?? require('googleapis').google;
    // Specify a service account explicitly so ambient credentials cannot be used.
    const authClient = new api.auth.JWT({
      email: account.client_email,
      key: account.private_key,
      scopes,
    });
    const auth = new api.auth.GoogleAuth({ authClient, scopes });
    return api.sheets({ version: 'v4', auth: await auth.getClient() });
  }

  return function getClient() {
    // Share a single initialization across simultaneous health checks.
    pending ??= initialize().catch((error) => {
      pending = undefined;
      if (error instanceof DatabaseError) throw error;
      throw new DatabaseError('INVALID_CREDENTIALS');
    });
    return pending;
  };
}

const getClient = createClientProvider();
// Verification commands always use the narrow scope, even in a write-enabled shell.
const getReadOnlyClient = GOOGLE_SHEETS_ACCESS_MODE === 'readonly'
  ? getClient
  : createClientProvider({ accessMode: 'readonly' });

module.exports = { createClientProvider, getClient, getReadOnlyClient };
