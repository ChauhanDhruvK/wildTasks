// Map the existing service's logical keys to fixed relations. SQL values are bound separately.
module.exports = function records(client) {
  const query = (sql, ...params) => client.query(sql, params);
  const one = async (...args) => (await query(...args)).rows[0];
  const identity = id => query('INSERT INTO wt_auth.identities(user_id) VALUES ($1) ON CONFLICT DO NOTHING', id);

  async function get(key) {
    const [kind, id, user] = key.split(':');
    switch (kind) {
      case 'epoch':
        return (await one('SELECT generation::float8 FROM wt_auth.identities WHERE user_id=$1', id))?.generation;
      case 'password':
        // Unknown accounts use a dummy digest to run the same lookup and password verification.
        return one(`SELECT email,encoded,display_name AS name,accepted_at::float8 AS "acceptedAt"
          FROM wt_auth.credentials WHERE user_id=$1`, id.length === 64 ? null : id);
      case 'family':
        return (await one('SELECT payload FROM wt_auth.sessions WHERE family=$1 AND expires_at>clock_timestamp()', id))?.payload;
      case 'refresh':
        return one('SELECT family FROM wt_auth.refresh_tokens WHERE digest=$1 AND expires_at>clock_timestamp()', id);
      case 'access':
        return one('SELECT family,current_digest AS current FROM wt_auth.access_tokens WHERE digest=$1 AND expires_at>clock_timestamp()', id);
      case 'code':
        return one(`SELECT email,digest,generation::float8 AS version FROM wt_auth.challenges
          WHERE user_id=$1 AND purpose=$2 AND expires_at>clock_timestamp()`, user, id);
      case 'ticket':
      case 'state':
        return (await one(`SELECT payload FROM wt_auth.oauth WHERE kind=$1 AND digest=$2
          AND expires_at>clock_timestamp()`, kind, id))?.payload;
      default: throw new Error('Unknown authentication record');
    }
  }

  async function put(key, value, until) {
    const [kind, id, user] = key.split(':');
    const expires = until == null ? null : new Date(until);
    switch (kind) {
      case 'epoch':
        return query(`INSERT INTO wt_auth.identities VALUES ($1,$2)
          ON CONFLICT(user_id) DO UPDATE SET generation=EXCLUDED.generation`, id, value);
      case 'password':
        await identity(id);
        return query(`INSERT INTO wt_auth.credentials VALUES ($1,$2,$3,$4,$5)
          ON CONFLICT(user_id) DO UPDATE SET encoded=EXCLUDED.encoded`,
        id, value.email, value.encoded, value.name, value.acceptedAt);
      case 'family':
        await identity(value.id);
        return query(`INSERT INTO wt_auth.sessions VALUES ($1,$2,$3,$4)
          ON CONFLICT(family) DO UPDATE SET payload=EXCLUDED.payload`, id, value.id, value, expires);
      case 'refresh':
        return query('INSERT INTO wt_auth.refresh_tokens VALUES ($1,$2,$3)', id, value.family, expires);
      case 'access':
        return query('INSERT INTO wt_auth.access_tokens VALUES ($1,$2,$3,$4)', id, value.family, value.current, expires);
      case 'code':
        await identity(user);
        return query(`INSERT INTO wt_auth.challenges VALUES ($1,$2,$3,$4,$5,$6)
          ON CONFLICT(user_id,purpose) DO UPDATE SET email=EXCLUDED.email,digest=EXCLUDED.digest,
          generation=EXCLUDED.generation,expires_at=EXCLUDED.expires_at`, user, id, value.email, value.digest, value.version, expires);
      case 'state':
      case 'ticket':
        return query('INSERT INTO wt_auth.oauth VALUES ($1,$2,$3,$4)', kind, id, value, expires);
      default: throw new Error('Unknown authentication record');
    }
  }

  async function remove(key) {
    const [kind, id, user] = key.split(':');
    switch (kind) {
      case 'family': return query('DELETE FROM wt_auth.sessions WHERE family=$1', id);
      case 'code': return query('DELETE FROM wt_auth.challenges WHERE user_id=$1 AND purpose=$2', user, id);
      case 'ticket':
      case 'state': return query('DELETE FROM wt_auth.oauth WHERE kind=$1 AND digest=$2', kind, id);
      default: throw new Error('Invalid removal');
    }
  }
  return { get, put, remove };
};
