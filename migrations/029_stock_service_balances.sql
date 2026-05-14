-- Migration 029: Phase 2 stock service support and maintained balances

ALTER TABLE stock_transactions ADD COLUMN IF NOT EXISTS factory_id UUID REFERENCES factories(id) ON DELETE CASCADE;
ALTER TABLE stock_transactions ADD COLUMN IF NOT EXISTS request_id UUID REFERENCES requests(id) ON DELETE SET NULL;
ALTER TABLE stock_transactions ADD COLUMN IF NOT EXISTS work_order_id UUID;
ALTER TABLE stock_transactions ADD COLUMN IF NOT EXISTS purchase_order_id UUID;

UPDATE stock_transactions st
SET factory_id = a.factory_id
FROM assets a
WHERE st.factory_id IS NULL
  AND st.item_id = a.id;

ALTER TABLE stock_transactions DROP CONSTRAINT IF EXISTS stock_transactions_transaction_type_check;
ALTER TABLE stock_transactions ADD CONSTRAINT stock_transactions_transaction_type_check
  CHECK (transaction_type IN ('IN','OUT','TRANSFER','ADJUST','RETURN'));

CREATE TABLE IF NOT EXISTS inventory_balances (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  factory_id UUID NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
  stock_item_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  catalog_item_id UUID REFERENCES items(id) ON DELETE SET NULL,
  location_id UUID REFERENCES locations(id) ON DELETE SET NULL,
  quantity_on_hand DECIMAL(12,3) NOT NULL DEFAULT 0,
  last_transaction_id UUID REFERENCES stock_transactions(id) ON DELETE SET NULL,
  last_counted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE NULLS NOT DISTINCT (factory_id, stock_item_id, location_id)
);

CREATE INDEX IF NOT EXISTS idx_stock_transactions_factory_date
  ON stock_transactions(factory_id, transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_stock_transactions_request
  ON stock_transactions(request_id);
CREATE INDEX IF NOT EXISTS idx_stock_transactions_work_order
  ON stock_transactions(work_order_id);
CREATE INDEX IF NOT EXISTS idx_inventory_balances_factory_item
  ON inventory_balances(factory_id, stock_item_id);
CREATE INDEX IF NOT EXISTS idx_inventory_balances_catalog_item
  ON inventory_balances(catalog_item_id);

INSERT INTO inventory_balances (
  factory_id,
  stock_item_id,
  catalog_item_id,
  location_id,
  quantity_on_hand,
  updated_at
)
SELECT
  a.factory_id,
  a.id,
  a.item_id,
  a.location_id,
  COALESCE(a.quantity_on_hand, 0),
  NOW()
FROM assets a
WHERE a.factory_id IS NOT NULL
  AND a.deleted_at IS NULL
  AND a.item_type IN ('consumable', 'spare_part', 'raw_material', 'material', 'tool')
ON CONFLICT (factory_id, stock_item_id, location_id)
DO UPDATE SET
  catalog_item_id = EXCLUDED.catalog_item_id,
  quantity_on_hand = EXCLUDED.quantity_on_hand,
  updated_at = NOW();
