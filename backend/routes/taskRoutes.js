const { Router } = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const {
  createTaskSchema, updateTaskSchema, taskIdSchema, listTasksSchema,
} = require('../validators/taskValidator');

function createTaskRoutes(controller) {
  const router = Router();
  const noQuery = z.strictObject({});
  const byId = validate({ params: taskIdSchema, query: noQuery });

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/', validate({ query: listTasksSchema }), controller.getAllTasks);
  router.get('/:id', byId, controller.getTaskById);
  router.post('/', validate({ query: noQuery, body: createTaskSchema }), controller.createTask);
  router.put('/:id', byId, validate({ body: updateTaskSchema }), controller.updateTask);
  router.delete('/:id', byId, controller.deleteTask);

  return router;
}

module.exports = { createTaskRoutes };
