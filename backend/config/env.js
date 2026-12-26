const path = require('node:path');
const dotenv = require('dotenv');
const { z } = require('zod');

const backendDir = path.join(__dirname, '..');
const validAuth = require('./authSettings');
if (!process.env.NODE_ENV || process.env.NODE_ENV === 'development') {
  dotenv.config({ path: path.join(backendDir, '.env'), quiet: true });
}

const schema = z.object({
  HOST: z.enum(['localhost', '127.0.0.1', '::1']).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  GOOGLE_CLIENT_ID: z.string().default(''),
  SESSION_SECRET: z.string().default(''),
  SESSION_IDLE_TIMEOUT_MINUTES: z.string().default('30'),
  SESSION_ABSOLUTE_TIMEOUT_HOURS: z.string().default('8'),
  FRONTEND_URL: z.url().default('http://localhost:5173'),
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  // Keep database settings optional until the first connectivity check.
  GOOGLE_SHEETS_ACCESS_MODE: z.enum(['readonly', 'readwrite']).default('readonly'),
  SPREADSHEET_ID: z.string().trim().default(''),
  GOOGLE_APPLICATION_CREDENTIALS: z.string().trim().default('')
    .transform((file) => file ? path.resolve(backendDir, file) : ''),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  throw new Error('Invalid settings for ' + parsed.error.issues.map(issue => issue.path.join('.')).join(', '));
}
const env = parsed.data;
const origin = new URL(env.FRONTEND_URL);
if (origin.origin !== env.FRONTEND_URL || !['https:', 'http:'].includes(origin.protocol) ||
    (origin.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname))) {
  throw new Error('FRONTEND_URL must be one exact HTTPS origin or local loopback origin.');
}
if (env.NODE_ENV === 'test') {
  env.SPREADSHEET_ID = '';
  env.GOOGLE_APPLICATION_CREDENTIALS = '';
}
if (['staging', 'production'].includes(env.NODE_ENV)) {
  if (origin.protocol !== 'https:') throw new Error('FRONTEND_URL requires HTTPS.');
  if (!validAuth(env)) throw new Error('Check GOOGLE_CLIENT_ID, SESSION_SECRET and session timeouts.');
  if (env.NODE_ENV === 'production') throw new Error('Production blocked pending shared session and revocation support.');
  const id = process.env.STAGING_SPREADSHEET_ID?.trim();
  const file = process.env.STAGING_GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (env.GOOGLE_SHEETS_ACCESS_MODE !== 'readonly' || env.SPREADSHEET_ID || env.GOOGLE_APPLICATION_CREDENTIALS ||
      !id || !/^[\w-]{11,}$/.test(id) || id === 'your_spreadsheet_id_here' || !file || !path.isAbsolute(file)) {
    throw new Error('Use readonly with only STAGING_SPREADSHEET_ID and absolute STAGING_GOOGLE_APPLICATION_CREDENTIALS.');
  }
  env.SPREADSHEET_ID = id;
  env.GOOGLE_APPLICATION_CREDENTIALS = file;
}
module.exports = env;
