const { authSheets } = require('../database/auth/sheets');
const { mailSettings, mailAdapter } = require('../services/authMail');
const config = require('../config/env');

async function run(command) {
  if (config.NODE_ENV === 'production') throw new Error();
  if (command === 'smtp') {
    await mailAdapter(mailSettings(process.env)).verify();
    console.log('SMTP TLS and authentication verified. No message sent.');
    return;
  }
  const db = authSheets(config, process.env);
  try {
    if (command === 'migrate') {
      await db.migrate();
      await db.ready();
      console.log('Authentication migrations verified.');
    } else if (command === 'ready') {
      await db.ready();
      console.log('Encrypted authentication data verified.');
    } else if (command === 'check') {
      await db.ping();
      console.log('wildTasks_TEST metadata reachable. Run ready to verify existing auth data.');
    } else throw new Error();
  } finally { await db.close(); }
}

run(process.argv[2]).catch(() => {
  console.error('Authentication infrastructure check failed. Check settings, certificates, permissions and migrations.');
  process.exitCode = 1;
});
