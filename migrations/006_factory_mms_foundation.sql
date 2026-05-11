-- Migration 006: Factory MMS foundation
-- Adds item_type, unit, stock tracking fields to assets table
-- Adds vendors table for procurement groundwork

-- ── Item type classification ──────────────────────────────────────────────────
ALTER TABLE assets ADD COLUMN IF NOT EXISTS item_type VARCHAR(20) DEFAULT 'asset'
  CHECK (item_type IN ('asset','consumable','spare_part','raw_material','tool','service'));

ALTER TABLE assets ADD COLUMN IF NOT EXISTS unit VARCHAR(20) DEFAULT 'PCS';

-- ── Stock quantity fields (only meaningful for consumables/spare_parts) ───────
ALTER TABLE assets ADD COLUMN IF NOT EXISTS quantity_on_hand DECIMAL(12,3) DEFAULT 0;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS min_stock DECIMAL(12,3);
ALTER TABLE assets ADD COLUMN IF NOT EXISTS max_stock DECIMAL(12,3);
ALTER TABLE assets ADD COLUMN IF NOT EXISTS reorder_point DECIMAL(12,3);

-- ── Vendors table (foundation for procurement) ────────────────────────────────
CREATE TABLE IF NOT EXISTS vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  contact_name VARCHAR(100),
  phone VARCHAR(50),
  email VARCHAR(100),
  address TEXT,
  country VARCHAR(50) DEFAULT 'VN',
  lead_time_days INTEGER DEFAULT 7,
  payment_terms VARCHAR(100),
  is_active BOOLEAN DEFAULT TRUE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ── Stock transactions (ERP principle: never update quantity directly) ─────────
CREATE TABLE IF NOT EXISTS stock_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID REFERENCES assets(id) ON DELETE RESTRICT,
  transaction_type VARCHAR(20) NOT NULL CHECK (transaction_type IN ('IN','OUT','TRANSFER','ADJUST')),
  quantity DECIMAL(12,3) NOT NULL,
  quantity_before DECIMAL(12,3),
  quantity_after DECIMAL(12,3),
  from_location_id UUID REFERENCES locations(id),
  to_location_id UUID REFERENCES locations(id),
  reference_no VARCHAR(100),
  reason TEXT,
  performed_by UUID REFERENCES users(id),
  approved_by UUID REFERENCES users(id),
  transaction_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ── Indexes ───────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_assets_item_type ON assets(item_type);
CREATE INDEX IF NOT EXISTS idx_stock_txn_item_id ON stock_transactions(item_id);
CREATE INDEX IF NOT EXISTS idx_stock_txn_type ON stock_transactions(transaction_type);
CREATE INDEX IF NOT EXISTS idx_stock_txn_date ON stock_transactions(transaction_date);

-- ── Seed common units ─────────────────────────────────────────────────────────
-- (These will be managed in settings, this is just documentation)
-- PCS, BOX, KG, G, METER, CM, ROLL, LITER, ML, PAIR, SET, HOUR

-- ── Update category seed for factory items ────────────────────────────────────
-- ── Update category seed for factory items ────────────────────────────────────
INSERT INTO asset_categories (name, icon) VALUES
  ('Consumables', 'inventory_2'),
  ('Spare Parts', 'build'),
  ('Sewing Equipment', 'precision_manufacturing'),
  ('Raw Materials', 'category'),
  ('Safety Equipment', 'health_and_safety'),
  ('Office Supplies', 'edit_note')
ON CONFLICT (name) DO NOTHING;
