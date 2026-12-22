const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setImmediate } = require('node:timers/promises');
const { createUserService } = require('../services/userService');
const { DatabaseError } = require('../database/errors');
const { input, first, second, third, assigned, memory } = require('./userFixture');

const id = first.userId;
const all = [first, second, third];
const invalid = { code: 'VALIDATION_ERROR' };
const missing = { code: 'USER_NOT_FOUND' };
const duplicate = { code: 'DUPLICATE_EMAIL' };

function serviceFor({ users, tasks }) {
  return createUserService({ userRepository: users, taskRepository: tasks });
}

function setup(users, tasks) {
  const stores = memory(users, tasks);
  return { ...stores, service: serviceFor(stores) };
}

test('empty user list defaults to page one and zero pages', async () => {
  const { service } = setup();
  assert.deepEqual(await service.getAllUsers(), {
    items: [], pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 },
  });
});

test('multiple users sort by email by default', async () => {
  const { service } = setup(all);
  assert.deepEqual(await service.getAllUsers(), {
    items: [second, third, first], pagination: { page: 1, limit: 10, totalItems: 3, totalPages: 1 },
  });
});

test('lookup uses the exact user UUID', async () => {
  const { service } = setup(all);
  assert.deepEqual(await service.getUserById(second.userId), second);
});

test('invalid IDs are rejected before reading', async (t) => {
  const { users, service } = setup();
  const read = t.mock.method(users, '_readRecords');
  await assert.rejects(service.getUserById('1'), invalid);
  await assert.rejects(service.updateUser('1', input), invalid);
  await assert.rejects(service.deleteUser('1'), invalid);
  assert.equal(read.mock.callCount(), 0);
});

test('missing user wins over email conflict and task lookup', async (t) => {
  const { service, tasks } = setup([second]);
  const lookup = t.mock.method(tasks, 'findByField');
  await assert.rejects(service.getUserById(id), missing);
  await assert.rejects(service.updateUser(id, { type: 'user' }), missing);
  await assert.rejects(service.updateUser(id, { email: second.email }), missing);
  await assert.rejects(service.deleteUser(id), missing);
  assert.equal(lookup.mock.callCount(), 0);
});

test('creation delegates UUID generation and saves a normalized email with default type', async (t) => {
  const { users, service } = setup();
  const create = t.mock.method(users, 'create');
  const result = await service.createUser({ email: '  TEST.User@Example.COM ', mobile: ' 9876543210 ' });
  assert.match(result.userId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.deepEqual(create.mock.calls[0].arguments, [{ ...input, type: 'user', isActive: false }]);
  assert.deepEqual(result, { ...input, userId: result.userId, type: 'user', isActive: false });
  assert.deepEqual(await users.getById(result.userId), result);
});

test('explicit admin metadata and repeated mobile numbers are allowed', async () => {
  const { service, users } = setup([first]);
  const result = await service.createUser({ ...input, email: 'admin@example.org', type: 'admin' });
  assert.equal(result.type, 'admin');
  assert.equal(result.mobile, first.mobile);
  assert.equal(await users.count(), 2);
});

test('email accepts 254 normalized characters and rejects 255', async () => {
  const { service } = setup();
  const email = 'a'.repeat(64) + '@' + 'b'.repeat(63) + '.' + 'c'.repeat(63) + '.' + 'd'.repeat(57) + '.com';
  assert.equal(email.length, 254);
  assert.equal((await service.createUser({ ...input, email: ' ' + email + ' ' })).email, email);
  await assert.rejects(service.createUser({ ...input, email: email + 'x' }), invalid);
});

test('invalid emails and empty strings never persist', async () => {
  const { service, users } = setup();
  for (const email of ['', '  ', 'hello', 'a@', 'x@@example.com', 'a b@example.org', null, 123]) {
    await assert.rejects(service.createUser({ ...input, email }), invalid);
  }
  assert.equal(await users.count(), 0);
});

for (const [label, stored] of [
  ['exact', first.email],
  ['mixed case', 'Test.User@EXAMPLE.com'],
  ['surrounding whitespace', '  test.user@example.com\t'],
]) {
  test('duplicate detection handles ' + label + ' in the stored email without rewriting it', async () => {
    const original = { ...first, email: stored };
    const { service, users } = setup([original]);
    await assert.rejects(service.createUser({ ...input, email: ' TEST.USER@example.com ' }), duplicate);
    assert.deepEqual(await users.getAll(), [original]);
  });
}

test('valid Indian mobile numbers stay strings after trimming', async () => {
  const { service } = setup();
  const created = await service.createUser({ ...input, mobile: ' 6789012345 ' });
  assert.equal(created.mobile, '6789012345');
});

test('international strings preserve plus, leading zeros and both length boundaries', async () => {
  const { service } = setup([first]);
  for (const mobile of ['+00123456', '+12025550123', '+001234567890123']) {
    const result = await service.updateUser(id, { mobile: ' ' + mobile + ' ' });
    assert.equal(result.mobile, mobile);
  }
});

test('malformed and numeric mobile inputs are rejected on creation and update', async () => {
  const { service, users } = setup([first]);
  for (const mobile of ['', null, 9876543210, '987654321', '98765432100', '5123456789',
    '9x76543210', '98 76543210', '987-6543210', '+1234567', '+1234567890123456', '++12025550123']) {
    await assert.rejects(service.createUser({ ...input, mobile }), invalid);
    await assert.rejects(service.updateUser(id, { mobile }), invalid);
  }
  assert.deepEqual(await users.getAll(), [first]);
});

test('unsupported type and unknown fields fail on both writes', async () => {
  const { service } = setup([first]);
  for (const field of [{ type: 'Admin' }, { type: null }, { password: 'forbidden' }, { role: 'admin' }]) {
    await assert.rejects(service.createUser({ ...input, ...field }), invalid);
    await assert.rejects(service.updateUser(id, field), invalid);
  }
});

test('caller-supplied IDs are rejected even when equal to the current ID', async () => {
  const { service, users } = setup([first]);
  await assert.rejects(service.createUser(first), invalid);
  await assert.rejects(service.updateUser(id, { userId: id, type: 'user' }), invalid);
  await assert.rejects(service.updateUser(id, { userId: second.userId }), invalid);
  assert.deepEqual(await users.getAll(), [first]);
});

test('partial update forwards only supplied fields and preserves admin type and stored email', async (t) => {
  const original = { ...first, email: ' Test.User@Example.com ' };
  const { service, users } = setup([original]);
  const update = t.mock.method(users, 'update');
  const scan = t.mock.method(users, 'getAll');
  const result = await service.updateUser(id, { mobile: ' 9123456789 ' });
  assert.deepEqual(result, { ...original, mobile: '9123456789' });
  assert.deepEqual(update.mock.calls[0].arguments, [id, { mobile: '9123456789' }]);
  assert.equal(scan.mock.callCount(), 0);
  await assert.rejects(service.updateUser(id, {}), invalid);
});

test('email changes normalize before checking other users and reject a conflict atomically', async () => {
  const { service, users } = setup([first, { ...second, email: '  ALPHA@example.com ' }]);
  await assert.rejects(service.updateUser(id, { email: ' Alpha@Example.Com ', type: 'user' }), duplicate);
  assert.deepEqual(await users.getById(id), first);
  const result = await service.updateUser(id, { email: '  new@EXAMPLE.com ' });
  assert.deepEqual(result, { ...first, email: 'new@example.com' });
});

test('an unchanged normalized email excludes the current UUID', async () => {
  const { service } = setup([{ ...first, email: ' TEST.USER@EXAMPLE.COM ' }, second]);
  assert.deepEqual(await service.updateUser(id, { email: first.email }), first);
});

test('deleting an unassigned user leaves other users and tasks unchanged', async () => {
  const { service, users, tasks } = setup(all, [assigned]);
  const before = await tasks.getAll();
  assert.deepEqual(await service.deleteUser(third.userId), { id: third.userId, deleted: true });
  assert.deepEqual(await users.getAll(), [first, second]);
  assert.deepEqual(await tasks.getAll(), before);
});

test('an assignment anywhere in userIds blocks deletion and preserves task records', async (t) => {
  const { service, users, tasks } = setup(all, [assigned]);
  const lookup = t.mock.method(tasks, 'findByField');
  const remove = t.mock.method(users, 'delete');
  const before = await tasks.getAll();
  await assert.rejects(service.deleteUser(id), { code: 'USER_ASSIGNED_TO_TASKS' });
  assert.deepEqual(lookup.mock.calls[0].arguments, ['userIds', id]);
  assert.equal(remove.mock.callCount(), 0);
  assert.deepEqual(await tasks.getAll(), before);
});

test('a substring of an assigned ID is not an exact array member', async () => {
  const { service } = setup([first], [{ ...assigned, userIds: [id + '-suffix'] }]);
  assert.deepEqual(await service.deleteUser(id), { id, deleted: true });
});

test('a failed task scan prevents deletion', async (t) => {
  const { service, users, tasks } = setup([first]);
  t.mock.method(tasks, 'findByField', async () => { throw new DatabaseError('DATABASE_UNAVAILABLE'); });
  await assert.rejects(service.deleteUser(id), { code: 'DATABASE_UNAVAILABLE' });
  assert.deepEqual(await users.getById(id), first);
});

test('a row disappearing during mutation maps to USER_NOT_FOUND', async (t) => {
  const { service, users } = setup([first]);
  const gone = async () => { throw new DatabaseError('RECORD_NOT_FOUND'); };
  t.mock.method(users, 'update', gone);
  t.mock.method(users, 'delete', gone);
  await assert.rejects(service.updateUser(id, { type: 'user' }), missing);
  await assert.rejects(service.updateUser(id, { email: first.email }), missing);
  await assert.rejects(service.deleteUser(id), missing);
});

test('email search ignores case in both stored records and search terms', async () => {
  const record = { ...second, email: 'ALPHA@example.com' };
  const { service } = setup([first, record]);
  assert.deepEqual((await service.getAllUsers({ search: '  lpHa@Exa  ' })).items, [record]);
});

test('mobile search matches partial numbers and plus prefixes', async () => {
  const { service } = setup(all);
  for (const search of ['5550', '+1202']) {
    assert.deepEqual((await service.getAllUsers({ search })).items, [second]);
  }
});

test('exact type filtering with no matches returns zero pages', async () => {
  const { service } = setup([first, third]);
  assert.deepEqual(await service.getAllUsers({ type: 'user' }), {
    items: [], pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 },
  });
  await assert.rejects(service.getAllUsers({ type: 'Admin' }), invalid);
});

test('sorting supports all fields and breaks descending ties by ascending UUID', async () => {
  const { service } = setup([third, second, first]);
  const desc = (sortBy) => service.getAllUsers({ sortBy, sortOrder: 'desc' });
  assert.deepEqual((await desc('type')).items, [second, first, third]);
  assert.deepEqual((await desc('email')).items, [first, third, second]);
  assert.deepEqual((await desc('mobile')).items, [first, third, second]);
});

test('pagination retains matching totals on partial and past-end pages', async () => {
  const { service } = setup(all);
  for (const page of [2, 3]) {
    assert.deepEqual(await service.getAllUsers({ page, limit: 2 }), {
      items: page === 2 ? [first] : [], pagination: { page, limit: 2, totalItems: 3, totalPages: 2 },
    });
  }
});

test('one scan supplies search, type filtering, sort and totals before paging', async (t) => {
  const { service, users } = setup([...all, { ...first, userId: assigned.taskId, email: 'aa@other.org' }]);
  const scan = t.mock.method(users, '_readRecords');
  assert.deepEqual(await service.getAllUsers({ search: 'EXAMPLE', type: 'admin', page: 2, limit: 1 }), {
    items: [first], pagination: { page: 2, limit: 1, totalItems: 2, totalPages: 2 },
  });
  assert.equal(scan.mock.callCount(), 1);
});

async function oneConflict(operations) {
  const results = await Promise.allSettled(operations);
  const rejected = results.filter((result) => result.status === 'rejected');
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].reason.code, 'DUPLICATE_EMAIL');
}

test('concurrent creates across service instances cannot both pass the email check', async (t) => {
  const stores = memory();
  const service = serviceFor(stores);
  const other = serviceFor(stores);
  const scan = t.mock.method(stores.users, 'getAll');
  const create = stores.users.create.bind(stores.users);
  const gate = Promise.withResolvers();
  t.mock.method(stores.users, 'create', async (data) => {
    await gate.promise;
    return create(data);
  });
  const pending = [
    service.createUser(input),
    other.createUser({ ...input, email: ' TEST.USER@EXAMPLE.COM ' }),
  ];
  // Hold the first write open for a full event-loop turn.
  await setImmediate();
  const scansBeforeRelease = scan.mock.callCount();
  gate.resolve();
  await oneConflict(pending);
  assert.equal(scansBeforeRelease, 1);
  assert.equal(await stores.users.count(), 1);
});

test('concurrent conflicting updates allow a single owner of the normalized address', async () => {
  const { service, users } = setup([first, second]);
  await oneConflict([
    service.updateUser(id, { email: 'same@example.org' }),
    service.updateUser(second.userId, { email: ' SAME@example.org ' }),
  ]);
  assert.equal((await users.findByField('email', 'same@example.org')).length, 1);
});

test('concurrent create and email change share the same queue', async () => {
  const { service, users } = setup([second]);
  await oneConflict([service.createUser(input), service.updateUser(second.userId, { email: input.email })]);
  assert.equal((await users.findByField('email', input.email)).length, 1);
});

test('failure in a queued write releases the next request without replaying the failed write', async (t) => {
  const { service, users } = setup();
  const append = t.mock.method(users, 'create');
  append.mock.mockImplementationOnce(async () => {
    throw new DatabaseError('PERMISSION_DENIED');
  });
  const [failed, next] = await Promise.allSettled([service.createUser(input), service.createUser(input)]);
  assert.equal(failed.reason.code, 'PERMISSION_DENIED');
  assert.equal(next.value.email, input.email);
  assert.equal(append.mock.callCount(), 2);
  assert.equal(await users.count(), 1);
});
