const database = require('../database/connection');
const { NODE_ENV } = require('../config/env');

function health(req, res) {
  res.json({ success: true, message: 'wildTasks backend is running' });
}

async function databaseHealth(req, res) {
  res.locals.databaseHealth = true;
  res.set('Cache-Control', 'no-store');
  const { provider, connected, schemaValid, sheets } = await database.checkConnection();

  if (!schemaValid && NODE_ENV === 'development') {
    for (const sheet of sheets.filter((item) => !item.schemaValid)) {
      const advice = sheet.exists ? 'Check the headers and column order' : 'Check the tab name';
      console.error(`[database] ${sheet.sheetName}: ${advice}. Run npm run db:check for details.`);
    }
  }

  res.status(schemaValid ? 200 : 503).json({
    success: schemaValid,
    message: schemaValid
      ? 'Google Sheets database connected successfully'
      : 'Google Sheets connected but schema validation failed',
    data: {
      provider,
      connected,
      schemaValid,
      sheets: sheets.map((sheet) => ({ name: sheet.sheetName, schemaValid: sheet.schemaValid })),
    },
  });
}

module.exports = { health, databaseHealth };
