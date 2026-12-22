const { createInterface } = require('node:readline/promises');
const { SPREADSHEET_ID, GOOGLE_SHEETS_ACCESS_MODE } = require('../config/env');
const { verifyTarget, migrate } = require('../database/authMigration');
const { getClient, getReadOnlyClient } = require('../database/config/googleSheets');
const { createRepositories } = require('../database/repositories');
const { bootstrap, prelink } = require('../services/bootstrap');

async function run() {
  const mode = process.argv[2] ?? 'inspect';
  if (!process.stdin.isTTY || !['inspect', 'migrate', 'bootstrap', 'prelink'].includes(mode)) throw new Error();
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const confirmedId = (await rl.question('Paste the ID from the wildTasks_TEST browser URL: ')).trim();
    const spreadsheetId = SPREADSHEET_ID;
    const write = mode !== 'inspect';
    if (write && GOOGLE_SHEETS_ACCESS_MODE !== 'readwrite') throw new Error();
    const client = await (write ? getClient() : getReadOnlyClient());
    const { connection } = await verifyTarget(client, spreadsheetId, confirmedId);
    if (write && await rl.question('Confirm exclusive access and verified backup. Type BACKED UP wildTasks_TEST: ') !== 'BACKED UP wildTasks_TEST') throw new Error();
    if (mode === 'bootstrap' || mode === 'prelink') {
      if (!(await connection.validateAllSchemas()).every(r => r.schemaValid)) throw new Error();
      if (mode === 'prelink') {
        const email = await rl.question('Independently verified registered email: ');
        const id = await rl.question('Inactive account UUID: ');
        const subject = await rl.question('Independently verified Google subject (never a token): ');
        if (await rl.question('Type VERIFIED SUBJECT to confirm: ') !== 'VERIFIED SUBJECT') throw new Error();
        await prelink(createRepositories().users, { id, email, subject });
        console.log('Subject linked. The account remains inactive.');
        return;
      }
      const email = await rl.question('Verified administrator email: ');
      const mobile = await rl.question('Administrator mobile: ');
      const id = await rl.question('Exact reviewed user UUID or NEW: ');
      if (await rl.question('Type ACTIVATE ADMIN to confirm this account: ') !== 'ACTIVATE ADMIN') throw new Error();
      await bootstrap(createRepositories().users, { id, email, mobile });
      console.log('First administrator activated.');
    } else {
      const count = await migrate({ client, spreadsheetId, confirmedId, apply: write, backup: write });
      console.log(write ? 'Headers appended. Run db:check.' : count ? 'Dry run: ready to append users E:G and log N:P.' : 'Headers already current.');
    }
  } finally { rl.close(); }
}

run().catch(() => {
  console.error('Setup stopped. Check target, backup confirmation, headers and accounts. Verify any uncertain writes before retrying.');
  process.exitCode = 1;
});
