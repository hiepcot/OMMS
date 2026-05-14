-- Migration 014: Maintenance Module Upgrade
-- Adds: Checklists, Incidents, WO comments, cost tracking

-- 1. Maintenance Checklists
CREATE TABLE IF NOT EXISTS maintenance_checklists (
  id              SERIAL PRIMARY KEY,
  title           VARCHAR(255) NOT NULL,
  description     TEXT,
  category        VARCHAR(100) DEFAULT 'General',
  factory_id      UUID REFERENCES factories(id) ON DELETE CASCADE,
  created_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Checklist Items
CREATE TABLE IF NOT EXISTS checklist_items (
  id              SERIAL PRIMARY KEY,
  checklist_id    INT REFERENCES maintenance_checklists(id) ON DELETE CASCADE,
  label           VARCHAR(255) NOT NULL,
  sort_order      INT DEFAULT 0
);

-- 3. Checklist Executions (when someone runs a checklist)
CREATE TABLE IF NOT EXISTS checklist_executions (
  id              SERIAL PRIMARY KEY,
  checklist_id    INT REFERENCES maintenance_checklists(id) ON DELETE CASCADE,
  work_order_id   INT REFERENCES work_orders(id) ON DELETE SET NULL,
  executed_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  status          VARCHAR(50) DEFAULT 'In Progress',
  results         JSONB DEFAULT '[]',
  notes           TEXT,
  factory_id      UUID REFERENCES factories(id) ON DELETE CASCADE,
  executed_at     TIMESTAMPTZ DEFAULT NOW(),
  completed_at    TIMESTAMPTZ
);

-- 4. Incidents
CREATE TABLE IF NOT EXISTS incidents (
  id              SERIAL PRIMARY KEY,
  title           VARCHAR(255) NOT NULL,
  description     TEXT,
  severity        VARCHAR(50) DEFAULT 'Medium',
  status          VARCHAR(50) DEFAULT 'Open',
  asset_id        UUID REFERENCES assets(id) ON DELETE SET NULL,
  reported_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  assigned_to     UUID REFERENCES users(id) ON DELETE SET NULL,
  resolution      TEXT,
  root_cause      TEXT,
  downtime_minutes INT DEFAULT 0,
  factory_id      UUID REFERENCES factories(id) ON DELETE CASCADE,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  resolved_at     TIMESTAMPTZ,
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_incident_factory ON incidents(factory_id);
CREATE INDEX IF NOT EXISTS idx_incident_status ON incidents(status);

-- 5. Work Order Comments / Activity Log
CREATE TABLE IF NOT EXISTS wo_comments (
  id              SERIAL PRIMARY KEY,
  work_order_id   INT REFERENCES work_orders(id) ON DELETE CASCADE,
  user_id         UUID REFERENCES users(id) ON DELETE SET NULL,
  comment         TEXT NOT NULL,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);
