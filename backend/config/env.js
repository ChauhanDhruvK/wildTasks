const path = require('node:path');
const dotenv = require('dotenv');
const { z } = require('zod');

const backendDir = path.join(__dirname, '..');
dotenv.config({ path: path.join(backendDir, '.env'), quiet: true });

module.exports = z.object({
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  FRONTEND_URL: z.url().default('http://localhost:5173'),
  NODE_ENV: z.string().default('development'),
  // Keep database settings optional until the first connectivity check.
  GOOGLE_SHEETS_ACCESS_MODE: z.enum(['readonly', 'readwrite']).default('readonly'),
  SPREADSHEET_ID: z.string().trim().default(''),
  GOOGLE_APPLICATION_CREDENTIALS: z.string().trim().default('')
    .transform((file) => file ? path.resolve(backendDir, file) : ''),
}).parse(process.env);
