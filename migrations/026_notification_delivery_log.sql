-- ============================================================
-- Migration 025: Notification Delivery Log
-- Adds durable tracking for email/notification delivery attempts.
-- ============================================================

CREATE TABLE IF NOT EXISTS notification_delivery_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel VARCHAR(40) NOT NULL DEFAULT 'email',
  template_key VARCHAR(120),
  recipient TEXT NOT NULL,
  subject TEXT,
  status VARCHAR(40) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sent', 'failed', 'retrying')),
  attempts INTEGER NOT NULL DEFAULT 0,
  provider_message_id TEXT,
  error_message TEXT,
  payload JSONB DEFAULT '{}',
  factory_id UUID REFERENCES factories(id) ON DELETE SET NULL,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_log_status
  ON notification_delivery_log(status);

CREATE INDEX IF NOT EXISTS idx_notification_log_channel
  ON notification_delivery_log(channel);

CREATE INDEX IF NOT EXISTS idx_notification_log_factory
  ON notification_delivery_log(factory_id);

CREATE INDEX IF NOT EXISTS idx_notification_log_created_at
  ON notification_delivery_log(created_at DESC);
