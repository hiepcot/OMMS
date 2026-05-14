-- ============================================================
-- Migration 024: Assignment Consistency Constraints
-- Backfills asset assignment history from the legacy
-- assets.assigned_user_id cache and adds forward-looking
-- factory boundary constraints.
-- ============================================================

INSERT INTO employees (
  full_name, email, department_id, factory_id, status, source,
  user_id, created_at, updated_at
)
SELECT
  COALESCE(u.name, u.email),
  LOWER(u.email),
  u.department_id,
  u.factory_id,
  'Active',
  'user_asset_assignment',
  u.id,
  NOW(),
  NOW()
FROM users u
WHERE u.deleted_at IS NULL
  AND u.email IS NOT NULL
  AND u.factory_id IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM assets a
    WHERE a.assigned_user_id = u.id
      AND a.factory_id = u.factory_id
      AND a.deleted_at IS NULL
      AND COALESCE(a.is_personnel, false) = false
  )
  AND NOT EXISTS (
    SELECT 1
    FROM employees e
    WHERE e.deleted_at IS NULL
      AND e.factory_id = u.factory_id
      AND LOWER(e.email) = LOWER(u.email)
  );

UPDATE users u
SET employee_id = e.id,
    updated_at = NOW()
FROM employees e
WHERE u.employee_id IS NULL
  AND u.deleted_at IS NULL
  AND u.email IS NOT NULL
  AND e.deleted_at IS NULL
  AND e.factory_id = u.factory_id
  AND LOWER(e.email) = LOWER(u.email);

INSERT INTO asset_assignments (
  asset_id, employee_id, user_id, assigned_at, status, source,
  factory_id, notes, created_at, updated_at
)
SELECT
  a.id,
  e.id,
  u.id,
  COALESCE(a.updated_at, NOW()),
  'Active',
  'migration',
  a.factory_id,
  'Backfilled from assets.assigned_user_id',
  NOW(),
  NOW()
FROM assets a
JOIN users u ON u.id = a.assigned_user_id
JOIN employees e ON e.id = u.employee_id
WHERE a.assigned_user_id IS NOT NULL
  AND a.deleted_at IS NULL
  AND COALESCE(a.is_personnel, false) = false
  AND a.factory_id = u.factory_id
  AND e.factory_id = a.factory_id
  AND NOT EXISTS (
    SELECT 1
    FROM asset_assignments aa
    WHERE aa.asset_id = a.id
      AND aa.status = 'Active'
      AND aa.returned_at IS NULL
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_employees_code_factory_active
  ON employees(employee_code, factory_id)
  WHERE deleted_at IS NULL AND employee_code IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_assets_tag_factory_active
  ON assets(asset_tag, factory_id)
  WHERE deleted_at IS NULL AND asset_tag IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'employees_factory_id_required'
  ) THEN
    ALTER TABLE employees
      ADD CONSTRAINT employees_factory_id_required CHECK (factory_id IS NOT NULL) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'staff_roster_factory_id_required'
  ) THEN
    ALTER TABLE staff_roster
      ADD CONSTRAINT staff_roster_factory_id_required CHECK (factory_id IS NOT NULL) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'asset_assignments_factory_id_required'
  ) THEN
    ALTER TABLE asset_assignments
      ADD CONSTRAINT asset_assignments_factory_id_required CHECK (factory_id IS NOT NULL) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'license_assignments_factory_id_required'
  ) THEN
    ALTER TABLE license_assignments
      ADD CONSTRAINT license_assignments_factory_id_required CHECK (factory_id IS NOT NULL) NOT VALID;
  END IF;
END $$;
