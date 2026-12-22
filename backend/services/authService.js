const { OAuth2Client } = require('google-auth-library');
const { z } = require('zod');
const AppError = require('../utils/appError');
const { normalizeEmail } = require('../validators/userValidator');
const serializeAccount = require('../utils/createMutationQueue')();

const google = new OAuth2Client();
async function verifyGoogle(idToken, audience) {
  const ticket = await google.verifyIdToken({ idToken, audience });
  return ticket.getPayload();
}

function profile({ userId, email, mobile, type }) {
  return { userId, email, mobile, type };
}

function eligible(user) {
  return user?.isActive === true && z.uuid().safeParse(user.userId).success
    && ['admin', 'user'].includes(user.type);
}

function createAuthService({ repositories, audience, verify = verifyGoogle, now = Date.now }) {
  async function login(token, nonce) {
    let claims;
    try {
      claims = await verify(token, audience);
    } catch {
      throw new AppError('IDENTITY_REJECTED');
    }
    if (!claims || claims.aud !== audience || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)
        || !Number.isFinite(claims.exp) || claims.exp * 1000 <= now()
        || !nonce || claims.nonce !== nonce || claims.email_verified !== true
        || !z.email().safeParse(claims.email).success || typeof claims.sub !== 'string'
        || !/^[\x21-\x7e]{1,255}$/.test(claims.sub)) throw new AppError('IDENTITY_REJECTED');

    const email = normalizeEmail(claims.email);
    return serializeAccount(async () => {
      const { users } = repositories();
      const records = await users.getAll();
      const matches = records.filter(u => normalizeEmail(u.email) === email);
      const linked = records.filter(u => u.googleSub === claims.sub);
      const user = linked[0] ?? matches[0];
      if (!eligible(user) || matches.length !== 1 || matches[0] !== user || linked.length > 1
          || (user.googleSub && user.googleSub !== claims.sub)) throw new AppError('ACCOUNT_DENIED');
      // Third-party mailboxes need an independently verified subject pre-bound by the operator.
      if (!user.googleSub && !email.endsWith('@gmail.com') &&
          !(typeof claims.hd === 'string' && claims.hd.trim())) throw new AppError('ACCOUNT_DENIED');
      return users.update(user.userId, { googleSub: claims.sub, lastLoginAt: new Date(now()).toISOString() });
    });
  }
  return { login };
}

module.exports = { createAuthService, serializeAccount, profile };
