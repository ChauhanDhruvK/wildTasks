// Shared across service instances in this process. Enter once at the service
// boundary. Repository writes can queue below it, never in the opposite order.
// Email operations use a separate queue and never acquire this one.
let tail = Promise.resolve();

function serializeRelationshipMutation(operation) {
  const result = tail.then(operation);
  tail = result.then(() => undefined, () => undefined);
  return result;
}

module.exports = serializeRelationshipMutation;
