const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { FRONTEND_URL } = require('./config/env');
const { notFound, errorHandler } = require('./middleware/errors');

const app = express();

app.use(helmet());
app.use(cors({ origin: [FRONTEND_URL] }));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'wildTasks backend is running' });
});

app.use(notFound);
app.use(errorHandler);

module.exports = app;
