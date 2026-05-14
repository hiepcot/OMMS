-- ─── Migration 012: Maintenance & Repair Module (CMMS) ─────────

-- 1. Maintenance Schedules (Preventive Maintenance)
CREATE TABLE IF NOT EXISTS maintenance_schedules (
  id              SERIAL PRIMARY KEY,
  asset_id        UUID REFERENCES assets(id) ON DELETE CASCADE,
  title           VARCHAR(255) NOT NULL,
  description     TEXT,
  frequency_days  INT NOT NULL DEFAULT 30,
  last_run_date   DATE,
  next_run_date   DATE,
  is_active       BOOLEAN DEFAULT TRUE,
  factory_id      UUID REFERENCES factories(id) ON DELETE CASCADE,
  created_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_maint_sched_asset ON maintenance_schedules(asset_id);
CREATE INDEX IF NOT EXISTS idx_maint_sched_factory ON maintenance_schedules(factory_id);

-- 2. Work Orders (Repair & Maintenance Tasks)
CREATE TABLE IF NOT EXISTS work_orders (
  id              SERIAL PRIMARY KEY,
  asset_id        UUID REFERENCES assets(id) ON DELETE CASCADE,
  schedule_id     INT REFERENCES maintenance_schedules(id) ON DELETE SET NULL,
  title           VARCHAR(255) NOT NULL,
  description     TEXT,
  type            VARCHAR(50) DEFAULT 'Repair', -- 'Repair', 'Preventive', 'Inspection', 'Calibration'
  priority        VARCHAR(50) DEFAULT 'Medium', -- 'Critical', 'High', 'Medium', 'Low'
  status          VARCHAR(50) DEFAULT 'Pending', -- 'Pending', 'In Progress', 'Completed', 'Cancelled'
  assigned_to     UUID REFERENCES users(id) ON DELETE SET NULL,
  scheduled_date  DATE,
  completed_date  TIMESTAMPTZ,
  cost            DECIMAL(12,2) DEFAULT 0,
  parts_used      TEXT, -- Notes on what parts/materials were used
  resolution      TEXT, -- How it was fixed
  factory_id      UUID REFERENCES factories(id) ON DELETE CASCADE,
  created_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wo_asset ON work_orders(asset_id);
CREATE INDEX IF NOT EXISTS idx_wo_status ON work_orders(status);
CREATE INDEX IF NOT EXISTS idx_wo_factory ON work_orders(factory_id);
