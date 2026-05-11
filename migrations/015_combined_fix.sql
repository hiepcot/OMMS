-- ─── Migration 015: Combined fix — UUID-compatible, no FK constraints ─────────
-- All tables use UUID for references to users/assets/factories/departments/requests
-- Foreign key integrity is handled at application level.

-- ═══ 010: Request Workflow additions ══════════════════════════════════════════
ALTER TABLE requests
  ADD COLUMN IF NOT EXISTS current_stage    VARCHAR(60)  DEFAULT 'pending_approval',
  ADD COLUMN IF NOT EXISTS forwarded_to     VARCHAR(60),
  ADD COLUMN IF NOT EXISTS cc_emails        TEXT,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS resolution_note  TEXT;

CREATE TABLE IF NOT EXISTS request_workflow (
  id           SERIAL       PRIMARY KEY,
  request_id   UUID         NOT NULL,
  action       VARCHAR(60)  NOT NULL,
  actor_id     UUID,
  actor_name   VARCHAR(255),
  actor_role   VARCHAR(50),
  from_stage   VARCHAR(60),
  to_stage     VARCHAR(60),
  forwarded_to VARCHAR(60),
  note         TEXT,
  created_at   TIMESTAMPTZ  DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_req_workflow_request ON request_workflow(request_id);
CREATE INDEX IF NOT EXISTS idx_requests_stage       ON requests(current_stage);

-- ═══ 011: Document Library ════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS documents (
  id             SERIAL       PRIMARY KEY,
  title          VARCHAR(255) NOT NULL,
  description    TEXT,
  category       VARCHAR(60)  NOT NULL DEFAULT 'General',
  file_url       VARCHAR(500),
  file_name      VARCHAR(255),
  file_size      BIGINT,
  mime_type      VARCHAR(100),
  uploaded_by    UUID,
  factory_id     UUID,
  is_active      BOOLEAN      DEFAULT TRUE,
  download_count INT          DEFAULT 0,
  created_at     TIMESTAMPTZ  DEFAULT NOW(),
  updated_at     TIMESTAMPTZ  DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_documents_category ON documents(category);
CREATE INDEX IF NOT EXISTS idx_documents_factory  ON documents(factory_id);

-- ═══ 011: Employee Onboarding Requests ════════════════════════════════════════
CREATE TABLE IF NOT EXISTS employee_requests (
  id                    SERIAL       PRIMARY KEY,
  requested_by          UUID,
  factory_id            UUID,
  full_name             VARCHAR(255) NOT NULL,
  position              VARCHAR(255),
  department_name       VARCHAR(255),
  manager_name          VARCHAR(255),
  manager_email         VARCHAR(255),
  mobile_phone          VARCHAR(50),
  office_phone          VARCHAR(50),
  start_date            DATE,
  software_requirements JSONB        DEFAULT '{}',
  other_requirements    TEXT,
  status                VARCHAR(50)  DEFAULT 'Pending',
  assigned_to           UUID,
  it_notes              TEXT,
  completed_at          TIMESTAMPTZ,
  created_at            TIMESTAMPTZ  DEFAULT NOW(),
  updated_at            TIMESTAMPTZ  DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_emp_requests_status  ON employee_requests(status);
CREATE INDEX IF NOT EXISTS idx_emp_requests_factory ON employee_requests(factory_id);

-- ═══ 012: Preventive Maintenance Schedules ════════════════════════════════════
CREATE TABLE IF NOT EXISTS maintenance_schedules (
  id             SERIAL       PRIMARY KEY,
  asset_id       UUID,
  title          VARCHAR(255) NOT NULL,
  description    TEXT,
  frequency_days INT          NOT NULL DEFAULT 30,
  last_run_date  DATE,
  next_run_date  DATE,
  is_active      BOOLEAN      DEFAULT TRUE,
  factory_id     UUID,
  created_by     UUID,
  created_at     TIMESTAMPTZ  DEFAULT NOW(),
  updated_at     TIMESTAMPTZ  DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_maint_sched_asset   ON maintenance_schedules(asset_id);
CREATE INDEX IF NOT EXISTS idx_maint_sched_factory ON maintenance_schedules(factory_id);

-- ═══ 012: Work Orders ═════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS work_orders (
  id             SERIAL        PRIMARY KEY,
  asset_id       UUID,
  schedule_id    INT,
  title          VARCHAR(255)  NOT NULL,
  description    TEXT,
  type           VARCHAR(50)   DEFAULT 'Repair',
  priority       VARCHAR(50)   DEFAULT 'Medium',
  status         VARCHAR(50)   DEFAULT 'Pending',
  assigned_to    UUID,
  scheduled_date DATE,
  completed_date TIMESTAMPTZ,
  cost           DECIMAL(12,2) DEFAULT 0,
  parts_used     TEXT,
  resolution     TEXT,
  factory_id     UUID,
  created_by     UUID,
  created_at     TIMESTAMPTZ   DEFAULT NOW(),
  updated_at     TIMESTAMPTZ   DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wo_asset   ON work_orders(asset_id);
CREATE INDEX IF NOT EXISTS idx_wo_status  ON work_orders(status);
CREATE INDEX IF NOT EXISTS idx_wo_factory ON work_orders(factory_id);

-- ═══ 014: CMMS Upgrade — Checklists ══════════════════════════════════════════
CREATE TABLE IF NOT EXISTS maintenance_checklists (
  id          SERIAL       PRIMARY KEY,
  title       VARCHAR(255) NOT NULL,
  description TEXT,
  category    VARCHAR(100) DEFAULT 'General',
  factory_id  UUID,
  created_by  UUID,
  created_at  TIMESTAMPTZ  DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS checklist_items (
  id           SERIAL       PRIMARY KEY,
  checklist_id INT          NOT NULL,
  label        VARCHAR(255) NOT NULL,
  sort_order   INT          DEFAULT 0
);

CREATE TABLE IF NOT EXISTS checklist_executions (
  id            SERIAL       PRIMARY KEY,
  checklist_id  INT,
  work_order_id INT,
  executed_by   UUID,
  status        VARCHAR(50)  DEFAULT 'In Progress',
  results       JSONB        DEFAULT '[]',
  notes         TEXT,
  factory_id    UUID,
  executed_at   TIMESTAMPTZ  DEFAULT NOW(),
  completed_at  TIMESTAMPTZ
);

-- ═══ 014: CMMS Upgrade — Incidents ════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS incidents (
  id               SERIAL       PRIMARY KEY,
  title            VARCHAR(255) NOT NULL,
  description      TEXT,
  severity         VARCHAR(50)  DEFAULT 'Medium',
  status           VARCHAR(50)  DEFAULT 'Open',
  asset_id         UUID,
  reported_by      UUID,
  assigned_to      UUID,
  resolution       TEXT,
  root_cause       TEXT,
  downtime_minutes INT          DEFAULT 0,
  factory_id       UUID,
  created_at       TIMESTAMPTZ  DEFAULT NOW(),
  resolved_at      TIMESTAMPTZ,
  updated_at       TIMESTAMPTZ  DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_incident_factory ON incidents(factory_id);
CREATE INDEX IF NOT EXISTS idx_incident_status  ON incidents(status);

-- ═══ 014: CMMS Upgrade — Work Order Comments ══════════════════════════════════
CREATE TABLE IF NOT EXISTS wo_comments (
  id            SERIAL       PRIMARY KEY,
  work_order_id INT          NOT NULL,
  user_id       UUID,
  comment       TEXT         NOT NULL,
  created_at    TIMESTAMPTZ  DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wo_comments_wo ON wo_comments(work_order_id);

-- ═══ Safety: ensure cost/resolution columns exist on work_orders ══════════════
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS cost       DECIMAL(12,2) DEFAULT 0;
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS parts_used TEXT;
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS resolution TEXT;
