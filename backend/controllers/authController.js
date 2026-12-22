const { randomBytes } = require('node:crypto');
const { z } = require('zod');
const AppError = require('../utils/appError');
const { profile } = require('../services/authService');

const sessionCall = (req, method) => new Promise((resolve, reject) =>
  req.session[method](error => error ? reject(error) : resolve()));

function createAuthController({ service, now, versions, cookie, name }) {
  // Consume challenges synchronously, even for concurrent requests with the same cookie.
  const challenges = new Map();
  function challenge(req, res) {
    if (req.session.identity) throw new AppError('FORBIDDEN');
    for (const [id, entry] of challenges) if (entry.until <= now()) challenges.delete(id);
    const nonce = randomBytes(32).toString('base64url');
    const until = now() + 300000;
    challenges.set(req.sessionID, { nonce, until });
    req.session.challenge = true;
    res.json({ success: true, message: 'Login challenge', data: { nonce } });
  }

  async function login(req, res) {
    const parsed = z.strictObject({ credential: z.string().min(1).max(10000) }).safeParse(req.body);
    const entry = challenges.get(req.sessionID);
    challenges.delete(req.sessionID);
    if (!parsed.success || !req.session.challenge || !entry || entry.until <= now()) throw new AppError('IDENTITY_REJECTED');
    const user = await service.login(parsed.data.credential, entry.nonce);
    await sessionCall(req, 'regenerate');
    const { userId, googleSub, type, email } = user;
    req.session.identity = { userId, googleSub, type, email, since: now(), version: versions.get(userId) ?? 0 };
    await sessionCall(req, 'save');
    res.json({ success: true, message: 'Authenticated successfully', data: profile(user) });
  }

  async function logout(req, res) {
    challenges.delete(req.sessionID);
    await sessionCall(req, 'destroy');
    res.clearCookie(name, cookie);
    res.json({ success: true, message: 'Signed out' });
  }

  function me(req, res) {
    res.json({ success: true, message: 'Current account', data: profile(req.user) });
  }
  return { challenge, login, logout, me };
}

module.exports = createAuthController;
