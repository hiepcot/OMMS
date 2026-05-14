-- ============================================================
-- Migration 022: People and Assignment Boundaries
-- Separates employees, asset assignment, and license assignment
-- while preserving current assets/staff_roster compatibility.
-- ============================================================

CREATE TABLE IF NOT EXISTS employees (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_code   VARCHAR(80),
  full_name       VARCHAR(255) NOT NULL,
  email           VARCHAR(255),
  phone           VARCHAR(50),
  position        VARCHAR(255),
  department_id   UUID REFERENCES departments(id) ON DELETE SET NULL,
  department_name VARCHAR(255),
  factory_id      UUID REFERENCES factories(id) ON DELETE SET NULL,
  start_date      DATE,
  end_date        DATE,
  status          VARCHAR(50) DEFAULT 'Active',
  source          VARCHAR(50) DEFAULT 'manual',
  onboarding_id   INTEGER,
  user_id         UUID REFERENCES users(id) ON DELETE SET NULL,
  created_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW(),
  deleted_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_employees_factory ON employees(factory_id);
CREATE INDEX IF NOT EXISTS idx_employees_status ON employees(status);
CREATE INDEX IF NOT EXISTS idx_employees_email_ci ON employees(LOWER(email)) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_employees_email_factory_active
  ON employees(LOWER(email), factory_id) WHERE deleted_at IS NULL AND email IS NOT NULL;

ALTER TABLE staff_roster
  ADD COLUMN IF NOT EXISTS employee_id UUID REFERENCES employees(id) ON DELETE SET NULL;

ALTER TABLE employee_requests
  ADD COLUMN IF NOT EXISTS employee_id UUID REFERENCES employees(id) ON DELETE SET NULL;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS employee_id UUID REFERENCES employees(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_staff_roster_employee_id ON staff_roster(employee_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_emp_requests_employee_id ON employee_requests(employee_id);
CREATE INDEX IF NOT EXISTS idx_users_employee_id ON users(employee_id) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS asset_assignments (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  asset_id      UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  employee_id   UUID REFERENCES employees(id) ON DELETE SET NULL,
  user_id       UUID REFERENCES users(id) ON DELETE SET NULL,
  assigned_at   TIMESTAMPTZ DEFAULT NOW(),
  returned_at   TIMESTAMPTZ,
  status        VARCHAR(50) DEFAULT 'Active',
  source        VARCHAR(50) DEFAULT 'manual',
  onboarding_id INTEGER,
  assigned_by   UUID REFERENCES users(id) ON DELETE SET NULL,
  factory_id    UUID REFERENCES factories(id) ON DELETE SET NULL,
  notes         TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_asset_assignments_asset ON asset_assignments(asset_id);
CREATE INDEX IF NOT EXISTS idx_asset_assignments_employee ON asset_assignments(employee_id);
CREATE INDEX IF NOT EXISTS idx_asset_assignments_factory ON asset_assignments(factory_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_asset_assignments_one_active
  ON asset_assignments(asset_id) WHERE status = 'Active' AND returned_at IS NULL;

CREATE TABLE IF NOT EXISTS license_assignments (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  license_id    UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  employee_id   UUID REFERENCES employees(id) ON DELETE SET NULL,
  user_id       UUID REFERENCES users(id) ON DELETE SET NULL,
  software_name VARCHAR(255),
  assigned_at   TIMESTAMPTZ DEFAULT NOW(),
  revoked_at    TIMESTAMPTZ,
  status        VARCHAR(50) DEFAULT 'Active',
  source        VARCHAR(50) DEFAULT 'manual',
  onboarding_id INTEGER,
  assigned_by   UUID REFERENCES users(id) ON DELETE SET NULL,
  factory_id    UUID REFERENCES factories(id) ON DELETE SET NULL,
  metadata      JSONB DEFAULT '{}',
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_license_assignments_license ON license_assignments(license_id);
CREATE INDEX IF NOT EXISTS idx_license_assignments_employee ON license_assignments(employee_id);
CREATE INDEX IF NOT EXISTS idx_license_assignments_factory ON license_assignments(factory_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_license_assignments_one_active
  ON license_assignments(license_id, employee_id)
  WHERE status = 'Active' AND revoked_at IS NULL AND employee_id IS NOT NULL;

-- Backfill employees from active staff roster rows.
INSERT INTO employees (
  full_name, email, position, department_name, factory_id,
  start_date, end_date, status, source, onboarding_id, user_id, created_by, created_at, updated_at
)
SELECT
  sr.full_name, sr.email, sr.position, sr.department_name, sr.factory_id,
  sr.start_date, sr.end_date, COALESCE(sr.status, 'Active'), sr.source, sr.onboarding_id,
  sr.user_id, sr.created_by, COALESCE(sr.created_at, NOW()), COALESCE(sr.updated_at, NOW())
FROM staff_roster sr
WHERE sr.deleted_at IS NULL
  AND sr.email IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM employees e
    WHERE e.deleted_at IS NULL
      AND sr.email IS NOT NULL
      AND LOWER(e.email) = LOWER(sr.email)
      AND e.factory_id = sr.factory_id
  );

UPDATE staff_roster sr
SET employee_id = e.id
FROM employees e
WHERE sr.employee_id IS NULL
  AND sr.email IS NOT NULL
  AND LOWER(sr.email) = LOWER(e.email)
  AND sr.factory_id = e.factory_id
  AND sr.deleted_at IS NULL
  AND e.deleted_at IS NULL;

UPDATE employee_requests er
SET employee_id = e.id
FROM employees e
WHERE er.employee_id IS NULL
  AND er.email IS NOT NULL
  AND LOWER(er.email) = LOWER(e.email)
  AND er.factory_id = e.factory_id
  AND e.deleted_at IS NULL;

UPDATE users u
SET employee_id = e.id
FROM employees e
WHERE u.employee_id IS NULL
  AND u.email IS NOT NULL
  AND LOWER(u.email) = LOWER(e.email)
  AND u.factory_id = e.factory_id
  AND u.deleted_at IS NULL
  AND e.deleted_at IS NULL;

INSERT INTO asset_categories (name, icon, default_eol_years)
VALUES ('Software License', 'description', 0)
ON CONFLICT (name) DO NOTHING;

INSERT INTO assets (
  asset_tag, name, category_id, factory_id,
  total_seats, quantity_assigned, current_status, item_type,
  notes, created_at, updated_at
)
SELECT
  'LIC-O365-' || LEFT(sr.factory_id::text, 4),
  'Office 365',
  (SELECT id FROM asset_categories WHERE name = 'Software License' LIMIT 1),
  sr.factory_id,
  COUNT(sr.id),
  0,
  'Active',
  'asset',
  'Backfilled from staff roster',
  NOW(),
  NOW()
FROM staff_roster sr
WHERE sr.deleted_at IS NULL
  AND sr.status = 'Active'
  AND sr.email IS NOT NULL
  AND sr.factory_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM assets a
    JOIN asset_categories ac ON ac.id = a.category_id
    WHERE a.factory_id = sr.factory_id
      AND a.deleted_at IS NULL
      AND a.name ILIKE 'Office 365'
      AND ac.name ILIKE '%license%'
  )
GROUP BY sr.factory_id;

INSERT INTO license_assignments (
  license_id, employee_id, user_id, software_name,
  assigned_at, status, source, onboarding_id, factory_id, metadata,
  created_at, updated_at
)
SELECT
  a.id,
  e.id,
  e.user_id,
  'Office 365',
  NOW(),
  'Active',
  'migration',
  e.onboarding_id,
  e.factory_id,
  jsonb_build_object('backfill', true, 'email', e.email),
  NOW(),
  NOW()
FROM employees e
JOIN assets a ON a.factory_id = e.factory_id
JOIN asset_categories ac ON ac.id = a.category_id
WHERE e.deleted_at IS NULL
  AND e.status = 'Active'
  AND e.email IS NOT NULL
  AND a.deleted_at IS NULL
  AND a.name ILIKE 'Office 365'
  AND ac.name ILIKE '%license%'
  AND NOT EXISTS (
    SELECT 1 FROM license_assignments la
    WHERE la.license_id = a.id
      AND la.employee_id = e.id
      AND la.status = 'Active'
      AND la.revoked_at IS NULL
  );

UPDATE assets a
SET quantity_assigned = x.assigned_count,
    total_seats = GREATEST(COALESCE(a.total_seats, 0), x.assigned_count),
    updated_at = NOW()
FROM (
  SELECT license_id, COUNT(*)::INTEGER AS assigned_count
  FROM license_assignments
  WHERE status = 'Active' AND revoked_at IS NULL
  GROUP BY license_id
) x
WHERE a.id = x.license_id;
