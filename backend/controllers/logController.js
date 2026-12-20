function createLogController(service) {
  async function getAllLogs(req, res) {
    const data = await service.getAllLogs(res.locals.validated.query);
    res.json({ success: true, message: 'Field logs retrieved successfully', data });
  }

  async function getLogById(req, res) {
    const data = await service.getLogById(res.locals.validated.params.id);
    res.json({ success: true, message: 'Field log retrieved successfully', data });
  }

  async function createLog(req, res) {
    const data = await service.createLog(res.locals.validated.body);
    res.status(201).json({ success: true, message: 'Field log created successfully', data });
  }

  async function updateLog(req, res) {
    const { params, body } = res.locals.validated;
    const data = await service.updateLog(params.id, body);
    res.json({ success: true, message: 'Field log updated successfully', data });
  }

  async function deleteLog(req, res) {
    const data = await service.deleteLog(res.locals.validated.params.id);
    res.json({ success: true, message: 'Field log deleted successfully', data });
  }

  return { getAllLogs, getLogById, createLog, updateLog, deleteLog };
}

module.exports = { createLogController };
