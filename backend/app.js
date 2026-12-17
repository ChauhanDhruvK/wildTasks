const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { FRONTEND_URL } = require('./config/env');
const healthRoutes = require('./routes/healthRoutes');
const { createProjectRoutes } = require('./routes/projectRoutes');
const { createProjectController } = require('./controllers/projectController');
const { createProjectService } = require('./services/projectService');
const { createRepositories } = require('./database/repositories');
const { notFound, errorHandler } = require('./middleware/errors');

function projectRouter({ projects, tasks }) {
  const service = createProjectService({ projectRepository: projects, taskRepository: tasks });
  return createProjectRoutes(createProjectController(service));
}

function createApp({ repositories } = {}) {
  const app = express();
  let projects;

  app.use(helmet());
  app.use(cors({ origin: [FRONTEND_URL] }));
  app.use(express.json());

  app.use('/api/health', healthRoutes);
  app.use('/api/projects', (req, res, next) => {
    // Health checks and startup never need the repository factory.
    projects ??= projectRouter(repositories ?? createRepositories());
    return projects(req, res, next);
  });

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = createApp();
module.exports.createApp = createApp;
