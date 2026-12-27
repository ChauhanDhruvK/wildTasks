import { atomic, migrate, type Sql } from './migrations';
import { requireValid, StorageError, uuid, type Account, type Draft, type DraftState,
  type Query, type Records, type Snapshot } from './types';

// The first column is the immutable server ID. These lists also bound every SQL identifier.
const columns = {
  projects: ['projectId', 'projectName', 'status', 'startDate', 'endDate'],
  users: ['userId', 'type'],
  tasks: ['taskId', 'taskName', 'desc', 'taskType', 'startDate', 'endDate', 'taskFreq',
    'taskStatus', 'projectId', 'userIds', 'taskCompletedPercentage'],
  logs: ['id', 'div', 'range', 'round', 'beat', 'village', 'surveyno', 'logType',
    'logSubType', 'desc', 'lat', 'long', 'createdBy', 'createdAt', 'updatedAt'],
} as const;
type Table = keyof Records;
type Value = string | number | null;
type Row = Record<string, Value>;
function decode<K extends Table>(table: K, row: Row) {
  if (table === 'tasks') return { ...row, userIds: JSON.parse(String(row.userIds)) } as Records[K];
  if (table === 'logs') {
    row.lat ??= '';
    row.long ??= '';
    for (const key of ['createdBy', 'createdAt', 'updatedAt']) if (row[key] === null) delete row[key];
  }
  return row as unknown as Records[K];
}

export async function initialize(db: Sql, scope: string, account: Account) {
  const { userId, type } = account;
  uuid(userId);
  requireValid(scope && (type === 'admin' || type === 'user'));
  await migrate(db);
  await atomic(db, async () => {
    await db.runAsync('INSERT OR IGNORE INTO sync_metadata(singleton,scope,userId,role) VALUES(1,?,?,?)', scope, userId, type);
    requireValid(await db.getFirstAsync('SELECT 1 FROM sync_metadata WHERE scope=? AND userId=? AND role=?', scope, userId, type));
  });

  // One private handle. No other request can join an active Expo transaction.
  let active = true;
  let tail = Promise.resolve();
  function run<T>(work: () => Promise<T>): Promise<T> {
    const next = tail.then(async () => {
      requireValid(active);
      const value = await work();
      requireValid(active);
      return value;
    }).catch(() => { throw new StorageError(); });
    tail = next.then(() => {}, () => {});
    return next;
  }
  function write<T>(work: () => Promise<T>) {
    return run(() => atomic(db, async () => {
      const value = await work();
      requireValid(active);
      return value;
    }));
  }

  function repository<K extends Table>(table: K) {
    const fields: readonly string[] = columns[table];
    const id = fields[0]!;
    const field = (key: unknown) => {
      requireValid(typeof key === 'string' && fields.includes(key));
      return '"' + key + '"';
    };
    async function put(record: Records[K]) {
      const row = record as unknown as Record<string, unknown>;
      uuid(row[id]);
      if (table === 'users') requireValid(type === 'admin' || row.userId === userId);
      if (table === 'logs') {
        if (row.createdBy !== undefined) uuid(row.createdBy);
        requireValid(type === 'admin' || row.createdBy === userId);
      }
      if (table === 'tasks') {
        uuid(row.projectId);
        const ids = row.userIds;
        requireValid(Array.isArray(ids) && ids.length <= 100 && new Set(ids).size === ids.length);
        ids.forEach(uuid);
        requireValid(type === 'admin' || (ids.length === 1 && ids[0] === userId));
      }
      const values = fields.map(key => {
        const value = row[key];
        if (key === 'userIds') return JSON.stringify(value);
        if ((key === 'lat' || key === 'long') && value === '') return null;
        if (value === undefined && ['createdBy', 'createdAt', 'updatedAt'].includes(key)) return null;
        requireValid(typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value)));
        return value;
      });
      const updates = fields.slice(1).map(k => field(k) + '=excluded.' + field(k));
      await db.runAsync(`INSERT INTO ${table}(${fields.map(field)}) VALUES(${fields.map(() => '?')})
        ON CONFLICT(${id}) DO UPDATE SET ${updates}`, values);
    }
    return {
      // Only feed decoded, server-authorized snapshots. No local role or business edits.
      upsert: (record: Records[K]) => write(async () => {
        requireValid(table !== 'projects' || type === 'admin' ||
          await db.getFirstAsync('SELECT 1 FROM tasks WHERE projectId=?', (record as Records['projects']).projectId));
        await put(record);
        await checkScope();
      }),
      find: (key: string) => run(async () => {
        uuid(key);
        const row = await db.getFirstAsync<Row>(`SELECT * FROM ${table} WHERE ${id}=?`, key);
        return row ? decode(table, row) : null;
      }),
      list: (options: Query<Records[K]> = {}) => run(async () => {
        const { page = 1, limit = 25, search, filter, sort } = options;
        requireValid(Number.isSafeInteger(page) && page > 0 && Number.isInteger(limit) && limit > 0 && limit <= 100);
        const params: Value[] = [];
        const where = ['1'];
        if (filter) {
          where.push(field(filter.field) + '=?');
          params.push(filter.value);
        }
        if (search) {
          where.push('(' + fields.map(key => 'instr(lower(' + field(key) + '),lower(?))>0').join(' OR ') + ')');
          params.push(...fields.map(() => search));
        }
        const order = field(sort ?? id) + (options.descending ? ' DESC' : ' ASC');
        const rows = await db.getAllAsync<Row>(`SELECT * FROM ${table} WHERE ${where.join(' AND ')}
          ORDER BY ${order},${id} LIMIT ? OFFSET ?`, [...params, limit, (page - 1) * limit]);
        return rows.map(row => decode(table, row));
      }),
      evict: (key: string) => write(async () => {
        uuid(key);
        await db.runAsync(`DELETE FROM ${table} WHERE ${id}=?`, key);
        await checkScope();
      }),
      put,
    };
  }
  async function checkScope() {
    if (type === 'user') {
      await db.execAsync('DELETE FROM projects WHERE NOT EXISTS (SELECT 1 FROM tasks WHERE tasks.projectId=projects.projectId)');
    }
    await db.runAsync(`UPDATE sync_queue SET status='review',lastError='review_required'
      WHERE NOT EXISTS (SELECT 1 FROM tasks,json_each(tasks.userIds) a WHERE taskId=entityId AND a.value=?)`, userId);
  }
  const { put: project, ...projects } = repository('projects');
  const { put: task, ...tasks } = repository('tasks');
  const { put: user, ...users } = repository('users');
  const { put: log, ...logs } = repository('logs');
  const assigned = async (id: string) => requireValid(await db.getFirstAsync(
    'SELECT 1 FROM tasks,json_each(tasks.userIds) a WHERE taskId=? AND a.value=?', id, userId));
  return {
    projects, tasks, users, logs,
    // Paged reads are partial. Never replace task/log snapshots or touch drafts here.
    cacheDirectory: (owner: string, rows: (Records['projects'] | Account)[]) => write(async () => {
      requireValid(type === 'admin' && owner === userId);
      for (const row of rows) {
        if ('projectId' in row) await project(row);
        else await user({ userId: row.userId, type: row.type });
      }
    }),
    replaceSnapshot: (snapshot: Snapshot) => write(async () => {
      await db.execAsync('DELETE FROM tasks; DELETE FROM projects; DELETE FROM users; DELETE FROM logs');
      for (const item of snapshot.users) await user(item);
      for (const item of snapshot.projects) await project(item);
      for (const item of snapshot.tasks) await task(item);
      for (const item of snapshot.logs) await log(item);
      await checkScope();
      await db.runAsync('UPDATE sync_metadata SET cachedAt=?', Date.now());
    }),
    queue: {
      draftProgress: (operationId: string, taskId: string, percentage: number) => write(async () => {
        uuid(operationId);
        uuid(taskId);
        requireValid(Number.isInteger(percentage));
        await assigned(taskId);
        await db.runAsync('INSERT INTO sync_queue(operationId,entityId,userId,percentage,createdAt) VALUES(?,?,?,?,?)',
          operationId, taskId, userId, percentage, Date.now());
      }),
      inspect: () => run(() => db.getAllAsync<Draft>('SELECT * FROM sync_queue WHERE userId=? ORDER BY createdAt,operationId', userId)),
      transition: (id: string, next: DraftState) => write(async () => {
        uuid(id);
        requireValid(next === 'pending' || next === 'review');
        const draft = await db.getFirstAsync<Draft>('SELECT * FROM sync_queue WHERE operationId=? AND userId=?', id, userId);
        requireValid(draft && draft.status !== next);
        if (next === 'pending') await assigned(draft.entityId);
        await db.runAsync('UPDATE sync_queue SET status=?,lastError=? WHERE operationId=?',
          next, next === 'review' ? 'review_required' : null, id);
      }),
    },
    close() {
      if (active) {
        active = false;
        tail = tail.then(() => db.closeAsync()).catch(() => { throw new StorageError(); });
      }
      return tail;
    },
  };
}
export type LocalStore = Awaited<ReturnType<typeof initialize>>;
