const { z } = require('zod');
const { createUserSchema, normalizeEmail } = require('../validators/userValidator');
const { serializeAccount } = require('./authService');

function bootstrap(users, input) {
  return serializeAccount(async () => {
    const { email, mobile } = createUserSchema.parse({ email: input.email, mobile: input.mobile });
    const all = await users.getAll();
    const matches = all.filter(u => normalizeEmail(u.email) === email);
    if (all.some(u => u.isActive || u.googleSub || u.lastLoginAt) || matches.length > 1) throw new Error('Already configured or ambiguous');
    const target = matches[0];
    if (target) {
      if (!z.uuid().safeParse(input.id).success || target.userId !== input.id || target.mobile !== mobile) throw new Error('Mismatch');
      return users.update(input.id, { type: 'admin', isActive: true });
    }
    if (input.id !== 'NEW') throw new Error('Expected an exact existing user');
    return users.create({ email, mobile, type: 'admin', isActive: true });
  });
}

// Only for an independently verified external Google subject on an inactive account.
function prelink(users, { id, email, subject }) {
  return serializeAccount(async () => {
    z.uuid().parse(id);
    z.string().regex(/^[a-zA-Z0-9_-]{1,255}$/).parse(subject);
    const rows = await users.getAll();
    const targets = rows.filter(u => normalizeEmail(u.email) === normalizeEmail(email));
    const target = targets[0];
    if (targets.length !== 1 || target.userId !== id || target.googleSub || target.isActive ||
        target.lastLoginAt || rows.some(u => u.googleSub === subject)) throw new Error('Unsafe link');
    return users.update(id, { googleSub: subject });
  });
}

module.exports = { bootstrap, prelink };
