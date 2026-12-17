const { test } = require('node:test');
const assert = require('node:assert/strict');
const BaseRepository = require('../database/repositories/baseRepository');
const InMemoryRepository = require('../database/repositories/inMemoryRepository');
const schemas = require('../database/schemas/sheetSchemas');
const { fixture } = require('./repositoryFixture');

const adapters = {
  memory: () => new InMemoryRepository({ schema: schemas.tasks }),
  sheets: () => fixture().repositories.tasks,
};

for (const [name, make] of Object.entries(adapters)) {
  test(`${name}: empty dataset, unknown IDs and missing mutation targets`, async () => {
    const repository = make();
    assert.ok(repository instanceof BaseRepository);
    assert.deepEqual(await repository.getAll(), []);
    assert.equal(await repository.count(), 0);
    assert.equal(await repository.getById('unknown'), null);
    assert.deepEqual(await repository.findByField('userIds', 'missing'), []);
    await assert.rejects(repository.update('unknown', { desc: 'text' }), { code: 'RECORD_NOT_FOUND' });
    await assert.rejects(repository.delete('unknown'), { code: 'RECORD_NOT_FOUND' });
    await assert.rejects(repository.delete('  '), { code: 'INVALID_RECORD' });
  });

  test(`${name}: UUIDs, partial updates, array copies and physical deletion results`, async () => {
    const repository = make();
    const input = { taskName: 'task', userIds: ['u1', 'u2'], taskCompletedPercentage: 50 };
    const first = await repository.create(input);
    const second = await repository.create(input);
    assert.match(first.taskId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.notEqual(first.taskId, second.taskId);
    assert.deepEqual(Object.keys(first), schemas.tasks.headers);
    assert.equal(await repository.count(), 2);
    input.userIds.push('changed');
    first.userIds.pop();
    (await repository.getAll())[0].userIds.length = 0;
    (await repository.getById(first.taskId)).userIds.push('mutated');
    const updated = await repository.update(first.taskId, { taskName: '', taskCompletedPercentage: 0 });
    assert.equal(updated.taskId, first.taskId);
    assert.equal(updated.taskCompletedPercentage, 0);
    assert.equal(updated.taskName, '');
    assert.deepEqual(updated.userIds, ['u1', 'u2']);
    updated.userIds.pop();
    assert.deepEqual((await repository.getById(first.taskId)).userIds, ['u1', 'u2']);
    assert.deepEqual(await repository.delete(first.taskId), { id: first.taskId, deleted: true });
    assert.equal(await repository.getById(first.taskId), null);
    assert.deepEqual(await repository.getAll(), [second]);
  });

  test(`${name}: immutable IDs and schema validation before writes`, async () => {
    const repository = make();
    const original = await repository.create({ taskName: 'before' });
    for (const patch of [{ taskId: original.taskId }, { other: true }, { constructor: 2 }]) {
      await assert.rejects(repository.create(patch), { code: 'INVALID_FIELD' });
      await assert.rejects(repository.update(original.taskId, patch), { code: 'INVALID_FIELD' });
    }
    for (const patch of [{}, { taskCompletedPercentage: 101 }, { taskStatus: 'bad' }, { userIds: [0] }]) {
      await assert.rejects(repository.update(original.taskId, patch), { code: 'INVALID_RECORD' });
    }
    assert.deepEqual(await repository.getAll(), [original]);
  });

  test(`${name}: filters, numeric sorting, pagination, strict equality and array membership`, async () => {
    const repository = make();
    const a = await repository.create({ taskName: 'one', userIds: ['u'], taskCompletedPercentage: 2 });
    const b = await repository.create({ taskName: 'two', userIds: ['u', 'v'], taskCompletedPercentage: 10 });
    await repository.create({ taskName: 'third', userIds: ['uv'] });
    assert.deepEqual(await repository.findByField('userIds', 'u'), [a, b]);
    assert.deepEqual(await repository.findByField('taskName', 'One'), []);
    assert.deepEqual(await repository.findByField('taskCompletedPercentage', '2'), []);
    assert.deepEqual(await repository.findByField('taskCompletedPercentage', 2), [a]);
    assert.deepEqual(await repository.getAll({ filter: { userIds: 'u', taskName: 'two' } }), [b]);
    const page = { sortBy: 'taskCompletedPercentage', direction: 'desc', limit: 1 };
    assert.deepEqual(await repository.getAll(page), [b]);
    assert.deepEqual(await repository.getAll({ ...page, offset: 1 }), [a]);
    assert.deepEqual(await repository.getAll({ limit: 0 }), []);
    assert.equal(await repository.count(), 3);
    await assert.rejects(repository.findByField('__proto__', 'one'), { code: 'INVALID_FIELD' });
    await assert.rejects(repository.getAll({ sortBy: 'other' }), { code: 'INVALID_FIELD' });
    await assert.rejects(repository.getAll({ filter: { unknown: 0 } }), { code: 'INVALID_FIELD' });
    await assert.rejects(repository.getAll({ offset: -1 }), { code: 'INVALID_RECORD' });
  });
}

test('memory fixture copies its seed, detects duplicates, and rejects invalid primary keys', async () => {
  const options = { schema: schemas.tasks, records: [{ taskId: 'seed', userIds: ['u'] }] };
  const repository = new InMemoryRepository(options);
  options.records[0].userIds.pop();
  assert.deepEqual((await repository.getById('seed')).userIds, ['u']);
  options.records.push({ taskId: ' seed ', taskName: 'other' });
  assert.throws(() => new InMemoryRepository(options), { code: 'DUPLICATE_PRIMARY_ID' });
});
