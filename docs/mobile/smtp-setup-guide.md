# Authenticated email setup

## Isolated Mailpit on Windows

Download the Windows executable from [Mailpit](https://mailpit.axllent.org/docs/install/). Run only on loopback with no forwarding or relay. Use a local testing certificate with IP subject alternative name 127.0.0.1. The following example assumes mkcert from its official release is available on PATH. Keep the keys outside the repository. The Node adapter can trust this specific test CA without installing it system-wide.

```powershell
$folder = Join-Path $env:LOCALAPPDATA 'wildTasks-mail'
New-Item -ItemType Directory -Force $folder | Out-Null
Set-Location $folder
mkcert -cert-file smtp.pem -key-file smtp-key.pem 127.0.0.1 localhost
mkcert -CAROOT
notepad .\mail-users.txt
```

Save one line in Mailpit's [password format](https://mailpit.axllent.org/docs/configuration/passwords/) with username sandbox, a colon and a new sandbox-only password. Restrict the file to your Windows account. Keep the CA private key secret. Use only the public rootCA.pem from the printed folder for SMTP_CA_FILE.

```powershell
mailpit --listen 127.0.0.1:8025 --smtp 127.0.0.1:1025 --smtp-auth-file .\mail-users.txt --smtp-tls-cert .\smtp.pem --smtp-tls-key .\smtp-key.pem --smtp-require-starttls
```

In the separate backend/.env.auth supply the matching values. Replace the password and CA path locally.

```dotenv
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_USER=sandbox
SMTP_PASSWORD='REPLACE_WITH_SANDBOX_PASSWORD'
SMTP_FROM=auth@example.invalid
SMTP_TIMEOUT_MS=10000
SMTP_CA_FILE=C:/REPLACE_WITH_MKCERT_CAROOT/rootCA.pem
```

False selects mandatory STARTTLS. True selects implicit TLS. Both force authentication and certificate verification. Timeout range is 1000–60000 ms. Open a separate PowerShell window once all staging settings exist.

```powershell
Set-Location C:\Users\admin\wildTasks\backend
node --env-file=.env.auth scripts/authInfrastructure.js smtp
Start-Process http://127.0.0.1:8025
```

With settings supplied in the process, use `npm run auth:smtp`. Verification authenticates without sending mail. Request an invitation or reset for an approved isolated account and inspect the captured message in the local inbox. Never share inbox screenshots or codes. Clear sandbox messages when finished. Enrollment and reset use separate single-use codes valid for 15 minutes. Requesting another replaces the prior code for that purpose. Failure messages to callers stay generic. A request acknowledgement does not prove delivery.

## Future external SMTP

Use the provider's SMTP settings page to obtain its hostname, port and restricted SMTP username and password. Verify the sending domain and sender, configure SPF, DKIM and DMARC, separate sandbox from production and use a secret manager. Normally use port 465 with SMTP_SECURE=true or 587 with SMTP_SECURE=false. Leave SMTP_CA_FILE blank for public roots. Verify TLS, sender restrictions, bounces, rate limits and real receipt with explicit approval. No hosted provider or real delivery was tested. Background delivery is best effort without a durable queue or automatic replay.
