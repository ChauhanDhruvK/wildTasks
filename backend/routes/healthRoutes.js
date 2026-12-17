const { Router } = require('express');
const { health, databaseHealth } = require('../controllers/healthController');

const router = Router();

router.get('/', health);
router.get('/database', databaseHealth);

module.exports = router;
