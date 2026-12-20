const { Router } = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const {
  createUserSchema, updateUserSchema, userIdSchema, listUsersSchema,
} = require('../validators/userValidator');

function createUserRoutes(controller) {
  const router = Router();
  const noQuery = z.strictObject({});
  const byId = validate({ params: userIdSchema, query: noQuery });

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/', validate({ query: listUsersSchema }), controller.getAllUsers);
  router.get('/:id', byId, controller.getUserById);
  router.post('/', validate({ query: noQuery, body: createUserSchema }), controller.createUser);
  router.put('/:id', byId, validate({ body: updateUserSchema }), controller.updateUser);
  router.delete('/:id', byId, controller.deleteUser);

  return router;
}

module.exports = { createUserRoutes };
