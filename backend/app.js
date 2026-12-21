const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { FRONTEND_URL } = require('./config/env');
const healthRoutes = require('./routes/healthRoutes');
const { createProjectRoutes } = require('./routes/projectRoutes');
const { createProjectController } = require('./controllers/projectController');
const { createProjectService } = require('./services/projectService');
const { createUserRoutes } = require('./routes/userRoutes');
const { createUserController } = require('./controllers/userController');
const { createUserService } = require('./services/userService');
const { createTaskRoutes } = require('./routes/taskRoutes');
const { createTaskController } = require('./controllers/taskController');
const { createTaskService } = require('./services/taskService');
const { createLogRoutes } = require('./routes/logRoutes');
const { createLogController } = require('./controllers/logController');
const { createLogService } = require('./services/logService');
const { createRepositories } = require('./database/repositories');
const { notFound, errorHandler } = require('./middleware/errors');

const { createDashboardRoutes } = require('./routes/dashboardRoutes');
const { createDashboardController } = require('./controllers/dashboardController');
const { createDashboardService } = require('./services/dashboardService');

function projectRouter({ projects, tasks }) {
  const service = createProjectService({ projectRepository: projects, taskRepository: tasks });
  return createProjectRoutes(createProjectController(service));
}

function userRouter({ users, tasks }) {
  const service = createUserService({ userRepository: users, taskRepository: tasks });
  return createUserRoutes(createUserController(service));
}

function taskRouter({ tasks, projects, users }) {
  const service = createTaskService({
    taskRepository: tasks, projectRepository: projects, userRepository: users,
  });
  return createTaskRoutes(createTaskController(service));
}

function logRouter({ logs }) {
  const service = createLogService({ logRepository: logs });
  return createLogRoutes(createLogController(service));
}

function createApp({ repositories, clock } = {}) {
  const app = express();

  // Each router resolves only its dependencies, sharing one repository factory per app.
  function lazyRouter(build) {
    let router;
    return (req, res, next) => {
      repositories ??= createRepositories();
      router ??= build(repositories);
      return router(req, res, next);
    };
  }

  app.use(helmet());
  // Protect field observations and dashboard summaries even when JSON parsing fails before routing.
  app.use(['/api/logs', '/api/dashboard'], (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(cors({ origin: [FRONTEND_URL] }));
  app.use(express.json());

  app.use('/api/health', healthRoutes);
  app.use('/api/projects', lazyRouter(projectRouter));
  app.use('/api/users', lazyRouter(userRouter));
  app.use('/api/tasks', lazyRouter(taskRouter));
  app.use('/api/logs', lazyRouter(logRouter));

  app.use('/api/dashboard', lazyRouter(repos =>
    createDashboardRoutes(createDashboardController(createDashboardService(repos, clock)))));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = createApp();
module.exports.createApp = createApp;
