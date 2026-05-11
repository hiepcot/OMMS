-- ================================================
-- Migration 008: Multi-Factory Support
-- The Kinetic Vault v2.0
-- ================================================
-- 3 factories: Mascot Laos, Mascot Vietnam, Mascot GiaLai
-- Data is isolated per factory
-- SuperAdmin can switch between all factories
-- Categories are shared across factories
-- ================================================

-- ── 1. Create factories table ───────────────────────────────────
CREATE TABLE IF NOT EXISTS factories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(20) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  address TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── 2. Seed 3 factories ─────────────────────────────────────────
INSERT INTO factories (code, name) VALUES
  ('MCL', 'Mascot Laos'),
  ('MCV', 'Mascot Vietnam'),
  ('MCGL', 'Mascot GiaLai')
ON CONFLICT (code) DO NOTHING;

-- ── 3. Add factory_id to users ──────────────────────────────────
ALTER TABLE users ADD COLUMN IF NOT EXISTS factory_id UUID REFERENCES factories(id);

-- Set existing users to first factory (Mascot Laos) as default
UPDATE users SET factory_id = (SELECT id FROM factories WHERE code = 'MCL')
WHERE factory_id IS NULL;

-- ── 4. Add factory_id to assets ─────────────────────────────────
ALTER TABLE assets ADD COLUMN IF NOT EXISTS factory_id UUID REFERENCES factories(id);

UPDATE assets SET factory_id = (SELECT id FROM factories WHERE code = 'MCL')
WHERE factory_id IS NULL;

-- ── 5. Add factory_id to departments ────────────────────────────
ALTER TABLE departments ADD COLUMN IF NOT EXISTS factory_id UUID REFERENCES factories(id);

UPDATE departments SET factory_id = (SELECT id FROM factories WHERE code = 'MCL')
WHERE factory_id IS NULL;

-- ── 6. Add factory_id to locations ──────────────────────────────
ALTER TABLE locations ADD COLUMN IF NOT EXISTS factory_id UUID REFERENCES factories(id);

UPDATE locations SET factory_id = (SELECT id FROM factories WHERE code = 'MCL')
WHERE factory_id IS NULL;

-- ── 7. Add factory_id to audit_logs ─────────────────────────────
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS factory_id UUID REFERENCES factories(id);

-- ── 8. Add factory_id to requests (if exists) ───────────────────
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'requests') THEN
    EXECUTE 'ALTER TABLE requests ADD COLUMN IF NOT EXISTS factory_id UUID REFERENCES factories(id)';
    EXECUTE 'UPDATE requests SET factory_id = (SELECT id FROM factories WHERE code = ''MCL'') WHERE factory_id IS NULL';
  END IF;
END $$;

-- ── 9. Add factory_id to stock_items (if exists) ────────────────
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'stock_items') THEN
    EXECUTE 'ALTER TABLE stock_items ADD COLUMN IF NOT EXISTS factory_id UUID REFERENCES factories(id)';
    EXECUTE 'UPDATE stock_items SET factory_id = (SELECT id FROM factories WHERE code = ''MCL'') WHERE factory_id IS NULL';
  END IF;
END $$;

-- ── 10. Add factory_id to import_sessions (if exists) ───────────
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'import_sessions') THEN
    EXECUTE 'ALTER TABLE import_sessions ADD COLUMN IF NOT EXISTS factory_id UUID REFERENCES factories(id)';
  END IF;
END $$;

-- ── 11. Indexes for performance ─────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_users_factory ON users(factory_id);
CREATE INDEX IF NOT EXISTS idx_assets_factory ON assets(factory_id);
CREATE INDEX IF NOT EXISTS idx_departments_factory ON departments(factory_id);
CREATE INDEX IF NOT EXISTS idx_locations_factory ON locations(factory_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_factory ON audit_logs(factory_id);

-- ── 12. NOTE: asset_categories is SHARED (no factory_id) ────────
-- Both factories have similar equipment types, so categories are shared.
