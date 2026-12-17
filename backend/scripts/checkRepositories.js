const { createRepositories } = require('../database/repositories');
const { toDatabaseError } = require('../database/errors');
const schemas = require('../database/schemas/sheetSchemas');
const { isBlankId } = require('../database/utils/rowMapper');

async function run(repositories = createRepositories({ accessMode: 'readonly' }), output = console) {
  let failed = false;
  for (const [name, schema] of Object.entries(schemas)) {
    const repository = repositories[name === 'log' ? 'logs' : name];
    try {
      const records = await repository.getAll();
      const count = await repository.count();
      if (records.length !== count || records.some((record) => isBlankId(record[schema.primaryKey]))) {
        output.error(`${name}: inconsistent count or blank primary ID. Check for concurrent edits.`);
        failed = true;
        continue;
      }
      output.log(`${name}: ${count} ${count === 1 ? 'record' : 'records'}. No blank IDs returned.`);
    } catch (error) {
      const safe = toDatabaseError(error);
      output.error(`${name}: NOT VERIFIED [${safe.code}] ${safe.message}`);
      failed = true;
    }
  }
  return failed ? 1 : 0;
}

if (require.main === module) {
  run().then((code) => { process.exitCode = code; });
}

module.exports = { run };
