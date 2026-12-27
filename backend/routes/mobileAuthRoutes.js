const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const AppError = require('../utils/appError');
const parse = require('../validators/parseInput');

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const token = z.string().regex(/^[\w-]{43}$/);
const remember = z.boolean().default(false);
const password = z.string().max(128).refine(v => [...v].length >= 15 && new Set(v).size >= 6,
  'Use at least 15 characters with varied content.');
const reset = { email, code: token, password, confirm: z.string() };
const confirmed = fields => z.strictObject(fields).refine(v => v.password === v.confirm,
  { message: 'Passwords must match.', path: ['confirm'] });
const refresh = z.strictObject({ refreshToken: token });
const unavailable = () => { throw new AppError('AUTH_UNAVAILABLE'); };

module.exports = function mobileRoutes(service, limit = 15, consume) {
  const router = Router();
  const limiter = () => rateLimit({ windowMs: 60000, limit, standardHeaders: true, legacyHeaders: false,
    message: { success: false, code: 'LOGIN_LIMIT', message: 'Try again later.' } });
  async function checkLimit(key, max = limit) {
    if (consume && !await consume(key, max)) throw new AppError('LOGIN_LIMIT');
  }
  const send = (res, data) => res.json({ success: true, message: 'Request processed', data });
  function secure(req) {
    if (!req.secure || !service) unavailable();
    if (req.headers.cookie || req.headers.origin) throw new AppError('FORBIDDEN');
  }
  async function bearer(req, res, next) {
    secure(req);
    const value = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization ?? '')?.[1];
    if (!value) throw new AppError('AUTH_REQUIRED');
    req.recheck = () => service.authenticate(value);
    req.user = await req.recheck();
    next();
  }
  router.get('/callback', limiter(), async (req, res) => {
    if (!req.secure || !service) unavailable();
    await checkLimit('callback:' + req.ip);
    res.set('Referrer-Policy', 'no-referrer');
    const state = parse(token, req.query.state);
    let result;
    try {
      const code = parse(z.string().min(1).max(4096), req.query.code);
      result = 'ticket=' + await service.callback(state, code);
    } catch {
      result = 'error=denied';
    }
    res.redirect(303, 'wildtasks://google-return?state=' + state + '&' + result);
  });
  router.get('/me', bearer, async (req, res) => send(res, await service.profile(req.user)));
  function post(path, schema, run) {
    router.post('/' + path, limiter(), async (req, res) => {
      secure(req);
      if (req.headers.authorization || Object.keys(req.query).length) throw new AppError('FORBIDDEN');
      await checkLimit(path + ':' + req.ip);
      const body = parse(schema, req.body);
      if (body.email) await checkLimit(path + ':address:' + body.email, ['forgot', 'invitation'].includes(path) ? 3 : limit);
      send(res, await run(body));
    });
  }
  post('login', z.strictObject({ email, password: z.string().min(1).max(128), remember }), b => service.login(b));
  post('invitation', z.strictObject({ email }), b => service.requestCode(b.email, 'register'));
  post('register', confirmed({ ...reset, name: z.string().trim().min(1).max(150), terms: z.literal(true) }),
    b => service.setPassword(b, 'register'));
  post('forgot', z.strictObject({ email }), b => service.requestCode(b.email, 'reset'));
  post('reset', confirmed(reset), b => service.setPassword(b, 'reset'));
  post('refresh', refresh, b => service.refresh(b.refreshToken));
  post('logout', refresh, b => service.logout(b.refreshToken));
  post('challenge', z.strictObject({ platform: z.enum(['ios', 'android']), proof: z.string().regex(/^[a-f0-9]{64}$/) }),
    b => service.begin(b));
  post('exchange', z.strictObject({ ticket: token, secret: z.string().regex(/^[a-f0-9]{64}$/), remember }),
    b => service.exchange(b));
  return { router, bearer };
};
