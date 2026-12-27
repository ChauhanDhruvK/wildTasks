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

const createMobileService = require('./services/mobileAuth');
const createMobileRoutes = require('./routes/mobileAuthRoutes');
const createAuth = require('./middleware/auth');
const { allow, personal, managedUsers } = require('./services/accessPolicy');

function projectRouter({ projects, tasks }) {
  const service = createProjectService({ projectRepository: projects, taskRepository: tasks });
  return createProjectRoutes(createProjectController(service));
}

function userRouter(repos, actor, clock, revoke, recheck) {
  const { users, tasks } = repos;
  const service = createUserService({ userRepository: users, taskRepository: tasks });
  return createUserRoutes(createUserController(managedUsers(service, repos, revoke, recheck)));
}

function taskRouter({ tasks, projects, users }) {
  const service = createTaskService({
    taskRepository: tasks, projectRepository: projects, userRepository: users,
  });
  return createTaskRoutes(createTaskController(service));
}

function logRouter({ logs }, actor, clock, revoke, recheck) {
  const service = createLogService({ logRepository: logs, actor, clock, recheck });
  return createLogRoutes(createLogController(service));
}

function createApp({ repositories, clock, authenticate = createAuth, authOptions, mobileOptions } = {}) {
  const app = express();
  // Share lazy storage handles without ever caching an actor or scoped result.
  const handles = {};
  for (const name of ['projects', 'users', 'tasks', 'logs']) {
    let repository;
    Object.defineProperty(handles, name, { get: () => repository ??= (repositories ??= createRepositories())[name] });
  }
  const resolve = () => handles;
  const auth = authenticate({ ...authOptions, repositories: resolve });

  const mobile = auth.available && mobileOptions?.store && createMobileService({
    ...mobileOptions, users: () => handles.users, revokeWeb: auth.revoke,
  });
  const native = createMobileRoutes(mobile, mobileOptions?.limit, mobileOptions?.consume);
  const revoke = async id => {
    auth.revoke(id);
    if (mobile) await mobile.revoke(id);
  };
  function identify(req, res, next) {
    if (req.headers.authorization) return native.bearer(req, res, next);
    return auth.middleware(req, res, next);
  }
  function requireIdentity(req, res, next) {
    return req.headers.authorization && req.user ? next() : auth.requireAuth(req, res, next);
  }

  app.use(helmet());
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(cors({ origin: [FRONTEND_URL], credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/health', healthRoutes(auth));
  app.use('/api/mobile/v1/auth', native.router);
  app.use('/api/auth', auth.middleware, auth.router);

  function protect(resource, build) {
    app.use('/api/' + resource, identify, requireIdentity, allow(resource), (req, res, next) => {
      const repos = req.user.type === 'admin' ? resolve() : personal(resolve(), req.user);
      const router = build(repos, req.user, clock, revoke, req.recheck);
      return router(req, res, next);
    });
  }
  protect('projects', projectRouter);
  protect('users', userRouter);
  protect('tasks', taskRouter);
  protect('logs', logRouter);
  protect('dashboard', repos => createDashboardRoutes(createDashboardController(createDashboardService(repos, clock))));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = createApp();
module.exports.createApp = createApp;
