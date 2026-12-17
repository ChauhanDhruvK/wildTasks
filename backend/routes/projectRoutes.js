const { Router } = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const {
  createProjectSchema, updateProjectSchema, projectIdSchema, listProjectsSchema,
} = require('../validators/projectValidator');

function createProjectRoutes(controller) {
  const router = Router();
  const noQuery = z.strictObject({});
  const byId = validate({ params: projectIdSchema, query: noQuery });

  router.get('/', validate({ query: listProjectsSchema }), controller.getAllProjects);
  router.get('/:id', byId, controller.getProjectById);
  router.post('/', validate({ query: noQuery, body: createProjectSchema }), controller.createProject);
  // PUT accepts a nonempty partial update and preserves omitted fields.
  router.put('/:id', byId, validate({ body: updateProjectSchema }), controller.updateProject);
  router.delete('/:id', byId, controller.deleteProject);

  return router;
}

module.exports = { createProjectRoutes };
