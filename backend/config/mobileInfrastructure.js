const { createHmac } = require('node:crypto');
const { authSheets } = require('../database/auth/sheets');
const { mailAdapter, mailSettings } = require('../services/authMail');
const googleProvider = require('../services/mobileGoogle');
const validAuth = require('./authSettings');

function googleSettings(env) {
  const callback = env.MOBILE_GOOGLE_REDIRECT_URI;
  const google = {};
  const ids = new Set([env.GOOGLE_CLIENT_ID]);
  for (const platform of ['android', 'ios']) {
    const prefix = 'MOBILE_GOOGLE_' + platform.toUpperCase();
    const id = env[prefix + '_CLIENT_ID'];
    const secret = env[prefix + '_CLIENT_SECRET'];
    if (!id && !secret) continue;
    const provider = googleProvider(id, secret, callback);
    if (!provider || !secret?.trim() || ids.has(id)) throw new Error('Check ' + prefix + ' configuration.');
    ids.add(id);
    google[platform] = provider;
  }
  if (callback && !Object.keys(google).length) throw new Error('Missing mobile Google client.');
  return google;
}

async function infrastructure(config, env = process.env, openStore = authSheets) {
  const flag = env.MOBILE_AUTH_ENABLED ?? 'false';
  if (flag === 'false') return;
  if (flag !== 'true' || config.NODE_ENV !== 'staging' || !validAuth(config) ||
      config.GOOGLE_SHEETS_ACCESS_MODE !== 'readonly') throw new Error('Requires isolated HTTPS staging.');
  const google = googleSettings({ ...env, GOOGLE_CLIENT_ID: config.GOOGLE_CLIENT_ID });
  const mail = mailAdapter(mailSettings(env));
  const store = openStore(config, env);
  try {
    await store.ready();
    await mail.verify();
  } catch {
    await store.close();
    throw new Error('Verify migrations and SMTP connectivity.');
  }
  const timer = setInterval(() => {
    store.cleanup().catch(() => console.error('Authentication expiry cleanup failed.'));
  }, 600000).unref();
  return {
    store, deliver: mail.deliver, google,
    consume(key, max) {
      return store.limit(createHmac('sha256', config.SESSION_SECRET).update('mobile-limit:' + key).digest('hex'), max);
    },
    close() { clearInterval(timer); return store.close(); },
  };
}
module.exports = { infrastructure, googleSettings };
