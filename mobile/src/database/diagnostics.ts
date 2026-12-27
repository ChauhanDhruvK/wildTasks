import { loadConfig } from '../config/environment';
import { initialize } from './repositories';
import { type Sql } from './migrations';
import { requireValid, StorageError } from './types';

export function diagnosticsEnabled() {
  return __DEV__ && loadConfig().environment === 'development' && process.env.EXPO_PUBLIC_SQLITE_CHECK === 'enabled';
}

const account = { userId: '11111111-0000-4000-8000-000000000001', type: 'admin' as const };
const id = '11111111-0000-4000-8000-000000000002';
const marker = '11111111-0000-4000-8000-000000000003';
const sample = { projectId: id, projectName: 'Sample', status: 'Hold' as const, startDate: '2026-01-01', endDate: '2026-01-01' };

export async function checkFixture(db: Sql) {
  try {
    requireValid(diagnosticsEnabled());
    const store = await initialize(db, 'synthetic-only', account);
    const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    const tables = await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table'");
    const expected = ['users', 'tasks', 'projects', 'logs', 'sync_queue', 'sync_metadata', 'schema_migrations'];
    requireValid(expected.every(name => tables.some(row => row.name === name)));
    const persisted = Boolean(await store.projects.find(marker));
    await store.projects.upsert(sample);
    requireValid((await store.projects.find(id))?.projectName === 'Sample');
    await store.projects.upsert({ ...sample, projectName: 'Updated' });
    requireValid((await store.projects.find(id))?.projectName === 'Updated');
    await store.projects.evict(id);
    requireValid(await store.projects.find(id) === null);
    await store.projects.upsert({ ...sample, projectId: marker });
    const count = (await store.queue.inspect()).length;
    return `SQLite v${version?.user_version} · 7 tables · CRUD passed · Queue ${count} · Marker ${persisted ? 'found' : 'saved'}`;
  } finally {
    await db.closeAsync();
  }
}

export async function runDiagnostics() {
  requireValid(diagnosticsEnabled());
  try {
    const { openDatabaseAsync } = await import('expo-sqlite');
    return await checkFixture(await openDatabaseAsync('synthetic-check.db', { useNewConnection: true }));
  } catch {
    throw new StorageError();
  }
}
