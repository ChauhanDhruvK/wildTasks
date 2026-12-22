const { Router } = require('express');
const { health, databaseHealth } = require('../controllers/healthController');

module.exports = function healthRoutes(auth) {
  const router = Router();

  router.get('/', health);
  router.get('/database', auth.middleware, auth.requireAuth, databaseHealth);

  return router;
};
