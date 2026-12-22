const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { createApp } = require('../app');
const tasks = require('./taskFixture');
const logs = require('./logFixture');
const env = require('../config/env');

function config() {
  return { ...env, NODE_ENV: 'test', GOOGLE_CLIENT_ID: 'isolated.apps.googleusercontent.com',
    SESSION_SECRET: randomBytes(48).toString('base64url'), SESSION_IDLE_TIMEOUT_MINUTES: '30',
    SESSION_ABSOLUTE_TIMEOUT_HOURS: '8', FRONTEND_URL: 'http://localhost:5173' };
}

async function seed() {
  const repos = tasks.memory(tasks.all);
  repos.logs = logs.memory([logs.first, { ...logs.second, createdBy: tasks.member.userId }]).logs;
  for (const actor of [tasks.admin, tasks.member]) await repos.users.update(actor.userId, { isActive: true });
  return repos;
}

function claims(actor, nonce, now = Date.now()) {
  return { aud: config().GOOGLE_CLIENT_ID, iss: 'https://accounts.google.com', exp: Math.floor(now / 1000) + 3600,
    email_verified: true, hd: 'example.com', sub: 'subject-' + actor.userId, email: actor.email, nonce };
}

async function setup(t, options = {}) {
  const repositories = await seed();
  const identities = new Map();
  let time = Date.now();
  const authOptions = { config: config(), now: () => time, verify: async key => identities.get(key), ...options };
  const server = createApp({ repositories, authOptions }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  function browser() {
    let cookie = '';
    async function request(path, method = 'GET', body, headers) {
      const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
        method, headers: { Cookie: cookie, Origin: 'http://localhost:5173', 'X-WildTasks': '1',
          'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      return { status: res.status, body: await res.json(), headers: res.headers, cookie };
    }
    async function login(actor = tasks.member, changes = {}) {
      const challenge = await request('auth/challenge', 'POST', {});
      const nonce = challenge.body.data?.nonce;
      if (!nonce) return challenge;
      identities.set(nonce, { ...claims(actor, nonce, time), ...changes });
      return request('auth/google', 'POST', { credential: nonce });
    }
    return { request, login };
  }
  return { ...browser(), browser, repositories, identities, advance: ms => { time += ms; } };
}
module.exports = { seed, config, claims, setup };
