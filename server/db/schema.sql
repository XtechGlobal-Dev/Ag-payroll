-- Accountant Genie Payroll schema for Neon Postgres. Safe to run more than once (npm run db:migrate).
-- Statements are separated by "--> statement" lines because the Neon HTTP driver runs one statement per call.
--
-- People and firms live in Accountant Genie: Payroll keeps no passwords. Sign-in is Accountant Genie's
-- (OpenID Connect); a business here is an Accountant Genie client. Tables from before single sign-on
-- (users, companies, sessions, otp_codes, password_reset_tokens, payruns) are no longer used; they are
-- left in place, untouched, so no data is dropped automatically.

-- Bookkeeping for the setup script: the hash of this file when it was last applied.
CREATE TABLE IF NOT EXISTS schema_meta (
  key        text PRIMARY KEY,
  value      text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement

-- Someone who has signed in through Accountant Genie: a copy of what its id_token said, for "saved by".
CREATE TABLE IF NOT EXISTS app_users (
  ag_user_id   text PRIMARY KEY,
  firm_id      text NOT NULL,
  email        text NOT NULL,
  name         text NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
--> statement

-- Payroll sessions. The cookie holds a random token; only its SHA-256 hash is stored here. Each one is tied
-- to the Accountant Genie session it came from (ag_sid): signing out there ends it (back-channel logout).
-- The Accountant Genie tokens are stored encrypted (server/auth/tokens.ts, sealToken).
CREATE TABLE IF NOT EXISTS app_sessions (
  id                text PRIMARY KEY,
  ag_user_id        text NOT NULL REFERENCES app_users (ag_user_id) ON DELETE CASCADE,
  ag_sid            text NOT NULL,
  claims            jsonb NOT NULL,
  id_token_enc      text NOT NULL,
  access_token_enc  text NOT NULL,
  refresh_token_enc text NOT NULL,
  access_expires_at timestamptz NOT NULL,
  -- Set while one request renews the tokens, so two requests never present the same refresh token.
  refreshing_until  timestamptz,
  expires_at        timestamptz NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now()
);
--> statement
CREATE INDEX IF NOT EXISTS app_sessions_ag_sid_idx ON app_sessions (ag_sid);
--> statement
CREATE INDEX IF NOT EXISTS app_sessions_user_idx ON app_sessions (ag_user_id);
--> statement

-- A business: an Accountant Genie client, as its API last described it (GET /api/v1/clients).
CREATE TABLE IF NOT EXISTS organisations (
  ag_client_id text PRIMARY KEY,
  ag_firm_id   text NOT NULL,
  firm_name    text NOT NULL DEFAULT '',
  name         text NOT NULL,
  abn          text,
  entity_type  text,
  state        text,
  archived     boolean NOT NULL DEFAULT false,
  synced_at    timestamptz NOT NULL DEFAULT now(),
  created_at   timestamptz NOT NULL DEFAULT now()
);
--> statement
CREATE INDEX IF NOT EXISTS organisations_firm_idx ON organisations (ag_firm_id);
--> statement

-- The pay run screen's saved document (employees, settings, run, wizard position), one per business.
CREATE TABLE IF NOT EXISTS org_payruns (
  organisation_id text PRIMARY KEY REFERENCES organisations (ag_client_id) ON DELETE CASCADE,
  state           jsonb NOT NULL,
  updated_by      text,
  updated_at      timestamptz NOT NULL DEFAULT now()
);
--> statement

-- Files on an employee's page (contracts, tax documents...). `employee_id` is their ID in the business's document.
CREATE TABLE IF NOT EXISTS employee_files (
  id              text PRIMARY KEY,
  organisation_id text NOT NULL REFERENCES organisations (ag_client_id) ON DELETE CASCADE,
  employee_id     text NOT NULL,
  name            text NOT NULL,
  type            text NOT NULL,
  size            integer NOT NULL,
  content         bytea NOT NULL,
  uploaded_by     text NOT NULL,
  uploaded_at     timestamptz NOT NULL DEFAULT now()
);
--> statement
CREATE INDEX IF NOT EXISTS employee_files_employee_idx ON employee_files (organisation_id, employee_id);
