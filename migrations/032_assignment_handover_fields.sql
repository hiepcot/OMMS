-- Migration 032: Assignment handover confirmation support

ALTER TABLE asset_assignments
  ADD COLUMN IF NOT EXISTS handover_document_url TEXT,
  ADD COLUMN IF NOT EXISTS handover_confirmed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS handover_confirmed_by UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_asset_assignments_handover_pending
  ON asset_assignments(factory_id, status)
  WHERE status = 'Active' AND handover_confirmed_at IS NULL;
