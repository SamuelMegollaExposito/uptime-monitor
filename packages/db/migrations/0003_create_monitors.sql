-- =============================================================================
-- @file 0003_create_monitors.sql
-- @brief Monitored endpoints and their check configuration.
-- @note  UNIQUE (user_id, name) also serves `WHERE user_id = ?` lookups
--        (leftmost-prefix rule), so no separate index on user_id is needed.
-- =============================================================================

CREATE TYPE monitor_status AS ENUM ('unknown', 'up', 'down');

CREATE TABLE monitors (
  id               UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID           NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name             TEXT           NOT NULL,
  url              TEXT           NOT NULL,
  method           TEXT           NOT NULL DEFAULT 'GET',
  interval_seconds INTEGER        NOT NULL DEFAULT 60,
  timeout_ms       INTEGER        NOT NULL DEFAULT 10000,
  expected_status  SMALLINT,
  is_active        BOOLEAN        NOT NULL DEFAULT TRUE,
  is_public        BOOLEAN        NOT NULL DEFAULT FALSE,
  current_status   monitor_status NOT NULL DEFAULT 'unknown',
  last_checked_at  TIMESTAMPTZ,
  created_at       TIMESTAMPTZ    NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ    NOT NULL DEFAULT now(),

  CONSTRAINT monitors_user_name_key          UNIQUE (user_id, name),
  CONSTRAINT monitors_name_length            CHECK (char_length(name) BETWEEN 1 AND 100),
  CONSTRAINT monitors_url_scheme             CHECK (url ~* '^https?://'),
  CONSTRAINT monitors_url_length             CHECK (char_length(url) <= 2048),
  CONSTRAINT monitors_method_allowed         CHECK (method IN ('GET', 'HEAD', 'POST')),
  CONSTRAINT monitors_interval_range         CHECK (interval_seconds BETWEEN 30 AND 86400),
  CONSTRAINT monitors_timeout_range          CHECK (timeout_ms BETWEEN 1000 AND 30000),
  CONSTRAINT monitors_timeout_below_interval CHECK (timeout_ms < interval_seconds * 1000),
  CONSTRAINT monitors_expected_status_range  CHECK (expected_status IS NULL OR expected_status BETWEEN 100 AND 599)
);

CREATE TRIGGER monitors_set_updated_at
  BEFORE UPDATE ON monitors
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE  monitors                 IS 'HTTP endpoints checked periodically by the worker.';
COMMENT ON COLUMN monitors.expected_status IS 'Exact expected HTTP status; NULL means any 2xx.';
COMMENT ON COLUMN monitors.is_public       IS 'Shown on the public status page.';
COMMENT ON COLUMN monitors.current_status  IS 'Denormalized latest state, for a cheap dashboard query.';