-- ─── Migration 010: Request Workflow Engine ─────────────────────────────────
-- Adds department approver assignment, multi-stage workflow, and audit trail

-- 1. Add approver (SuperUser) assignment to departments
ALTER TABLE departments
  ADD COLUMN IF NOT EXISTS superuser_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS superuser_email VARCHAR(255);

-- 2. Extend requests table with workflow fields
ALTER TABLE requests
  ADD COLUMN IF NOT EXISTS department_id     UUID REFERENCES departments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS current_stage     VARCHAR(60)  DEFAULT 'pending_approval',
  ADD COLUMN IF NOT EXISTS forwarded_to      VARCHAR(60),   -- 'IT' | 'Maintenance' | 'Admin' | 'SuperUser' | 'External'
  ADD COLUMN IF NOT EXISTS forwarded_to_user UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cc_emails         TEXT,          -- JSON array of CC emails
  ADD COLUMN IF NOT EXISTS rejection_reason  TEXT,
  ADD COLUMN IF NOT EXISTS resolution_note   TEXT;

-- Workflow stages reference:
--   pending_approval   → waiting for dept SuperUser/Approver
--   approved           → approved by dept approver, may be routed further
--   forwarded_it       → forwarded to IT team
--   forwarded_maint    → forwarded to Maintenance team
--   forwarded_admin    → forwarded to Admin team
--   resolved           → completed
--   rejected           → rejected with reason

-- 3. Create request_workflow audit table (full history)
CREATE TABLE IF NOT EXISTS request_workflow (
  id            SERIAL       PRIMARY KEY,
  request_id    UUID         NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  action        VARCHAR(60)  NOT NULL,   -- 'submitted' | 'approved' | 'rejected' | 'forwarded' | 'resolved' | 'commented'
  actor_id      UUID         REFERENCES users(id) ON DELETE SET NULL,
  actor_name    VARCHAR(255),
  actor_role    VARCHAR(50),
  from_stage    VARCHAR(60),
  to_stage      VARCHAR(60),
  forwarded_to  VARCHAR(60),
  note          TEXT,
  created_at    TIMESTAMPTZ  DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_req_workflow_request ON request_workflow(request_id);
CREATE INDEX IF NOT EXISTS idx_requests_stage       ON requests(current_stage);
CREATE INDEX IF NOT EXISTS idx_requests_dept        ON requests(department_id);
