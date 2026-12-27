const { Pool } = require('pg');
const { readFileSync } = require('node:fs');
const records = require('./records');
const { join } = require('node:path');
const { createHash } = require('node:crypto');
const AppError = require('../../utils/appError');

function databaseOptions(env) {
  try {
    const url = new URL(env.DATABASE_URL);
    const host = url.hostname;
    const local = ['localhost', '127.0.0.1'].includes(host);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.username || !url.password ||
      !/^[a-zA-Z0-9.-]+$/.test(host) || !/^\/[\w-]+$/.test(url.pathname) ||
      url.search || url.hash || url.port === '0') throw new Error();
    if (env.AUTH_DB_LOCAL_PLAIN && !['true', 'false'].includes(env.AUTH_DB_LOCAL_PLAIN)) throw new Error();
    const plain = env.AUTH_DB_LOCAL_PLAIN === 'true';
    if (plain && (!local || env.NODE_ENV === 'production')) throw new Error();
    const ssl = plain ? false : { rejectUnauthorized: true, minVersion: 'TLSv1.2' };
    if (ssl && env.AUTH_DB_CA_FILE) ssl.ca = readFileSync(env.AUTH_DB_CA_FILE);
    return { host, port: Number(url.port || 5432), database: url.pathname.slice(1),
      user: decodeURIComponent(url.username), password: decodeURIComponent(url.password), ssl,
      max: 8, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000,
      statement_timeout: 5000, idle_in_transaction_session_timeout: 10000 };
  } catch { throw new Error('Check DATABASE_URL, AUTH_DB_CA_FILE and AUTH_DB_LOCAL_PLAIN.'); }
}

const migrations = ['001_auth.sql'];
function migration(file) {
  const sql = readFileSync(join(__dirname, 'migrations', file), 'utf8').replaceAll('\r\n', '\n');
  return { sql, checksum: createHash('sha256').update(sql).digest('hex') };
}

function postgres(env) {
  const pool = new Pool(databaseOptions(env));
  pool.on('error', () => console.error('Authentication database connection lost.'));
  async function transaction(fn, migrate = false) {
    for (let n = 0; ; n++) {
      let client;
      try {
        client = await pool.connect();
        await client.query(migrate ? 'BEGIN' : 'BEGIN ISOLATION LEVEL SERIALIZABLE');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        if (client) {
          try { await client.query('ROLLBACK'); }
          catch { client.release(true); client = undefined; }
        }
        // Only retry transactions PostgreSQL explicitly aborted. Callbacks are DB-only.
        if (n < 4 && ['40001','40P01'].includes(error.code)) continue;
        if (error instanceof AppError) throw error;
        if (error.code === '23505') throw new AppError('IDENTITY_REJECTED');
        throw new AppError('AUTH_UNAVAILABLE');
      } finally { client?.release(); }
    }
  }

  async function migrate() {
    await transaction(async client => {
      await client.query('SELECT pg_advisory_xact_lock(72410341)');
      await client.query('CREATE SCHEMA IF NOT EXISTS wt_auth');
      await client.query('CREATE TABLE IF NOT EXISTS wt_auth.migrations (file text PRIMARY KEY, checksum text NOT NULL)');
      for (const file of migrations) {
        const { sql, checksum } = migration(file);
        const { rows } = await client.query('SELECT checksum FROM wt_auth.migrations WHERE file=$1', [file]);
        if (rows.length) {
          if (checksum !== rows[0].checksum) throw new Error('Migration mismatch');
          continue;
        }
        await client.query(sql);
        await client.query('INSERT INTO wt_auth.migrations VALUES ($1,$2)', [file, checksum]);
      }
    }, true);
  }
  async function ready() {
    await transaction(async client => {
      const { rows } = await client.query('SELECT file, checksum FROM wt_auth.migrations ORDER BY file');
      if (rows.length !== migrations.length || migrations.some((file,i) =>
        rows[i].file !== file || rows[i].checksum !== migration(file).checksum)) throw new Error('Migration required');
    });
  }
  async function limit(bucket, max) {
    const { rows } = await pool.query(`INSERT INTO wt_auth.limits AS l VALUES ($1,1,now()+interval '60 seconds')
      ON CONFLICT(bucket) DO UPDATE SET
      hits=CASE WHEN l.expires_at <= now() THEN 1 ELSE l.hits+1 END,
      expires_at=CASE WHEN l.expires_at <= now() THEN now()+interval '60 seconds' ELSE l.expires_at END
      RETURNING hits`, [bucket]).catch(() => { throw new AppError('AUTH_UNAVAILABLE'); });
    return rows[0].hits <= max;
  }
  async function cleanup() {
    await transaction(async client => {
      // Refresh history expires with the family, including already rotated credentials.
      for (const table of ['sessions', 'access_tokens', 'challenges', 'oauth', 'limits']) {
        await client.query('DELETE FROM wt_auth.' + table + ' WHERE expires_at <= now()');
      }
    });
  }
  return { transaction: fn => transaction(client => fn(records(client))),
    migrate, ready, limit, cleanup, ping: () => pool.query('SELECT 1'), close: () => pool.end() };
}
module.exports = { postgres, databaseOptions };
