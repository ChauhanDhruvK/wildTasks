const { postgres } = require('../database/auth/postgres');
const { mailSettings, mailAdapter } = require('../services/authMail');
const config = require('../config/env');

async function run(command) {
  if (config.NODE_ENV === 'production') throw new Error();
  if (command === 'smtp') {
    await mailAdapter(mailSettings(process.env)).verify();
    console.log('SMTP TLS and authentication verified. No message sent.');
    return;
  }
  const db = postgres(process.env);
  try {
    if (command === 'migrate') {
      await db.migrate();
      await db.ready();
      console.log('Authentication migrations verified.');
    } else if (command === 'check') {
      await db.ping();
      console.log('Authentication database reachable.');
    } else throw new Error();
  } finally { await db.close(); }
}

run(process.argv[2]).catch(() => {
  console.error('Authentication infrastructure check failed. Check settings, certificates, permissions and migrations.');
  process.exitCode = 1;
});
