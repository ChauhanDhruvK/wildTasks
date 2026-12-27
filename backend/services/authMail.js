const { readFileSync } = require('node:fs');
const { z } = require('zod');
const nodemailer = require('nodemailer');

function mailSettings(env) {
  const schema = z.object({
    SMTP_HOST: z.string().regex(/^[a-zA-Z0-9.-]+$/),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535),
    SMTP_SECURE: z.enum(['true', 'false']),
    SMTP_USER: z.string().trim().min(1),
    SMTP_PASSWORD: z.string().min(1),
    SMTP_FROM: z.email(),
    SMTP_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(10000),
  });
  const result = schema.safeParse(env);
  if (!result.success) throw new Error('Check authenticated SMTP settings.');
  const v = result.data;
  const secure = v.SMTP_SECURE === 'true';
  const tls = { minVersion: 'TLSv1.2', rejectUnauthorized: true };
  if (env.SMTP_CA_FILE) tls.ca = readFileSync(env.SMTP_CA_FILE);
  const timeout = v.SMTP_TIMEOUT_MS;
  return { from: v.SMTP_FROM, timeout, transport: {
    host: v.SMTP_HOST, port: v.SMTP_PORT, secure, requireTLS: !secure, tls,
    forceAuth: true, auth: { user: v.SMTP_USER, pass: v.SMTP_PASSWORD },
    logger: false, debug: false, disableFileAccess: true, disableUrlAccess: true,
    connectionTimeout: timeout, greetingTimeout: timeout, socketTimeout: timeout, dnsTimeout: timeout,
  } };
}

function mailAdapter({ transport, from, timeout }, create = nodemailer.createTransport) {
  async function run(action) {
    let timer, client;
    const controller = new AbortController();
    try {
      client = create(transport);
      return await Promise.race([action(client, controller.signal), new Promise((_, reject) => {
        timer = setTimeout(() => { controller.abort(); reject(); }, timeout);
      })]);
    } catch { throw new Error('Authentication email unavailable.'); }
    finally { clearTimeout(timer); client?.close(); }
  }
  return {
    verify: () => run(client => client.verify()),
    deliver: ({ email, purpose, code }) => run(async (client, signal) => {
      if (!z.email().safeParse(email).success || !['register','reset'].includes(purpose) ||
          !/^[\w-]{43}$/.test(code)) throw new Error();
      const action = purpose === 'register' ? 'verify your invitation' : 'reset your password';
      const result = await client.sendMail({
        signal, from, to: email, subject: 'wildTasks — ' + action,
        text: 'Use this code in wildTasks to ' + action + ':\n\n' + code +
          '\n\nIt expires in 15 minutes. Never share it. If you did not request it, ignore this message.',
      });
      if (result.accepted?.length !== 1) throw new Error();
    }),
  };
}
module.exports = { mailSettings, mailAdapter };
