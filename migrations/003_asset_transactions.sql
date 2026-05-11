-- ============================================================
-- Migration 003: Asset Transactions (Check-in / Check-out)
-- The Kinetic Vault v2.0 — Phase 2 Operations
-- ============================================================

CREATE TABLE IF NOT EXISTS asset_transactions (
  id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id        UUID         NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  transaction_type VARCHAR(20) NOT NULL CHECK (transaction_type IN ('checkout', 'checkin')),
  from_user_id    UUID         REFERENCES users(id) ON DELETE SET NULL,
  to_user_id      UUID         REFERENCES users(id) ON DELETE SET NULL,
  performed_by    UUID         REFERENCES users(id) ON DELETE SET NULL,
  notes           TEXT,
  condition       VARCHAR(30)  CHECK (condition IN ('Good', 'Damaged', 'Needs Repair', 'Lost')),
  expected_return_date DATE,
  actual_return_date   DATE,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Index for fast asset history lookup
CREATE INDEX IF NOT EXISTS idx_asset_txn_asset_id  ON asset_transactions(asset_id);
CREATE INDEX IF NOT EXISTS idx_asset_txn_to_user   ON asset_transactions(to_user_id);
CREATE INDEX IF NOT EXISTS idx_asset_txn_created   ON asset_transactions(created_at DESC);

-- ============================================================
-- To run this migration manually:
--   psql $DATABASE_URL -f migrations/003_asset_transactions.sql
-- ============================================================
