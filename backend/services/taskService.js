const AppError = require('../utils/appError');
const { DatabaseError } = require('../database/errors');
const parseInput = require('../validators/parseInput');
const sortAndPaginate = require('../utils/sortAndPaginate');
const {
  createTaskSchema, updateTaskSchema, taskDatesSchema, taskIdSchema, listTasksSchema,
  assignments, percentage,
} = require('../validators/taskValidator');
const { projectDatesSchema } = require('../validators/projectValidator');
const serializeRelationshipMutation = require('./relationshipMutations');
const resolveProgress = require('./taskProgress');

function checkStoredTask(task) {
  // The generic row mapper accepts arrays of strings and numeric cells.
  // The task API additionally requires distinct UUIDs and whole percentages.
  if (!assignments.safeParse(task.userIds).success || !percentage.safeParse(task.taskCompletedPercentage).success) {
    throw new DatabaseError('INVALID_RECORD');
  }
}

function matchesQuery(task, query, term) {
  return (!term || [task.taskName, task.desc, task.taskType].some((text) => text.toLowerCase().includes(term)))
    && (!query.projectId || task.projectId === query.projectId)
    && (!query.userId || task.userIds.includes(query.userId))
    && (!query.taskStatus || task.taskStatus === query.taskStatus)
    && (!query.taskFreq || task.taskFreq === query.taskFreq)
    && (query.taskType === undefined || task.taskType === query.taskType)
    && (query.minPercentage === undefined || task.taskCompletedPercentage >= query.minPercentage)
    && (query.maxPercentage === undefined || task.taskCompletedPercentage <= query.maxPercentage);
}

async function mutateExisting(operation) {
  try {
    return await operation();
  } catch (error) {
    if (error.code === 'RECORD_NOT_FOUND') throw new AppError('TASK_NOT_FOUND');
    throw error;
  }
}

function createTaskService({ taskRepository, projectRepository, userRepository }) {
  async function checkRelationships(task) {
    const project = await projectRepository.getById(task.projectId);
    if (!project) throw new AppError('PROJECT_NOT_FOUND');
    if (!projectDatesSchema.safeParse(project).success) throw new DatabaseError('INVALID_RECORD');
    if (task.startDate < project.startDate || task.endDate > project.endDate) {
      throw new AppError('TASK_DATE_OUTSIDE_PROJECT');
    }
    if (task.userIds.length) {
      const users = await userRepository.getAll();
      const known = new Set(users.map((user) => user.userId));
      if (task.userIds.some((id) => !known.has(id))) throw new AppError('ASSIGNED_USER_NOT_FOUND');
    }
  }

  async function getAllTasks(query = {}) {
    const options = parseInput(listTasksSchema, query);
    const term = options.search?.toLowerCase();
    const tasks = await taskRepository.getAll();
    const matches = tasks.filter((task) => {
      checkStoredTask(task);
      return matchesQuery(task, options, term);
    });
    return sortAndPaginate(matches, options, 'taskId');
  }

  async function getTaskById(id) {
    parseInput(taskIdSchema, { id });
    const task = await taskRepository.getById(id);
    if (!task) throw new AppError('TASK_NOT_FOUND');
    checkStoredTask(task);
    return task;
  }

  async function createTask(data) {
    const task = resolveProgress(parseInput(createTaskSchema, data));
    return serializeRelationshipMutation(async () => {
      await checkRelationships(task);
      return taskRepository.create(task);
    });
  }

  async function updateTask(id, data) {
    const changes = parseInput(updateTaskSchema, data);
    return serializeRelationshipMutation(async () => {
      const existing = await getTaskById(id);
      const patch = resolveProgress(changes, existing);
      const merged = { ...existing, ...patch };
      parseInput(taskDatesSchema, merged);
      await checkRelationships(merged);
      return mutateExisting(() => taskRepository.update(id, patch));
    });
  }

  async function deleteTask(id) {
    return serializeRelationshipMutation(async () => {
      await getTaskById(id);
      return mutateExisting(() => taskRepository.delete(id));
    });
  }

  return { getAllTasks, getTaskById, createTask, updateTask, deleteTask };
}

module.exports = { createTaskService };
