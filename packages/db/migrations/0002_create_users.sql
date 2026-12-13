-- =============================================================================
-- @file 0002_create_users.sql
-- @brief Application users (owners of monitors and alert channels).
-- @note  Emails are stored lower-cased (enforced by CHECK), so a plain
--        UNIQUE constraint is enough for case-insensitive uniqueness.
-- =============================================================================

CREATE TABLE users (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT        NOT NULL,
  password_hash TEXT        NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT users_email_key       UNIQUE (email),
  CONSTRAINT users_email_lowercase CHECK (email = lower(email)),
  CONSTRAINT users_email_format    CHECK (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  CONSTRAINT users_email_length    CHECK (char_length(email) <= 254)
);

CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE  users               IS 'Registered users of the platform.';
COMMENT ON COLUMN users.password_hash IS 'Password hash (never the plain password).';