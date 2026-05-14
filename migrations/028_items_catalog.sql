-- Migration 028: Phase 2 item master catalog
-- Introduces normalized item master records while preserving the current
-- assets-backed inventory screens and stock transaction behavior.

CREATE TABLE IF NOT EXISTS items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  factory_id UUID NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
  item_code VARCHAR(80) NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  item_type VARCHAR(30) NOT NULL DEFAULT 'asset'
    CHECK (item_type IN ('asset','consumable','spare_part','software','service','material','raw_material','tool')),
  unit VARCHAR(20) DEFAULT 'PCS',
  category_id UUID REFERENCES asset_categories(id) ON DELETE SET NULL,
  default_vendor_id UUID REFERENCES vendors(id) ON DELETE SET NULL,
  reorder_point DECIMAL(12,3),
  status VARCHAR(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','inactive','draft','archived')),
  barcode VARCHAR(120),
  qr_code TEXT,
  metadata JSONB DEFAULT '{}',
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (factory_id, item_code)
);

CREATE INDEX IF NOT EXISTS idx_items_factory_type ON items(factory_id, item_type);
CREATE INDEX IF NOT EXISTS idx_items_factory_status ON items(factory_id, status);
CREATE INDEX IF NOT EXISTS idx_items_category ON items(category_id);
CREATE INDEX IF NOT EXISTS idx_items_vendor ON items(default_vendor_id);

ALTER TABLE assets ADD COLUMN IF NOT EXISTS item_id UUID REFERENCES items(id) ON DELETE SET NULL;

ALTER TABLE assets DROP CONSTRAINT IF EXISTS assets_item_type_check;
ALTER TABLE assets ADD CONSTRAINT assets_item_type_check
  CHECK (item_type IN ('asset','consumable','spare_part','software','service','material','raw_material','tool'));

INSERT INTO items (
  factory_id,
  item_code,
  name,
  item_type,
  unit,
  category_id,
  reorder_point,
  barcode,
  metadata,
  created_at,
  updated_at
)
SELECT
  a.factory_id,
  COALESCE(NULLIF(a.asset_tag, ''), 'ITEM-' || UPPER(REPLACE(a.id::text, '-', ''))) AS item_code,
  a.name,
  COALESCE(a.item_type, 'asset') AS item_type,
  COALESCE(a.unit, 'PCS') AS unit,
  a.category_id,
  a.reorder_point,
  NULLIF(a.asset_tag, '') AS barcode,
  jsonb_strip_nulls(jsonb_build_object(
    'source', 'assets_backfill',
    'asset_id', a.id,
    'min_stock', a.min_stock,
    'max_stock', a.max_stock
  )) AS metadata,
  COALESCE(a.created_at, NOW()),
  COALESCE(a.updated_at, NOW())
FROM assets a
WHERE a.factory_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM items i
    WHERE i.factory_id = a.factory_id
      AND i.item_code = COALESCE(NULLIF(a.asset_tag, ''), 'ITEM-' || UPPER(REPLACE(a.id::text, '-', '')))
  );

UPDATE assets a
SET item_id = i.id
FROM items i
WHERE a.item_id IS NULL
  AND i.factory_id = a.factory_id
  AND i.item_code = COALESCE(NULLIF(a.asset_tag, ''), 'ITEM-' || UPPER(REPLACE(a.id::text, '-', '')));

CREATE INDEX IF NOT EXISTS idx_assets_item_id ON assets(item_id);
