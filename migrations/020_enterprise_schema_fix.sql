-- ============================================================
-- Migration 020: Enterprise Schema Polish & Multi-Factory Fix
-- Fixes UUID vs INT mismatches and adds missing factory isolation
-- ============================================================

-- 1. Fix asset_transactions (Missing factory_id)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'asset_transactions' AND column_name = 'factory_id') THEN
    ALTER TABLE asset_transactions ADD COLUMN factory_id UUID REFERENCES factories(id);
  END IF;
END $$;

-- Backfill factory_id for transactions based on asset's factory
UPDATE asset_transactions t
SET factory_id = a.factory_id
FROM assets a
WHERE t.asset_id = a.id AND t.factory_id IS NULL;

-- 2. Fix Maintenance Tables (Type mismatch UUID vs INT)
-- Drop and Recreate factory_id columns with correct UUID type for CMMS tables

-- maintenance_schedules
ALTER TABLE maintenance_schedules DROP COLUMN IF EXISTS factory_id;
ALTER TABLE maintenance_schedules ADD COLUMN factory_id UUID REFERENCES factories(id);

-- work_orders
ALTER TABLE work_orders DROP COLUMN IF EXISTS factory_id;
ALTER TABLE work_orders ADD COLUMN factory_id UUID REFERENCES factories(id);

-- incidents
ALTER TABLE incidents DROP COLUMN IF EXISTS factory_id;
ALTER TABLE incidents ADD COLUMN factory_id UUID REFERENCES factories(id);

-- maintenance_checklists
ALTER TABLE maintenance_checklists DROP COLUMN IF EXISTS factory_id;
ALTER TABLE maintenance_checklists ADD COLUMN factory_id UUID REFERENCES factories(id);

-- checklist_executions
ALTER TABLE checklist_executions DROP COLUMN IF EXISTS factory_id;
ALTER TABLE checklist_executions ADD COLUMN factory_id UUID REFERENCES factories(id);

-- 3. Backfill data for CMMS tables based on asset linkage
UPDATE maintenance_schedules s SET factory_id = a.factory_id FROM assets a WHERE s.asset_id = a.id;
UPDATE work_orders w SET factory_id = a.factory_id FROM assets a WHERE w.asset_id = a.id;
UPDATE incidents i SET factory_id = a.factory_id FROM assets a WHERE i.asset_id = a.id;

-- For checklists/executions that might not have asset linkage, default to first factory
UPDATE maintenance_checklists SET factory_id = (SELECT id FROM factories ORDER BY created_at LIMIT 1) WHERE factory_id IS NULL;
UPDATE checklist_executions SET factory_id = (SELECT id FROM factories ORDER BY created_at LIMIT 1) WHERE factory_id IS NULL;

-- 4. Ensure Indexes
CREATE INDEX IF NOT EXISTS idx_asset_txn_factory ON asset_transactions(factory_id);
CREATE INDEX IF NOT EXISTS idx_wo_factory_uuid ON work_orders(factory_id);
CREATE INDEX IF NOT EXISTS idx_incidents_factory_uuid ON incidents(factory_id);

-- 5. Fix Budget Forecasts (Add factory_id if missing)
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'budget_forecasts') THEN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'budget_forecasts' AND column_name = 'factory_id') THEN
      ALTER TABLE budget_forecasts ADD COLUMN factory_id UUID REFERENCES factories(id);
      UPDATE budget_forecasts SET factory_id = (SELECT id FROM factories ORDER BY created_at LIMIT 1);
    END IF;
  END IF;
END $$;
