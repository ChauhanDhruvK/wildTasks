const { HOST, PORT } = require('./config/env');
const app = require('./app');

app.listen(PORT, HOST, (error) => {
  if (error) {
    console.error('Failed to start wildTasks:', error.message);
    process.exitCode = 1;
    return;
  }

  console.log(`wildTasks backend listening on http://${HOST}:${PORT}`);
});
