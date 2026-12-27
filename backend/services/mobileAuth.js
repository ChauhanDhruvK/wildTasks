const { randomBytes, createHash } = require('node:crypto');
const { hash, verify, Algorithm } = require('@node-rs/argon2');
const { z } = require('zod');
const { profile } = require('./authService');
const { normalizeEmail } = require('../validators/userValidator');
const AppError = require('../utils/appError');

const token = () => randomBytes(32).toString('base64url');
const digest = value => createHash('sha256').update(value).digest('hex');
const minute = 60000;
const accessLifetime = 10 * minute;
const passwordHash = value => hash(value, { algorithm: Algorithm.Argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 });
const denied = () => { throw new AppError('IDENTITY_REJECTED'); };
const expired = () => { throw new AppError('AUTH_REQUIRED'); };
const unavailable = () => { throw new AppError('AUTH_UNAVAILABLE'); };

// The injected transaction must serialize competing reads and writes, roll back
// exceptions, and return no value for an expired key. No default memory store.
function createMobileService({ store, users, now = Date.now, deliver, google, revokeWeb }) {
  let dummy;
  const epoch = async (tx, id) => (await tx.get('epoch:' + id)) ?? 0;
  async function revoke(id) {
    await store.transaction(async tx => tx.put('epoch:' + id, (await epoch(tx, id)) + 1));
  }
  async function lookup(email) {
    const matches = (await users().getAll()).filter(u => normalizeEmail(u.email) === email);
    const user = matches[0];
    return matches.length === 1 && user.isActive === true && z.uuid().safeParse(user.userId).success &&
      ['admin', 'user'].includes(user.type) ? user : null;
  }
  const eligible = user => user?.type === 'user' && !user.googleSub;
  async function requestCode(email, purpose) {
    if (!deliver) unavailable();
    const user = await lookup(email);
    const code = token();
    const send = await store.transaction(async tx => {
      const credential = await tx.get('password:' + (user?.userId ?? digest(email)));
      if (!eligible(user) || (purpose === 'register' ? !!credential : credential?.email !== email)) return false;
      const version = await epoch(tx, user.userId);
      const key = 'code:' + purpose + ':' + user.userId;
      await tx.put(key, { email, digest: digest(code), version }, now() + 15 * minute);
      return true;
    }, { forceWrite: true }); // Same Sheets round trips even for ineligible addresses.
    // Do not expose delivery outcomes or wait for SMTP only for existing accounts.
    if (send) void Promise.resolve().then(() => deliver({ email, purpose, code })).catch(() => console.error('Authentication email delivery failed.'));
  }

  async function setPassword({ email, code, password, name }, purpose) {
    const user = await lookup(email);
    if (!eligible(user)) denied();
    const id = user.userId;
    const key = 'code:' + purpose + ':' + id;
    const valid = async tx => {
      const entry = await tx.get(key);
      if (!entry || entry.email !== email || entry.digest !== digest(code) || entry.version !== await epoch(tx, id)) denied();
    };
    await store.transaction(valid);
    const encoded = await passwordHash(password);
    await store.transaction(async tx => {
      await valid(tx);
      const previous = await tx.get('password:' + id);
      if (purpose === 'register' ? !!previous : previous?.email !== email) denied();
      await tx.remove(key);
      await tx.put('password:' + id, { email, encoded, name: previous?.name ?? name,
        acceptedAt: previous?.acceptedAt ?? now() });
      await tx.put('epoch:' + id, (await epoch(tx, id)) + 1);
    });
    revokeWeb(id);
  }

  async function publicProfile(tx, user) {
    const result = profile(user);
    if (eligible(user)) {
      const credential = await tx.get('password:' + user.userId);
      if (credential?.email === normalizeEmail(user.email)) result.name = credential.name;
    }
    return result;
  }
  async function issue(tx, identity, user) {
    const accessToken = token();
    const refreshToken = token();
    const expiresAt = Math.min(now() + accessLifetime, identity.until);
    const current = digest(refreshToken);
    await tx.put('family:' + identity.family, { ...identity, current }, identity.until);
    await tx.put('access:' + digest(accessToken), { family: identity.family, current }, expiresAt);
    await tx.put('refresh:' + current, { family: identity.family }, identity.until);
    return { accessToken, refreshToken, expiresIn: Math.floor((expiresAt - now()) / 1000), user: await publicProfile(tx, user) };
  }
  async function start(tx, user, remember) {
    return issue(tx, { family: token(), id: user.userId, email: user.email, type: user.type,
      subject: user.googleSub ?? null, version: await epoch(tx, user.userId),
      until: now() + (remember ? 30 * 24 : 8) * 60 * minute }, user);
  }
  async function login({ email, password, remember }) {
    const user = await lookup(email);
    const key = 'password:' + (user?.userId ?? digest(email));
    const saved = await store.transaction(tx => tx.get(key));
    dummy ??= passwordHash(token());
    const fallback = await dummy;
    const matches = await verify(saved?.encoded ?? fallback, password);
    if (!matches || !eligible(user) || saved?.email !== email) denied();
    return store.transaction(async tx => {
      if ((await tx.get(key))?.encoded !== saved.encoded) denied();
      return start(tx, user, remember);
    });
  }

  // Never hold a storage transaction open across a Sheets request.
  async function check(value, rotate) {
    const hashKey = digest(value);
    const key = (rotate ? 'refresh:' : 'access:') + hashKey;
    const snapshot = await store.transaction(async tx => {
      const entry = await tx.get(key);
      return entry && tx.get('family:' + entry.family);
    });
    if (!snapshot) expired();
    const user = await users().getById(snapshot.id);
    const result = await store.transaction(async tx => {
      const entry = await tx.get(key);
      const familyKey = 'family:' + snapshot.family;
      const session = await tx.get(familyKey);
      if (!entry || !session) return null;
      if (user?.isActive !== true || user.email !== session.email || user.type !== session.type ||
          (user.googleSub ?? null) !== session.subject || session.version !== await epoch(tx, session.id) ||
          session.until <= now() + (rotate ? 20000 : 0) || (rotate && session.current !== hashKey)) {
        // Commit invalidation even on refresh replay. Throw only after commit.
        await tx.remove(familyKey);
        return null;
      }
      if (!rotate) return entry.current === session.current ? user : null;
      return issue(tx, session, user);
    });
    return result ?? expired();
  }
  async function logout(refreshToken) {
    await store.transaction(async tx => {
      const entry = await tx.get('refresh:' + digest(refreshToken));
      if (entry) await tx.remove('family:' + entry.family);
    });
  }

  async function begin({ platform, proof }) {
    const provider = google?.[platform];
    if (!provider) unavailable();
    const state = token();
    const nonce = token();
    const { url, verifier } = await provider.begin(state, nonce);
    await store.transaction(tx => tx.put('state:' + digest(state), { platform, nonce, proof, verifier }, now() + 5 * minute));
    return { url, state };
  }
  async function callback(state, code) {
    const key = 'state:' + digest(state);
    const pending = await store.transaction(async tx => {
      const entry = await tx.get(key);
      await tx.remove(key);
      return entry;
    });
    if (!pending) denied();
    const provider = google[pending.platform];
    const claims = await provider.verify(code, pending.verifier).catch(() => null);
    if (!claims || claims.aud !== provider.audience || (claims.azp && claims.azp !== provider.audience) ||
        claims.nonce !== pending.nonce || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) ||
        !Number.isFinite(claims.exp) || claims.exp * 1000 <= now() || claims.email_verified !== true ||
        !z.email().safeParse(claims.email).success || !claims.sub || typeof claims.sub !== 'string') denied();
    const email = normalizeEmail(claims.email);
    const user = await lookup(email);
    if (user?.googleSub !== claims.sub ||
        (await users().getAll()).filter(row => row.googleSub === claims.sub).length !== 1) denied();
    const ticket = token();
    await store.transaction(tx => tx.put('ticket:' + digest(ticket), {
      id: user.userId, email, subject: claims.sub, proof: pending.proof,
    }, now() + minute));
    return ticket;
  }
  async function exchange({ ticket, secret, remember }) {
    const key = 'ticket:' + digest(ticket);
    const entry = await store.transaction(async tx => {
      const value = await tx.get(key);
      if (value?.proof !== digest(secret)) denied();
      await tx.remove(key);
      return value;
    });
    const user = await lookup(entry.email);
    if (user?.userId !== entry.id || user.googleSub !== entry.subject) denied();
    return store.transaction(tx => start(tx, user, remember));
  }
  return { login, requestCode, setPassword, revoke, logout, begin, callback, exchange,
    profile: user => store.transaction(tx => publicProfile(tx, user)),
    authenticate: value => check(value, false), refresh: value => check(value, true) };
}
module.exports = createMobileService;
