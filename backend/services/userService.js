const serializeRelationshipMutation = require('./relationshipMutations');
const AppError = require('../utils/appError');
const parseInput = require('../validators/parseInput');
const sortAndPaginate = require('../utils/sortAndPaginate');
const {
  createUserSchema, updateUserSchema, userIdSchema, listUsersSchema, normalizeEmail,
} = require('../validators/userValidator');

// All service instances in this process share this queue. The repository uses
// its own independent write queue and never needs to acquire this one.
let emailQueue = Promise.resolve();
function serializeEmailWrite(operation) {
  const result = emailQueue.then(operation);
  // Return the original outcome to the caller and release the queue on either outcome.
  emailQueue = result.then(() => undefined, () => undefined);
  return result;
}

function checkEmail(users, email, currentId) {
  if (users.some((user) => user.userId !== currentId && normalizeEmail(user.email) === email)) {
    throw new AppError('DUPLICATE_EMAIL');
  }
}

async function mutateExisting(operation) {
  try {
    return await operation();
  } catch (error) {
    if (error.code === 'RECORD_NOT_FOUND') throw new AppError('USER_NOT_FOUND');
    throw error;
  }
}

function createUserService({ userRepository, taskRepository }) {
  async function getAllUsers(query = {}) {
    const options = parseInput(listUsersSchema, query);
    const term = options.search?.toLowerCase();
    const users = await userRepository.getAll();
    const matches = users.filter((user) =>
      (!options.type || user.type === options.type)
      && (!term || normalizeEmail(user.email).includes(term) || user.mobile.includes(term)));
    return sortAndPaginate(matches, options, 'userId');
  }

  async function getUserById(id) {
    parseInput(userIdSchema, { id });
    const user = await userRepository.getById(id);
    if (!user) throw new AppError('USER_NOT_FOUND');
    return user;
  }

  async function createUser(data) {
    const input = parseInput(createUserSchema, data);
    return serializeEmailWrite(async () => {
      checkEmail(await userRepository.getAll(), input.email);
      return userRepository.create(input);
    });
  }

  async function updateUser(id, data) {
    const patch = parseInput(updateUserSchema, data);
    const write = () => mutateExisting(() => userRepository.update(id, patch));
    if (patch.email === undefined) {
      await getUserById(id);
      return write();
    }

    parseInput(userIdSchema, { id });
    return serializeEmailWrite(async () => {
      // One snapshot supplies both the existence and uniqueness checks.
      const users = await userRepository.getAll();
      if (!users.some((user) => user.userId === id)) throw new AppError('USER_NOT_FOUND');
      checkEmail(users, patch.email, id);
      return write();
    });
  }

  async function deleteUser(id) {
    return serializeRelationshipMutation(async () => {
      await getUserById(id);
      const tasks = await taskRepository.findByField('userIds', id);
      if (tasks.length) throw new AppError('USER_ASSIGNED_TO_TASKS');
      return mutateExisting(() => userRepository.delete(id));
    });
  }

  return { getAllUsers, getUserById, createUser, updateUser, deleteUser };
}

module.exports = { createUserService };
