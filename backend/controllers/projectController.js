// Express 5 forwards rejected async handlers to the centralized error middleware.
function createProjectController(service) {
  async function getAllProjects(req, res) {
    const data = await service.getAllProjects(res.locals.validated.query);
    res.json({ success: true, message: 'Projects retrieved successfully', data });
  }

  async function getProjectById(req, res) {
    const data = await service.getProjectById(res.locals.validated.params.id);
    res.json({ success: true, message: 'Project retrieved successfully', data });
  }

  async function createProject(req, res) {
    const data = await service.createProject(res.locals.validated.body);
    res.status(201).json({ success: true, message: 'Project created successfully', data });
  }

  async function updateProject(req, res) {
    const { params, body } = res.locals.validated;
    const data = await service.updateProject(params.id, body);
    res.json({ success: true, message: 'Project updated successfully', data });
  }

  async function deleteProject(req, res) {
    const data = await service.deleteProject(res.locals.validated.params.id);
    res.json({ success: true, message: 'Project deleted successfully', data });
  }

  return { getAllProjects, getProjectById, createProject, updateProject, deleteProject };
}

module.exports = { createProjectController };
