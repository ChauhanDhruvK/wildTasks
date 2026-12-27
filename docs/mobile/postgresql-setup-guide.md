# PostgreSQL setup retired

The current backend uses [encrypted test Sheets storage](auth-sheets-setup.md). Earlier instructions apply only to historical revisions. Do not run legacy migrations. Retain old databases securely until the owner approves a separate retention or deletion plan.

<details>
<summary>Historical reference through commit 4640bc5 only. Do not run on current main.</summary>

# Authentication PostgreSQL setup

The application keeps all directory, role, project, task and observation data in Sheets. PostgreSQL stores only authentication records. Use PostgreSQL 17 or another supported release. Keep this database private. Never reuse web production data or point integration tests at staging.

## Windows local server

1. Download the Windows installer from [PostgreSQL](https://www.postgresql.org/download/windows/). Install Server and Command Line Tools, record the port (normally 5432) and choose a unique password for the local postgres operator. Restrict listening addresses to loopback and use SCRAM password authentication. Do not open the port in Windows Firewall.
2. Open PowerShell. Adjust the version folder if necessary. Create an owner for the isolated development database. Use a different password from the postgres operator. Enter passwords only at prompts.

```powershell
$env:Path = "C:\Program Files\PostgreSQL\17\bin;$env:Path"
createuser -h 127.0.0.1 -U postgres -P wildtasks_owner
createdb -h 127.0.0.1 -U postgres -O wildtasks_owner wildtasks_auth_dev
createdb -h 127.0.0.1 -U postgres -O wildtasks_owner wildtasks_auth_test
Set-Location C:\Users\admin\wildTasks\backend
npm ci --include=dev
```

3. Create a **new** ignored backend/.env.auth using the [staging settings](mobile-authentication-testing.md). Do not copy the active .env or paste credentials into chat. Use the owner password encoded for the URL userinfo component. For example, a password containing @ uses %40. The following lines show placeholders.

```dotenv
DATABASE_URL=postgresql://wildtasks_owner:ENCODED_PASSWORD@127.0.0.1:5432/wildtasks_auth_dev
AUTH_DB_LOCAL_PLAIN=true
AUTH_DB_CA_FILE=
```

Only explicit localhost or 127.0.0.1 in a nonproduction environment supports the local plaintext exception. Prefer TLS where available. Keep AUTH_DB_LOCAL_PLAIN=false for remote hosts. TLS uses verified certificates and TLS 1.2 or newer. AUTH_DB_CA_FILE is optional for a custom trusted PEM CA. Do not add query parameters to the URL.

4. Once the staging settings are complete, run these commands from backend. The migration is explicit, checksum-checked and transactional. Back up existing authentication databases before migrations. Startup never creates tables.

```powershell
node --env-file=.env.auth scripts/authInfrastructure.js check
node --env-file=.env.auth scripts/authInfrastructure.js migrate
```

With settings already supplied to the process, the corresponding commands are `npm run auth:check` and `npm run auth:migrate`. A check runs SELECT 1. The migration creates wt_auth and checks its ledger. A failed check calls for reviewing the database name, service, port, password encoding and trust chain. Never change an applied migration. Add the next numbered SQL file and register it in postgres.js.

## Real database tests

Use a new PowerShell window. The test runner accepts only 127.0.0.1 and database wildtasks_auth_test. It migrates and writes fictional data, so dedicate the whole database to tests. It uses no real mailbox or Sheet. Supply the test owner password at the secure prompt.

```powershell
Set-Location C:\Users\admin\wildTasks\backend
$login = Get-Credential -UserName wildtasks_owner -Message 'Local PostgreSQL test role'
$encoded = [uri]::EscapeDataString($login.GetNetworkCredential().Password)
$env:AUTH_TEST_DATABASE_URL = "postgresql://wildtasks_owner:$encoded@127.0.0.1:5432/wildtasks_auth_test"
try { npm run auth:integration } finally {
  Remove-Item Env:AUTH_TEST_DATABASE_URL
  Remove-Variable encoded,login
}
```

## Optional hosted database

After separate owner approval, use a dedicated isolated Neon or Supabase project. From its Connect dialog obtain the direct PostgreSQL host, port, database, role and password. Use the direct endpoint for migrations. Use the direct or session endpoint for this pool. Build the URL from those values without provider query options. The adapter enforces TLS internally. Use the official provider CA file when necessary. Do not disable verification. Limit ingress to the backend, encrypt backups, test recovery and keep credentials in the server secret manager.

Use an owner role only for migrations. For a separate restricted runtime role created by the operator, grant CONNECT on the chosen database, USAGE on wt_auth, SELECT on wt_auth.migrations and SELECT, INSERT, UPDATE, DELETE on the eight application tables. Grant no schema creation, service administration or migration writes. Replace DATABASE_URL with the runtime role before serving. The pool uses up to eight connections per process. Budget connections across instances. Production startup is still blocked.

</details>
