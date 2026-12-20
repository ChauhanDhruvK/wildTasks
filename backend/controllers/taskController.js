function createTaskController(service) {
  async function getAllTasks(req, res) {
    const data = await service.getAllTasks(res.locals.validated.query);
    res.json({ success: true, message: 'Tasks retrieved successfully', data });
  }

  async function getTaskById(req, res) {
    const data = await service.getTaskById(res.locals.validated.params.id);
    res.json({ success: true, message: 'Task retrieved successfully', data });
  }

  async function createTask(req, res) {
    const data = await service.createTask(res.locals.validated.body);
    res.status(201).json({ success: true, message: 'Task created successfully', data });
  }

  async function updateTask(req, res) {
    const { params, body } = res.locals.validated;
    const data = await service.updateTask(params.id, body);
    res.json({ success: true, message: 'Task updated successfully', data });
  }

  async function deleteTask(req, res) {
    const data = await service.deleteTask(res.locals.validated.params.id);
    res.json({ success: true, message: 'Task deleted successfully', data });
  }

  return { getAllTasks, getTaskById, createTask, updateTask, deleteTask };
}

module.exports = { createTaskController };
