import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrate, migrations, type Sql } from '../src/database/migrations';
import { initialize, type LocalStore } from '../src/database/repositories';
import { type Snapshot, StorageError } from '../src/database/types';
import { checkFixture, diagnosticsEnabled } from '../src/database/diagnostics';
import { unlock } from '../src/database/connection';

// Run the production SQL on real temporary files. Only the asynchronous Expo bridge is adapted.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
function connect(path: string): Sql {
  const db = new DatabaseSync(path);
  return {
    execAsync: async (sql: string) => db.exec(sql),
    runAsync: async (sql: string, ...args: string[]) => db.prepare(sql).run(...args.flat()),
    getFirstAsync: async (sql: string, ...args: string[]) => db.prepare(sql).get(...args.flat()) ?? null,
    getAllAsync: async (sql: string, ...args: string[]) => db.prepare(sql).all(...args.flat()),
    closeAsync: async () => db.close(),
  } as unknown as Sql;
}
const id = (n: number) => 'aba10000-0000-4000-8000-' + String(n).padStart(12, '0');
const me = { userId: id(1), type: 'user' as const };
const admin = { userId: id(2), type: 'admin' as const };
const dates = { startDate: '2026-01-01', endDate: '2026-01-02' };
const project = { projectId: id(3), projectName: 'Pine', status: 'Hold' as const, ...dates };
const task = { ...dates, taskId: id(4), taskName: 'Count', taskType: 'Sample', desc: '',
  taskFreq: 'Daily' as const, projectId: id(3), userIds: [id(1)], taskStatus: 'Completed' as const, taskCompletedPercentage: 100 };
const log = { id: id(5), div: 'D', range: 'R', round: 'A', beat: 'B', village: '', surveyno: '003',
  logType: 'Sample', logSubType: '', desc: 'Synthetic', lat: 0, long: 0, createdBy: id(1) };
const sample: Snapshot = { users: [me], projects: [project], tasks: [task], logs: [log] };
let dir: string;
let file: string;
let store: LocalStore;
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'wildtasks-'));
  file = join(dir, 'test.db');
  store = await initialize(connect(file), 'a', me);
});
afterEach(async () => {
  delete process.env.EXPO_PUBLIC_SQLITE_CHECK;
  await store.close();
  rmSync(dir, { recursive: true, force: true });
});

it('creates, upgrades and reopens without running a migration twice', async () => {
  const db = connect(join(dir, 'old.db'));
  await migrate(db, migrations.slice(0, 1));
  await db.runAsync('INSERT INTO users VALUES(?,?)', me.userId, me.type);
  await migrate(db);
  await migrate(db);
  expect(await db.getAllAsync('SELECT * FROM users')).toEqual([me]);
  expect(await db.getAllAsync('SELECT version FROM schema_migrations')).toEqual([{ version: 1 }, { version: 2 }]);
  await db.closeAsync();
});
it('rolls back a failed upgrade and rejects future schemas', async () => {
  const db = connect(file);
  await expect(migrate(db, [...migrations, 'CREATE TABLE stray(id TEXT); INVALID'])).rejects.toThrow(StorageError);
  expect(await db.getFirstAsync("SELECT name FROM sqlite_master WHERE name='stray'")).toBeNull();
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 2 });
  await expect(migrate(db, migrations.slice(0, 1))).rejects.toThrow(StorageError);
  await db.closeAsync();
});
it('rejects a plaintext SQLite engine for account storage', async () => {
  const db = connect(':memory:');
  await expect(unlock(db, '0'.repeat(64))).rejects.toThrow(StorageError);
  await expect(unlock(db, 'invalid')).rejects.toThrow(StorageError);
  await db.closeAsync();
});
it('round trips all authorized projections, omitting excess fields', async () => {
  const account = { ...me, email: 'sample@example.org', refreshToken: 'discard' };
  await store.replaceSnapshot({ ...sample, users: [account] });
  expect(await store.users.find(id(1))).toEqual(me);
  expect(await store.projects.find(id(3))).toEqual(project);
  expect(await store.tasks.find(id(4))).toEqual(task);
  expect(await store.logs.find(id(5))).toEqual(log);
  await store.logs.upsert({ ...log, lat: '', long: '', desc: 'Changed' });
  expect(await store.logs.list()).toEqual([{ ...log, lat: '', long: '', desc: 'Changed' }]);
  await store.logs.evict(id(5));
  expect(await store.logs.find(id(5))).toBeNull();
});
it('upserts duplicate IDs and binds literal search, filter and pagination values', async () => {
  const text = "O'Brien % _";
  await store.replaceSnapshot(sample);
  await Promise.all([store.projects.upsert(project), store.projects.upsert({ ...project, projectName: text })]);
  expect(await store.projects.list({ search: text })).toHaveLength(1);
  expect(await store.projects.list({ search: "' OR 1=1 --" })).toHaveLength(0);
  await expect(store.projects.list({ sort: 'unknown' as 'status' })).rejects.toThrow(StorageError);
  await store.logs.upsert({ ...log, id: id(6), div: 'E' });
  expect(await store.logs.list({ filter: { field: 'beat', value: 'B' }, sort: 'div', descending: true, page: 2, limit: 1 })).toEqual([log]);
});
it('enforces foreign keys and restores the previous snapshot on failure', async () => {
  await store.replaceSnapshot(sample);
  await expect(store.projects.evict(id(3))).rejects.toThrow(StorageError);
  await expect(store.replaceSnapshot({ ...sample, projects: [] })).rejects.toThrow(StorageError);
  expect(await store.tasks.find(id(4))).toEqual(task);
  await expect(store.tasks.upsert({ ...task, taskCompletedPercentage: 10 })).rejects.toThrow(StorageError);
  await store.tasks.evict(id(4));
  expect(await store.projects.list()).toEqual([]);
});
it('refuses unauthorized users, assignments, projects and logs', async () => {
  await expect(store.users.upsert(admin)).rejects.toThrow(StorageError);
  await expect(store.projects.upsert(project)).rejects.toThrow(StorageError);
  await expect(store.logs.upsert({ ...log, createdBy: id(2) })).rejects.toThrow(StorageError);
  await expect(store.replaceSnapshot({ ...sample, tasks: [{ ...task, userIds: [id(2)] }] })).rejects.toThrow(StorageError);
  await store.replaceSnapshot({ ...sample, tasks: [] });
  expect(await store.projects.list()).toEqual([]);
});
it('locks old handles on logout and rejects a different account, origin or role', async () => {
  await store.replaceSnapshot(sample);
  await store.close();
  await expect(store.tasks.list()).rejects.toThrow(StorageError);
  for (const account of [admin, { ...me, type: 'admin' as const }, me]) {
    const db = connect(file);
    await expect(initialize(db, account === me ? 'b' : 'a', account)).rejects.toThrow(StorageError);
    await db.closeAsync();
  }
  store = await initialize(connect(join(dir, 'other.db')), 'a', admin);
  expect(await store.tasks.list()).toEqual([]);
  await store.users.upsert(me);
  await store.users.evict(me.userId);
  expect(await store.users.list()).toEqual([]);
});
it('preserves drafts across reopen, rejects duplicates and blocks unassigned transitions', async () => {
  await store.replaceSnapshot(sample);
  const draft = () => store.queue.draftProgress(id(6), id(4), 75);
  await draft();
  await expect(draft()).rejects.toThrow(StorageError);
  await store.close();
  store = await initialize(connect(file), 'a', me);
  expect(await store.queue.inspect()).toMatchObject([{ percentage: 75, status: 'pending', userId: me.userId }]);
  await store.queue.transition(id(6), 'review');
  await expect(store.queue.transition(id(6), 'review')).rejects.toThrow(StorageError);
  await store.queue.transition(id(6), 'pending');
  await store.tasks.evict(id(4));
  expect(await store.queue.inspect()).toMatchObject([{ status: 'review' }]);
  await expect(store.queue.transition(id(6), 'pending')).rejects.toThrow(StorageError);
});
it('requires opt-in and development for synthetic diagnostics and persists a marker', async () => {
  expect(diagnosticsEnabled()).toBe(false);
  process.env.EXPO_PUBLIC_SQLITE_CHECK = 'enabled';
  const path = join(dir, 'fixture.db');
  expect(await checkFixture(connect(path))).toMatch(/CRUD passed.*saved/);
  expect(await checkFixture(connect(path))).toMatch(/found/);
  process.env.EXPO_PUBLIC_APP_ENV = 'production';
  try { await expect(checkFixture(connect(path))).rejects.toThrow(StorageError); }
  finally { process.env.EXPO_PUBLIC_APP_ENV = 'development'; }
});

it('keeps a pending draft when a complete snapshot is replaced and redacts database failures', async () => {
  await store.replaceSnapshot(sample);
  await store.queue.draftProgress(id(8), task.taskId, 80);
  await store.replaceSnapshot(sample);
  expect(await store.queue.inspect()).toMatchObject([{ status: 'pending' }]);
  await store.replaceSnapshot({ projects: [], tasks: [], logs: [], users: [] });
  expect(await store.queue.inspect()).toMatchObject([{ status: 'review', percentage: 80 }]);
  const db = connect(':memory:');
  const local = await initialize(db, 'temporary', admin);
  db.runAsync = async () => { throw new Error('disk full, private row details'); };
  await expect(local.logs.upsert(log)).rejects.toEqual(new StorageError());
  await local.close();
});

it('restricts partial directory caching to the matching admin and preserves pending drafts on eviction', async () => {
  await expect(store.cacheDirectory(me.userId, [project])).rejects.toThrow(StorageError);
  await store.close();
  store = await initialize(connect(join(dir, 'admin.db')), 'a', admin);
  await expect(store.cacheDirectory(me.userId, [project])).rejects.toThrow(StorageError);
  await store.replaceSnapshot({ ...sample, tasks: [{ ...task, userIds: [admin.userId] }] });
  await store.queue.draftProgress(id(8), task.taskId, 50);
  const contact = { ...me, mobile: '+10000000000', email: 'test@example.org' };
  await store.cacheDirectory(admin.userId, [contact, { ...project, projectName: 'Confirmed' }]);
  expect(await store.users.find(me.userId)).toEqual(me);
  expect((await store.projects.find(project.projectId))?.projectName).toBe('Confirmed');
  await store.users.evict(me.userId);
  expect(await store.users.list()).toEqual([]);
  expect(await store.queue.inspect()).toMatchObject([{ percentage: 50, status: 'pending' }]);
});
