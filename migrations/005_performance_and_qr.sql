-- ═══════════════════════════════════════════════════════
-- Migration 005: Performance Indexes + QR Code + Depreciation
-- The Kinetic Vault v2.0
-- ═══════════════════════════════════════════════════════

-- ─── Performance Indexes ───────────────────────────────
-- Assets table — most-used filter columns
CREATE INDEX IF NOT EXISTS idx_assets_status        ON assets(current_status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_assets_category      ON assets(category_id)    WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_assets_department    ON assets(department_id)  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_assets_assigned_user ON assets(assigned_user_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_assets_deleted_at    ON assets(deleted_at);
CREATE INDEX IF NOT EXISTS idx_assets_tag           ON assets(asset_tag);
CREATE INDEX IF NOT EXISTS idx_assets_created_at    ON assets(created_at DESC);

-- Full-text search index on name + asset_tag
CREATE INDEX IF NOT EXISTS idx_assets_search
  ON assets USING gin(to_tsvector('simple', name || ' ' || COALESCE(asset_tag, '')));

-- Audit logs — time-range + entity queries
CREATE INDEX IF NOT EXISTS idx_audit_entity       ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_user         ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_created_at   ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_action       ON audit_logs(action);

-- Asset transactions — asset lookups
CREATE INDEX IF NOT EXISTS idx_txn_asset     ON asset_transactions(asset_id);
CREATE INDEX IF NOT EXISTS idx_txn_created   ON asset_transactions(created_at DESC);

-- Users
CREATE INDEX IF NOT EXISTS idx_users_email  ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_dept   ON users(department_id);
CREATE INDEX IF NOT EXISTS idx_users_role   ON users(role);

-- ─── QR Code field ─────────────────────────────────────
ALTER TABLE assets ADD COLUMN IF NOT EXISTS qr_code TEXT;

-- ─── Depreciation fields ───────────────────────────────
ALTER TABLE assets ADD COLUMN IF NOT EXISTS useful_life_years  INTEGER DEFAULT 5;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS salvage_value      NUMERIC(12,2) DEFAULT 0;

-- ─── Asset notes + priority ────────────────────────────
ALTER TABLE assets ADD COLUMN IF NOT EXISTS priority VARCHAR(20) DEFAULT 'Normal';
-- Possible: Low | Normal | High | Critical

-- ─── Requests — add priority + resolution ──────────────
ALTER TABLE requests ADD COLUMN IF NOT EXISTS priority    VARCHAR(20) DEFAULT 'Normal';
ALTER TABLE requests ADD COLUMN IF NOT EXISTS resolved_by UUID REFERENCES users(id);

COMMENT ON TABLE assets IS 'IT assets with full lifecycle tracking, QR, depreciation, RBAC';
COMMENT ON COLUMN assets.qr_code IS 'SVG/PNG QR code data URL for physical labeling';
COMMENT ON COLUMN assets.useful_life_years IS 'Straight-line depreciation period in years';
COMMENT ON COLUMN assets.salvage_value IS 'Residual value at end of useful life';
