-- TAXUP auth schema for Neon Postgres. Safe to run more than once (npm run db:migrate).
-- Statements are separated by "--> statement" lines because the Neon HTTP driver runs one statement per call.

-- Bookkeeping for the setup script: the hash of this file when it was last applied.
CREATE TABLE IF NOT EXISTS schema_meta (
  key        text PRIMARY KEY,
  value      text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement

-- Every login: super admin, CA (admin) or a company user.
CREATE TABLE IF NOT EXISTS users (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role                     text NOT NULL CHECK (role IN ('super_admin', 'ca', 'company')),
  name                     text NOT NULL,
  email                    text NOT NULL,
  password_hash            text NOT NULL,
  firm_name                text,                       -- CA only: the practice name
  company_id               uuid,                       -- company users only (FK added below)
  email_verified_at        timestamptz,
  must_change_password     boolean NOT NULL DEFAULT false,
  temp_password_expires_at timestamptz,
  status                   text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  failed_logins            integer NOT NULL DEFAULT 0,
  locked_until             timestamptz,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_company_role CHECK ((role = 'company') = (company_id IS NOT NULL))
);
--> statement
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (lower(email));
--> statement

-- A client company. It always belongs to the CA who added it.
CREATE TABLE IF NOT EXISTS companies (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ca_id      uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  name       text NOT NULL,
  abn        text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement
CREATE INDEX IF NOT EXISTS companies_ca_id_idx ON companies (ca_id);
--> statement
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_company_id_fkey') THEN
    ALTER TABLE users ADD CONSTRAINT users_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE;
  END IF;
END $$;
--> statement

-- Login sessions. The cookie holds a random token; only its SHA-256 hash is stored here.
CREATE TABLE IF NOT EXISTS sessions (
  id         text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement
CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id);
--> statement

-- One-time codes for email verification and forgot password. Only an HMAC of the code is stored.
CREATE TABLE IF NOT EXISTS otp_codes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  purpose     text NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
  code_hash   text NOT NULL,
  attempts    integer NOT NULL DEFAULT 0,
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
--> statement
CREATE INDEX IF NOT EXISTS otp_codes_lookup_idx ON otp_codes (user_id, purpose, created_at DESC);
--> statement

-- Issued after a correct reset OTP; lets the browser set a new password once.
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id         text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement

-- The pay run screen's saved document (employees, settings, run, wizard position), one per company.
CREATE TABLE IF NOT EXISTS payruns (
  company_id uuid PRIMARY KEY REFERENCES companies (id) ON DELETE CASCADE,
  state      jsonb NOT NULL,
  updated_by uuid REFERENCES users (id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
