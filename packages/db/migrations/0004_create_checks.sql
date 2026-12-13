-- =============================================================================
-- @file 0004_create_checks.sql
-- @brief Time series of individual check results (the largest table).
--
-- @details Indexing strategy (see docs/adr/0002-checks-indexing-strategy.md):
--   - (monitor_id, checked_at DESC) INCLUDE (is_up, response_time_ms):
--     composite covering index. Every analytics query filters by monitor
--     and time range, so uptime % and p95 can run as index-only scans.
--     Its leading column also covers the FK for ON DELETE CASCADE.
--   - BRIN on checked_at: tiny index for retention deletes, effective because
--     rows are inserted in chronological order.
-- =============================================================================

CREATE TABLE checks (
  id               BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  monitor_id       UUID        NOT NULL REFERENCES monitors (id) ON DELETE CASCADE,
  checked_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_up            BOOLEAN     NOT NULL,
  status_code      SMALLINT,
  response_time_ms INTEGER,
  error_message    TEXT,

  CONSTRAINT checks_status_code_range        CHECK (status_code IS NULL OR status_code BETWEEN 100 AND 599),
  CONSTRAINT checks_response_time_positive   CHECK (response_time_ms IS NULL OR response_time_ms >= 0),
  CONSTRAINT checks_error_iff_down           CHECK (is_up = (error_message IS NULL))
);

CREATE INDEX checks_monitor_time_idx
  ON checks (monitor_id, checked_at DESC)
  INCLUDE (is_up, response_time_ms);

CREATE INDEX checks_checked_at_brin_idx
  ON checks USING BRIN (checked_at);

COMMENT ON TABLE  checks                  IS 'One row per HTTP check executed by the worker.';
COMMENT ON COLUMN checks.status_code      IS 'NULL when no HTTP response was received (DNS error, timeout...).';
COMMENT ON COLUMN checks.response_time_ms IS 'NULL when the request failed before a response.';
COMMENT ON COLUMN checks.error_message    IS 'Failure reason; present if and only if is_up is false.';