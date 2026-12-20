const createMutationQueue = require('../utils/createMutationQueue');

// Shared by project, task and user relationship changes. Enter only once at
// the service boundary. Never nest this queue with the email or field log queue.
module.exports = createMutationQueue();
