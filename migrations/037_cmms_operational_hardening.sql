-- Migration 037: Phase 6 CMMS operational hardening.

ALTER TABLE incidents
  ADD COLUMN IF NOT EXISTS work_order_id INTEGER REFERENCES work_orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS line_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS action_taken TEXT;

CREATE INDEX IF NOT EXISTS idx_incidents_work_order
  ON incidents(work_order_id);

ALTER TABLE work_orders
  ADD COLUMN IF NOT EXISTS incident_id INTEGER REFERENCES incidents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS line_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS downtime_minutes INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS root_cause TEXT,
  ADD COLUMN IF NOT EXISTS action_taken TEXT;

CREATE INDEX IF NOT EXISTS idx_work_orders_incident
  ON work_orders(incident_id);

ALTER TABLE maintenance_schedules
  ADD COLUMN IF NOT EXISTS checklist_id INTEGER REFERENCES maintenance_checklists(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS type VARCHAR(50) DEFAULT 'Preventive',
  ADD COLUMN IF NOT EXISTS line_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES departments(id) ON DELETE SET NULL;

ALTER TABLE checklist_items
  ADD COLUMN IF NOT EXISTS item_type VARCHAR(50) DEFAULT 'pass_fail',
  ADD COLUMN IF NOT EXISTS required BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS unit VARCHAR(50),
  ADD COLUMN IF NOT EXISTS min_value NUMERIC(12,3),
  ADD COLUMN IF NOT EXISTS max_value NUMERIC(12,3),
  ADD COLUMN IF NOT EXISTS expected_text TEXT;

ALTER TABLE checklist_executions
  ADD COLUMN IF NOT EXISTS asset_id UUID REFERENCES assets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS passed_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS failed_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS measured_count INTEGER DEFAULT 0;

CREATE TABLE IF NOT EXISTS maintenance_part_consumptions (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_order_id        INTEGER NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
  stock_item_id        UUID NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  stock_transaction_id UUID REFERENCES stock_transactions(id) ON DELETE SET NULL,
  quantity             NUMERIC(12,3) NOT NULL CHECK (quantity > 0),
  from_location_id     UUID REFERENCES locations(id) ON DELETE SET NULL,
  unit_cost            NUMERIC(14,2) DEFAULT 0,
  total_cost           NUMERIC(14,2) DEFAULT 0,
  notes                TEXT,
  factory_id           UUID REFERENCES factories(id) ON DELETE SET NULL,
  consumed_by          UUID REFERENCES users(id) ON DELETE SET NULL,
  consumed_at          TIMESTAMPTZ DEFAULT NOW(),
  created_at           TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_maintenance_part_consumptions_wo
  ON maintenance_part_consumptions(work_order_id);

CREATE INDEX IF NOT EXISTS idx_maintenance_part_consumptions_factory
  ON maintenance_part_consumptions(factory_id, consumed_at DESC);

ALTER TABLE stock_transactions
  ADD COLUMN IF NOT EXISTS maintenance_work_order_id INTEGER REFERENCES work_orders(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_stock_transactions_maintenance_wo
  ON stock_transactions(maintenance_work_order_id);
