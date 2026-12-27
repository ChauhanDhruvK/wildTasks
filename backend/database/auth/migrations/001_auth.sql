-- The user UUID is a reference to the Sheets directory, never an access grant.
CREATE TABLE wt_auth.identities (
  user_id uuid PRIMARY KEY,
  generation bigint NOT NULL DEFAULT 0 CHECK (generation >= 0)
);
CREATE TABLE wt_auth.credentials (
  user_id uuid PRIMARY KEY REFERENCES wt_auth.identities,
  email text NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
  encoded text NOT NULL CHECK (encoded LIKE '$argon2id$%'),
  display_name text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 150),
  accepted_at bigint NOT NULL
);
CREATE DOMAIN wt_auth.digest AS text CHECK (VALUE ~ '^[0-9a-f]{64}$');
CREATE TABLE wt_auth.sessions (
  family text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES wt_auth.identities,
  payload jsonb NOT NULL CHECK (payload ?& ARRAY['id','family','version','current','until']
    AND payload->>'family' = family AND (payload->>'id')::uuid = user_id),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_identity ON wt_auth.sessions(user_id);
CREATE INDEX sessions_expiry ON wt_auth.sessions(expires_at);
CREATE TABLE wt_auth.refresh_tokens (
  digest wt_auth.digest PRIMARY KEY,
  family text NOT NULL REFERENCES wt_auth.sessions ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX refresh_family ON wt_auth.refresh_tokens(family);
CREATE TABLE wt_auth.access_tokens (
  digest wt_auth.digest PRIMARY KEY,
  family text NOT NULL REFERENCES wt_auth.sessions ON DELETE CASCADE,
  current_digest wt_auth.digest NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX access_family ON wt_auth.access_tokens(family);
CREATE INDEX access_expiry ON wt_auth.access_tokens(expires_at);

-- One outstanding invitation and reset per identity. Store only token digests.
CREATE TABLE wt_auth.challenges (
  user_id uuid NOT NULL REFERENCES wt_auth.identities,
  purpose text NOT NULL CHECK (purpose IN ('register','reset')),
  email text NOT NULL,
  digest wt_auth.digest NOT NULL UNIQUE,
  generation bigint NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY(user_id, purpose)
);
CREATE INDEX challenges_expiry ON wt_auth.challenges(expires_at);
CREATE TABLE wt_auth.oauth (
  kind text NOT NULL CHECK (kind IN ('state','ticket')),
  digest wt_auth.digest NOT NULL,
  payload jsonb NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY(kind, digest)
);
CREATE INDEX oauth_expiry ON wt_auth.oauth(expires_at);
CREATE TABLE wt_auth.limits (
  bucket wt_auth.digest PRIMARY KEY,
  hits integer NOT NULL CHECK (hits > 0),
  expires_at timestamptz NOT NULL
);
CREATE INDEX limits_expiry ON wt_auth.limits(expires_at);
