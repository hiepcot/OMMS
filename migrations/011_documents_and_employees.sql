-- ─── Migration 011: Document Library + Employee Onboarding Requests ─────────

-- 1. Document Library table
CREATE TABLE IF NOT EXISTS documents (
  id            SERIAL       PRIMARY KEY,
  title         VARCHAR(255) NOT NULL,
  description   TEXT,
  category      VARCHAR(60)  NOT NULL DEFAULT 'General',  -- 'IT' | 'HR' | 'Finance' | 'Admin' | 'Training' | 'General'
  file_url      VARCHAR(500),
  file_name     VARCHAR(255),
  file_size     BIGINT,
  mime_type     VARCHAR(100),
  uploaded_by   UUID         REFERENCES users(id) ON DELETE SET NULL,
  factory_id    UUID         REFERENCES factories(id) ON DELETE CASCADE,
  is_active     BOOLEAN      DEFAULT TRUE,
  download_count INT         DEFAULT 0,
  created_at    TIMESTAMPTZ  DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_documents_category   ON documents(category);
CREATE INDEX IF NOT EXISTS idx_documents_factory    ON documents(factory_id);

-- 2. Employee Onboarding Request table
CREATE TABLE IF NOT EXISTS employee_requests (
  id                   SERIAL       PRIMARY KEY,
  -- Requester info
  requested_by         UUID         REFERENCES users(id) ON DELETE SET NULL,
  factory_id           UUID         REFERENCES factories(id) ON DELETE CASCADE,
  -- New employee info
  full_name            VARCHAR(255) NOT NULL,
  position             VARCHAR(255),
  department_name      VARCHAR(255),
  manager_name         VARCHAR(255),
  manager_email        VARCHAR(255),
  mobile_phone         VARCHAR(50),
  office_phone         VARCHAR(50),
  start_date           DATE,
  -- Software requirements (JSON)
  software_requirements JSONB       DEFAULT '{}',
  -- office365, sap, other_software text
  other_requirements   TEXT,
  -- Workflow
  status               VARCHAR(50)  DEFAULT 'Pending',   -- Pending | In Progress | Completed | Rejected
  assigned_to          UUID         REFERENCES users(id) ON DELETE SET NULL,
  it_notes             TEXT,
  completed_at         TIMESTAMPTZ,
  created_at           TIMESTAMPTZ  DEFAULT NOW(),
  updated_at           TIMESTAMPTZ  DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_emp_requests_status  ON employee_requests(status);
CREATE INDEX IF NOT EXISTS idx_emp_requests_factory ON employee_requests(factory_id);
