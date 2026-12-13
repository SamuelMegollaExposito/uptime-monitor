-- =============================================================================
-- @file 0001_create_helpers.sql
-- @brief Shared database helpers reused by later migrations.
-- =============================================================================

-- @brief Trigger function that refreshes `updated_at` on every UPDATE.
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION set_updated_at() IS 'Sets updated_at = now() before each UPDATE.';