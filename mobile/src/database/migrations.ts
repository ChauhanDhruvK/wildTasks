import type { SQLiteDatabase } from 'expo-sqlite';
import { requireValid, StorageError } from './types';

export type Sql = Pick<SQLiteDatabase, 'execAsync' | 'getFirstAsync' | 'getAllAsync' | 'runAsync' | 'closeAsync'>;
const statuses = "('Yet to start','Hold','In progress','Completed')";
export const migrations = [
  `CREATE TABLE schema_migrations(version INTEGER PRIMARY KEY, appliedAt INTEGER NOT NULL);
   CREATE TABLE sync_metadata(
     singleton INTEGER PRIMARY KEY CHECK(singleton=1), scope TEXT NOT NULL,
     userId TEXT NOT NULL UNIQUE, role TEXT NOT NULL CHECK(role IN ('admin','user')), cachedAt INTEGER
   );
   CREATE TABLE projects(
     projectId TEXT PRIMARY KEY NOT NULL, projectName TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ${statuses}),
     startDate TEXT NOT NULL, endDate TEXT NOT NULL CHECK(endDate>=startDate)
   );
   CREATE TABLE users(userId TEXT PRIMARY KEY NOT NULL, type TEXT NOT NULL CHECK(type IN ('user','admin')));
   CREATE TABLE tasks(
     taskId TEXT PRIMARY KEY NOT NULL, taskName TEXT NOT NULL, "desc" TEXT NOT NULL, taskType TEXT NOT NULL,
     startDate TEXT NOT NULL, endDate TEXT NOT NULL CHECK(endDate>=startDate),
     taskFreq TEXT NOT NULL CHECK(taskFreq IN ('Daily','Weekly','Monthly','Yearly')),
     taskStatus TEXT NOT NULL CHECK(taskStatus IN ${statuses}),
     projectId TEXT NOT NULL REFERENCES projects(projectId),
     userIds TEXT NOT NULL CHECK(json_valid(userIds) AND json_type(userIds)='array'),
     taskCompletedPercentage INTEGER NOT NULL CHECK(typeof(taskCompletedPercentage)='integer' AND
       ((taskStatus='Completed' AND taskCompletedPercentage=100) OR
        (taskStatus='Yet to start' AND taskCompletedPercentage=0) OR
        (taskStatus IN ('Hold','In progress') AND taskCompletedPercentage BETWEEN 0 AND 99)))
   );
   CREATE TABLE logs(
     id TEXT PRIMARY KEY NOT NULL, div TEXT NOT NULL, range TEXT NOT NULL, round TEXT NOT NULL,
     beat TEXT NOT NULL, village TEXT NOT NULL, surveyno TEXT NOT NULL, logType TEXT NOT NULL,
     logSubType TEXT NOT NULL, "desc" TEXT NOT NULL, lat REAL, long REAL,
     createdBy TEXT, createdAt TEXT, updatedAt TEXT,
     CHECK((lat IS NULL AND long IS NULL) OR
       (lat IS NOT NULL AND long IS NOT NULL AND lat BETWEEN -90 AND 90 AND long BETWEEN -180 AND 180))
   );
   CREATE INDEX tasks_project ON tasks(projectId, taskStatus);
   CREATE INDEX projects_status ON projects(status, projectName);
   CREATE INDEX logs_owner ON logs(createdBy,logType);`,
  `CREATE TABLE sync_queue(
     operationId TEXT PRIMARY KEY NOT NULL, entity TEXT NOT NULL DEFAULT 'task' CHECK(entity='task'),
     entityId TEXT NOT NULL, operation TEXT NOT NULL DEFAULT 'progress' CHECK(operation='progress'),
     userId TEXT NOT NULL REFERENCES sync_metadata(userId),
     percentage INTEGER NOT NULL CHECK(typeof(percentage)='integer' AND percentage BETWEEN 0 AND 100),
     createdAt INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','review')),
     retryCount INTEGER NOT NULL DEFAULT 0 CHECK(retryCount>=0),
     lastError TEXT CHECK(lastError='review_required')
   );
   CREATE INDEX queue_owner ON sync_queue(userId,status,createdAt);`,
];

export async function atomic<T>(db: Sql, work: () => Promise<T>) {
  await db.execAsync('BEGIN IMMEDIATE');
  try {
    const result = await work();
    await db.execAsync('COMMIT');
    return result;
  } catch {
    await db.execAsync('ROLLBACK');
    throw new StorageError();
  }
}

export async function migrate(db: Sql, steps = migrations) {
  await db.execAsync('PRAGMA foreign_keys=ON; PRAGMA temp_store=MEMORY; PRAGMA secure_delete=ON');
  requireValid((await db.getFirstAsync<{ foreign_keys: number }>('PRAGMA foreign_keys'))?.foreign_keys === 1);
  await atomic(db, async () => {
    const current = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    requireValid(current && current.user_version >= 0 && current.user_version <= steps.length);
    if (current.user_version) {
      const history = await db.getAllAsync<{ version: number }>('SELECT version FROM schema_migrations ORDER BY version');
      requireValid(history.length === current.user_version && history.every((r, i) => r.version === i + 1));
    }
    for (const [index, sql] of steps.entries()) {
      if (index < current.user_version) continue;
      await db.execAsync(sql);
      await db.runAsync('INSERT INTO schema_migrations VALUES(?,?)', index + 1, Date.now());
      await db.execAsync('PRAGMA user_version=' + (index + 1));
    }
  });
}
