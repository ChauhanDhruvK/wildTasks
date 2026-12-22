// Existing business contract tests inject an authenticated administrator.
// Authentication integration tests use createApp with real session middleware.
const { createApp } = require('../app');
const actor = { userId: '90000000-0000-4000-8000-000000000001', type: 'admin' };
const instant = '2028-01-01T00:00:00.000Z';
function authenticate() {
  const pass = (req, res, next) => next();
  return {
    middleware: pass, router: pass, revoke() {},
    requireAuth(req, res, next) { req.user = actor; next(); },
  };
}
module.exports = {
  actor, instant,
  createApp: options => createApp({ clock: () => new Date(instant), ...options, authenticate }),
};
