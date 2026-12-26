const { HOST, PORT, NODE_ENV } = require('./config/env');
const app = require('./app');
const { readFileSync } = require('node:fs');

function start() {
  if (NODE_ENV !== 'staging') return require('node:http').createServer(app);
  try {
    return require('node:https').createServer({
      cert: readFileSync(process.env.TLS_CERT_FILE),
      key: readFileSync(process.env.TLS_KEY_FILE),
      minVersion: 'TLSv1.2',
    }, app);
  } catch {
    throw new Error('Staging requires a valid TLS_CERT_FILE and matching TLS_KEY_FILE.');
  }
}

start().listen(PORT, HOST, (error) => {
  if (error) {
    console.error('Failed to start wildTasks:', error.code);
    process.exitCode = 1;
    return;
  }
  console.log('wildTasks backend listening on loopback port', PORT);
});
