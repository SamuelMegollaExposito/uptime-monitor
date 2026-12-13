-- =============================================================================
-- @file 0005_create_incidents.sql
-- @brief Downtime incidents (from first failed check until recovery).
--
-- @details The partial UNIQUE index guarantees at database level that a
--          monitor has at most one open incident, even with several workers
--          processing checks concurrently.
-- =============================================================================

CREATE TABLE incidents (
  id          BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  monitor_id  UUID        NOT NULL REFERENCES monitors (id) ON DELETE CASCADE,
  started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  cause       TEXT        NOT NULL,

  CONSTRAINT incidents_resolved_after_start CHECK (resolved_at IS NULL OR resolved_at >= started_at)
);

CREATE UNIQUE INDEX incidents_one_open_per_monitor_idx
  ON incidents (monitor_id)
  WHERE resolved_at IS NULL;

CREATE INDEX incidents_monitor_started_idx
  ON incidents (monitor_id, started_at DESC);

COMMENT ON TABLE  incidents             IS 'Periods during which a monitor was down.';
COMMENT ON COLUMN incidents.resolved_at IS 'NULL while the incident is still open.';