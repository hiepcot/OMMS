-- Migration 038: Phase 7 reporting schedules.

CREATE TABLE IF NOT EXISTS report_schedules (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            VARCHAR(255) NOT NULL,
  report_type     VARCHAR(50) NOT NULL CHECK (report_type IN ('assets','licenses','maintenance','all')),
  format          VARCHAR(20) NOT NULL DEFAULT 'csv' CHECK (format IN ('csv','xlsx')),
  frequency       VARCHAR(20) NOT NULL DEFAULT 'weekly' CHECK (frequency IN ('daily','weekly','monthly')),
  filters         JSONB NOT NULL DEFAULT '{}',
  recipients      TEXT[] NOT NULL DEFAULT '{}',
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  next_run_at     TIMESTAMPTZ,
  last_run_at     TIMESTAMPTZ,
  last_status     VARCHAR(30),
  last_error      TEXT,
  factory_id      UUID REFERENCES factories(id) ON DELETE CASCADE,
  created_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_report_schedules_factory_active
  ON report_schedules(factory_id, is_active, next_run_at);

CREATE INDEX IF NOT EXISTS idx_report_schedules_due
  ON report_schedules(is_active, next_run_at);
