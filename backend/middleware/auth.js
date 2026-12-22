const session = require('express-session');
const MemoryStore = require('memorystore')(session);
const { rateLimit } = require('express-rate-limit');
const { Router } = require('express');
const env = require('../config/env');
const AppError = require('../utils/appError');
const { createAuthService } = require('../services/authService');
const createController = require('../controllers/authController');

function createAuth({ repositories, config = env, verify, now = Date.now, limit = 15 }) {
  const router = Router();
  const versions = new Map();
  const revoke = id => versions.set(id, (versions.get(id) ?? 0) + 1);
  const idle = Number(config.SESSION_IDLE_TIMEOUT_MINUTES);
  const absolute = Number(config.SESSION_ABSOLUTE_TIMEOUT_HOURS);
  const audience = config.GOOGLE_CLIENT_ID;
  const secret = config.SESSION_SECRET;
  const unavailable = () => { throw new AppError('AUTH_UNAVAILABLE'); };
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(audience) ||
      !secret || secret.length < 32 || new Set(secret).size < 12 ||
      !Number.isInteger(idle) || idle < 1 || idle > 1440 ||
      !Number.isInteger(absolute) || absolute < 1 || absolute > 168 ||
      config.NODE_ENV === 'production') {
    return { middleware: unavailable, router, requireAuth: unavailable, revoke };
  }

  const name = 'wildtasks.sid';
  const cookie = { httpOnly: true, sameSite: 'strict', secure: config.FRONTEND_URL.startsWith('https:'), path: '/api' };
  const sessions = session({
    name, secret, resave: false, saveUninitialized: false, rolling: true,
    cookie: { ...cookie, maxAge: idle * 60000 },
    store: new MemoryStore({ checkPeriod: 60000, max: 5000 }),
  });
  function middleware(req, res, next) {
    // Require both a trusted origin and a non-simple, preflighted header for every write.
    if (req.get('Origin') && req.get('Origin') !== config.FRONTEND_URL) throw new AppError('FORBIDDEN');
    if (!['GET', 'HEAD'].includes(req.method) &&
        (req.get('Origin') !== config.FRONTEND_URL || req.get('X-WildTasks') !== '1')) {
      throw new AppError('FORBIDDEN');
    }
    sessions(req, res, next);
  }

  async function requireAuth(req, res, next) {
    const identity = req.session?.identity;
    if (!identity) throw new AppError('AUTH_REQUIRED');
    const { userId, googleSub, email, since, type, version } = identity;
    const user = now() - since < absolute * 3600000 && await repositories().users.getById(userId);
    if (!user || user.isActive !== true || !googleSub || user.googleSub !== googleSub ||
        user.type !== type || user.email !== email || version !== (versions.get(userId) ?? 0)) {
      return req.session.destroy(() => {
        res.clearCookie(name, cookie);
        next(new AppError('AUTH_REQUIRED'));
      });
    }
    req.recheck = async () => {
      const current = await repositories().users.getById(userId);
      if (!current?.isActive || current.googleSub !== googleSub || current.type !== type ||
          version !== (versions.get(userId) ?? 0)) throw new AppError('AUTH_REQUIRED');
    };
    res.set('X-Session-Remaining', String(Math.min(idle * 60000, since + absolute * 3600000 - now())));
    req.user = user;
    next();
  }

  const service = createAuthService({ repositories, audience, verify, now });
  const controller = createController({ service, now, versions, cookie, name });
  const limiter = () => rateLimit({
    windowMs: 60000, limit, standardHeaders: true, legacyHeaders: false,
    message: { success: false, code: 'LOGIN_LIMIT', message: 'Try again later.' },
  });
  router.post('/challenge', limiter(), controller.challenge);
  router.post('/google', limiter(), controller.login);
  router.get('/me', requireAuth, controller.me);
  router.post('/logout', controller.logout);
  return { middleware, router, requireAuth, revoke };
}

module.exports = createAuth;
