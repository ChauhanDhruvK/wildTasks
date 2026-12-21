const { Router } = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const { tasks } = require('../database/schemas/sheetSchemas');

const query = z.strictObject({
  projectId: z.uuid().optional(),
  userId: z.uuid().optional(),
  taskStatus: z.enum(tasks.fields.taskStatus.options).optional(),
});

function createDashboardRoutes(controller) {
  const router = Router();
  router.get('/summary', validate({ query }), controller.summary);
  return router;
}

module.exports = { createDashboardRoutes };
