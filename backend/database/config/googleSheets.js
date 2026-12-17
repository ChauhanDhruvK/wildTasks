const { readFile } = require('node:fs/promises');
const { createPrivateKey } = require('node:crypto');
const { GOOGLE_APPLICATION_CREDENTIALS } = require('../../config/env');
const { DatabaseError } = require('../errors');

const scopes = ['https://www.googleapis.com/auth/spreadsheets.readonly'];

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
  loadAccount = readServiceAccount,
  google,
} = {}) {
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

module.exports = { createClientProvider, getClient: createClientProvider() };
