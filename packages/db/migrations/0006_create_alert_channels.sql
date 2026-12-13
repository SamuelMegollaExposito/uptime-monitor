-- =============================================================================
-- @file 0006_create_alert_channels.sql
-- @brief Webhook destinations (Discord/Slack) and their link to monitors.
-- @note  The composite PK (monitor_id, alert_channel_id) serves lookups by
--        monitor; a separate index covers lookups and cascades by channel.
-- =============================================================================

CREATE TYPE alert_channel_type AS ENUM ('discord', 'slack');

CREATE TABLE alert_channels (
  id          UUID               PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID               NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name        TEXT               NOT NULL,
  type        alert_channel_type NOT NULL,
  webhook_url TEXT               NOT NULL,
  is_active   BOOLEAN            NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ        NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ        NOT NULL DEFAULT now(),

  CONSTRAINT alert_channels_user_name_key  UNIQUE (user_id, name),
  CONSTRAINT alert_channels_name_length    CHECK (char_length(name) BETWEEN 1 AND 100),
  CONSTRAINT alert_channels_webhook_https  CHECK (webhook_url ~ '^https://')
);

CREATE TRIGGER alert_channels_set_updated_at
  BEFORE UPDATE ON alert_channels
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE monitor_alert_channels (
  monitor_id       UUID        NOT NULL REFERENCES monitors (id) ON DELETE CASCADE,
  alert_channel_id UUID        NOT NULL REFERENCES alert_channels (id) ON DELETE CASCADE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

  PRIMARY KEY (monitor_id, alert_channel_id)
);

CREATE INDEX monitor_alert_channels_channel_idx
  ON monitor_alert_channels (alert_channel_id);

COMMENT ON TABLE alert_channels         IS 'Webhook destinations that receive incident notifications.';
COMMENT ON TABLE monitor_alert_channels IS 'Which channels are notified for each monitor.';