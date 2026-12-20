// Share each queue across service instances. Await the repository write before
// advancing, and return failures to the caller without poisoning later work.
function createMutationQueue() {
  let tail = Promise.resolve();
  return (operation) => {
    const result = tail.then(operation);
    tail = result.then(() => undefined, () => undefined);
    return result;
  };
}

module.exports = createMutationQueue;
