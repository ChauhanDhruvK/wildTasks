const { DatabaseError } = require('../database/errors');
const AppError = require('../utils/appError');
const createMutationQueue = require('../utils/createMutationQueue');
const sortAndPaginate = require('../utils/sortAndPaginate');
const parseInput = require('../validators/parseInput');
const {
  createLogSchema, updateLogSchema, recordSchema, logIdSchema, listLogsSchema, textFilters,
} = require('../validators/logValidator');

// Independent observations need no project, user or task locks.
const serializeLogMutation = createMutationQueue();
const searchable = [...textFilters, 'desc'];

function checkRecord(record) {
  // Do not return corrupt coordinates or credentials from an externally edited URL.
  if (!recordSchema.safeParse(record).success) throw new DatabaseError('INVALID_RECORD');
  return record;
}

async function mutateExisting(operation) {
  try {
    return await operation();
  } catch (error) {
    if (error.code === 'RECORD_NOT_FOUND') throw new AppError('LOG_NOT_FOUND');
    throw error;
  }
}

const { serializeAccount } = require('./authService');

function createLogService({ logRepository, actor, clock = () => new Date(), recheck }) {
  async function getAllLogs(query = {}) {
    const options = parseInput(listLogsSchema, query);
    const term = options.search?.toLowerCase();
    const filters = textFilters.filter((key) => options[key] !== undefined)
      .map((key) => [key, options[key].toLowerCase()]);
    const records = await logRepository.getAll();
    const matches = records.filter((record) => {
      checkRecord(record);
      return (!term || searchable.some((key) => record[key].toLowerCase().includes(term)))
        && filters.every(([key, value]) => record[key].trim().toLowerCase() === value)
        && (options.hasLocation === undefined || options.hasLocation === (record.lat !== ''))
        && (options.hasPhoto === undefined || options.hasPhoto === Boolean(record.photo.trim()));
    });
    return sortAndPaginate(matches, options, 'id', { blanksLast: true });
  }

  async function getLogById(id) {
    parseInput(logIdSchema, { id });
    const record = await logRepository.getById(id);
    if (!record) throw new AppError('LOG_NOT_FOUND');
    return checkRecord(record);
  }

  async function createLog(data) {
    const input = parseInput(createLogSchema, data);
    if (!actor) return logRepository.create(input);
    return serializeAccount(async () => {
      await recheck?.();
      const stamp = clock().toISOString();
      return logRepository.create({ ...input, createdBy: actor.userId, createdAt: stamp, updatedAt: stamp });
    });
  }

  async function updateLog(id, data) {
    const patch = parseInput(updateLogSchema, data);
    return serializeLogMutation(async () => {
      const existing = await getLogById(id);
      parseInput(recordSchema, { ...existing, ...patch });
      if (actor) patch.updatedAt = clock().toISOString();
      return mutateExisting(() => logRepository.update(id, patch));
    });
  }

  async function deleteLog(id) {
    return serializeLogMutation(async () => {
      await getLogById(id);
      return mutateExisting(() => logRepository.delete(id));
    });
  }

  return { getAllLogs, getLogById, createLog, updateLog, deleteLog };
}

module.exports = { createLogService };
