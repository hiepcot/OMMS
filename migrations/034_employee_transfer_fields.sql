-- Phase 3 people boundary: employee transfer metadata.

ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS location_id UUID REFERENCES locations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS location_name VARCHAR(255);

CREATE INDEX IF NOT EXISTS idx_employees_location
  ON employees(location_id)
  WHERE deleted_at IS NULL;
