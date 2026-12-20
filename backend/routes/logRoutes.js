const { Router } = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const {
  createLogSchema, updateLogSchema, logIdSchema, listLogsSchema,
} = require('../validators/logValidator');

function createLogRoutes(controller) {
  const router = Router();
  const noQuery = z.strictObject({});
  const byId = validate({ params: logIdSchema, query: noQuery });

  router.get('/', validate({ query: listLogsSchema }), controller.getAllLogs);
  router.get('/:id', byId, controller.getLogById);
  router.post('/', validate({ query: noQuery, body: createLogSchema }), controller.createLog);
  router.put('/:id', byId, validate({ body: updateLogSchema }), controller.updateLog);
  router.delete('/:id', byId, controller.deleteLog);

  return router;
}

module.exports = { createLogRoutes };
