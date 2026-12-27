const AppError = require('../utils/appError');
const { serializeAccount } = require('./authService');

function allow(resource) {
  const methods = {
    projects: ['GET', 'HEAD'], tasks: ['GET', 'HEAD', 'PUT'],
    logs: ['GET', 'HEAD', 'POST', 'PUT'], dashboard: ['GET', 'HEAD'], users: [],
  };
  return (req, res, next) => {
    if (req.user?.type === 'admin') return next();
    if (req.user?.type !== 'user' || !methods[resource]?.includes(req.method)) throw new AppError('FORBIDDEN');
    if (resource === 'tasks' && req.method === 'PUT' &&
        Object.keys(req.body ?? {}).some(key => !['taskStatus', 'taskCompletedPercentage'].includes(key))) {
      throw new AppError('FORBIDDEN');
    }
    if (['tasks', 'dashboard'].includes(resource) && req.query.userId && req.query.userId !== req.user.userId) {
      throw new AppError('FORBIDDEN');
    }
    next();
  };
}

// Scope before business filtering, pagination, aggregates and detail lookups.
// Construct per request. A progress edit reads again inside the relationship queue.
function personal(repos, user) {
  const { userId } = user;
  const assigned = task => task?.userIds.includes(userId);
  const ownTask = task => ({ ...task, userIds: [userId] });
  const owned = log => log?.createdBy === userId;
  let taskList;
  const tasks = {
    getAll: () => taskList ??= repos.tasks.getAll().then(rows => rows.filter(assigned).map(ownTask)),
    async getById(id) {
      const task = await repos.tasks.getById(id);
      return assigned(task) ? ownTask(task) : null;
    },
    async update(id, patch) {
      if (!await this.getById(id)) throw new AppError('TASK_NOT_FOUND');
      return ownTask(await repos.tasks.update(id, patch));
    },
  };
  const projects = {
    async getAll() {
      const ids = new Set((await tasks.getAll()).map(t => t.projectId));
      return (await repos.projects.getAll()).filter(p => ids.has(p.projectId));
    },
    async getById(id) {
      return (await tasks.getAll()).some(t => t.projectId === id) ? repos.projects.getById(id) : null;
    },
  };
  const logs = {
    async getAll() { return (await repos.logs.getAll()).filter(owned); },
    async getById(id) {
      const log = await repos.logs.getById(id);
      return owned(log) ? log : null;
    },
    create: data => repos.logs.create(data),
    update: (id, patch) => repos.logs.update(id, patch),
  };
  return { tasks, projects, logs, users: { getAll: async () => [user] } };
}

function managedUsers(service, repos, revoke, recheck) {
  const activeAdmin = u => u.type === 'admin' && u.isActive === true;
  async function protect(id, patch) {
    await recheck?.();
    const users = await repos.users.getAll();
    const current = users.find(u => u.userId === id);
    if (!current) throw new AppError('USER_NOT_FOUND');
    if (patch?.email && current.googleSub && patch.email !== current.email.trim().toLowerCase()) {
      throw new AppError('IDENTITY_LOCKED');
    }
    if (activeAdmin(current) && (!patch || !activeAdmin({ ...current, ...patch })) &&
        !users.some(u => u.userId !== id && activeAdmin(u) && u.googleSub)) throw new AppError('LAST_ADMIN');
  }
  return {
    ...service,
    createUser: data => serializeAccount(async () => {
      await recheck?.();
      return service.createUser(data);
    }),
    updateUser: (id, patch) => serializeAccount(async () => {
      await protect(id, patch);
      if ('type' in patch || 'isActive' in patch || 'email' in patch) await revoke(id);
      return service.updateUser(id, patch);
    }),
    deleteUser: id => serializeAccount(async () => {
      await protect(id);
      if ((await repos.logs.findByField('createdBy', id)).length) throw new AppError('USER_HAS_LOGS');
      const result = await service.deleteUser(id);
      await revoke(id);
      return result;
    }),
  };
}

module.exports = { allow, personal, managedUsers };
