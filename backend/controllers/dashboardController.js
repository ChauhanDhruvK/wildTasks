function createDashboardController(service) {
  async function summary(req, res) {
    const data = await service.getDashboardSummary(res.locals.validated.query);
    res.json({ success: true, message: 'Dashboard retrieved successfully', data });
  }
  return { summary };
}

module.exports = { createDashboardController };
