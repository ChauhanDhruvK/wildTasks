const config = require('./config/env');
const { HOST, PORT, NODE_ENV } = config;
const { infrastructure } = require('./config/mobileInfrastructure');
const app = require('./app');
const { readFileSync } = require('node:fs');

function start(handler) {
  if (NODE_ENV !== 'staging') return require('node:http').createServer(handler);
  try {
    return require('node:https').createServer({
      cert: readFileSync(process.env.TLS_CERT_FILE),
      key: readFileSync(process.env.TLS_KEY_FILE),
      minVersion: 'TLSv1.2',
    }, handler);
  } catch {
    throw Object.assign(new Error(), { code: 'STAGING_TLS' });
  }
}

async function listen() {
  const mobileOptions = await infrastructure(config);
  try {
    const server = start(mobileOptions ? app.createApp({ mobileOptions }) : app);
    server.once('close', () => { void mobileOptions?.close(); });
    server.listen(PORT, HOST, error => {
      if (error) {
        console.error('Failed to start wildTasks:', error.code);
        void mobileOptions?.close();
        process.exitCode = 1;
        return;
      }
      console.log('wildTasks backend listening on loopback port', PORT);
    });
  } catch (error) {
    await mobileOptions?.close();
    throw error;
  }
}

listen().catch(error => {
  if (error.code === 'STAGING_TLS') console.error('Staging requires a valid TLS_CERT_FILE and matching TLS_KEY_FILE.');
  else console.error('Startup refused. Check MOBILE_AUTH_ENABLED, HTTPS staging, database migrations, SMTP and OAuth settings.');
  process.exitCode = 1;
});
