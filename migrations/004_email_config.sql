-- Migration 004: Email Configuration & Notification Recipients
-- The Kinetic Vault v2.0 — Phase 3: Automation
-- Run: psql -d vault_inventory -f migrations/004_email_config.sql

-- ─── System Email Config ───────────────────────────────────────
-- Stores SMTP settings (single row, managed by SuperAdmin)
CREATE TABLE IF NOT EXISTS system_email_config (
  id           SERIAL PRIMARY KEY,
  smtp_host    VARCHAR(255),
  smtp_port    INTEGER DEFAULT 587,
  smtp_secure  BOOLEAN DEFAULT FALSE,
  smtp_user    VARCHAR(255),
  smtp_pass    TEXT,         -- consider encryption in production
  smtp_from    VARCHAR(255) DEFAULT '"The Kinetic Vault" <no-reply@vault.local>',
  is_enabled   BOOLEAN DEFAULT FALSE,
  updated_at   TIMESTAMPTZ DEFAULT NOW(),
  updated_by   UUID REFERENCES users(id)
);

-- Ensure only one config row exists
INSERT INTO system_email_config (is_enabled) VALUES (FALSE)
  ON CONFLICT DO NOTHING;

-- ─── Email Notification Recipients ────────────────────────────
-- Explicit list of email addresses to receive EOL/system alerts
CREATE TABLE IF NOT EXISTS email_recipients (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email       VARCHAR(255) NOT NULL UNIQUE,
  name        VARCHAR(255),
  is_active   BOOLEAN DEFAULT TRUE,
  notify_eol  BOOLEAN DEFAULT TRUE,   -- receive EOL alerts
  notify_sys  BOOLEAN DEFAULT FALSE,  -- receive system alerts
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  created_by  UUID REFERENCES users(id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_email_recipients_active ON email_recipients(is_active);
