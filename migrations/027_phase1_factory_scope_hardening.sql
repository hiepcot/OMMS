-- ============================================================
-- Migration 026: Phase 1 Factory Scope Hardening
-- Adds common factory composite indexes and cross-factory guards.
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_users_factory_status
  ON users(factory_id, status)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_employees_factory_status
  ON employees(factory_id, status)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_assets_factory_status
  ON assets(factory_id, current_status)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_assets_factory_type
  ON assets(factory_id, item_type)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_requests_factory_status_stage
  ON requests(factory_id, status, current_stage);

CREATE INDEX IF NOT EXISTS idx_employee_requests_factory_type_status
  ON employee_requests(factory_id, type, status);

CREATE INDEX IF NOT EXISTS idx_asset_assignments_factory_status
  ON asset_assignments(factory_id, status)
  WHERE returned_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_license_assignments_factory_status
  ON license_assignments(factory_id, status)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_stock_transactions_item_date
  ON stock_transactions(item_id, transaction_date DESC);

CREATE OR REPLACE FUNCTION enforce_asset_assignment_factory()
RETURNS trigger AS $$
DECLARE
  asset_factory UUID;
  employee_factory UUID;
  user_factory UUID;
BEGIN
  SELECT factory_id INTO asset_factory FROM assets WHERE id = NEW.asset_id;

  IF NEW.factory_id IS NULL THEN
    NEW.factory_id := asset_factory;
  END IF;

  IF asset_factory IS NOT NULL AND NEW.factory_id IS DISTINCT FROM asset_factory THEN
    RAISE EXCEPTION 'asset assignment factory mismatch: assignment %, asset %', NEW.factory_id, asset_factory;
  END IF;

  IF NEW.employee_id IS NOT NULL THEN
    SELECT factory_id INTO employee_factory FROM employees WHERE id = NEW.employee_id;
    IF employee_factory IS NOT NULL AND NEW.factory_id IS DISTINCT FROM employee_factory THEN
      RAISE EXCEPTION 'asset assignment employee factory mismatch: assignment %, employee %', NEW.factory_id, employee_factory;
    END IF;
  END IF;

  IF NEW.user_id IS NOT NULL THEN
    SELECT factory_id INTO user_factory FROM users WHERE id = NEW.user_id;
    IF user_factory IS NOT NULL AND NEW.factory_id IS DISTINCT FROM user_factory THEN
      RAISE EXCEPTION 'asset assignment user factory mismatch: assignment %, user %', NEW.factory_id, user_factory;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_asset_assignment_factory ON asset_assignments;
CREATE TRIGGER trg_asset_assignment_factory
BEFORE INSERT OR UPDATE ON asset_assignments
FOR EACH ROW
EXECUTE FUNCTION enforce_asset_assignment_factory();

CREATE OR REPLACE FUNCTION enforce_license_assignment_factory()
RETURNS trigger AS $$
DECLARE
  license_factory UUID;
  employee_factory UUID;
  user_factory UUID;
BEGIN
  SELECT factory_id INTO license_factory FROM assets WHERE id = NEW.license_id;

  IF NEW.factory_id IS NULL THEN
    NEW.factory_id := license_factory;
  END IF;

  IF license_factory IS NOT NULL AND NEW.factory_id IS DISTINCT FROM license_factory THEN
    RAISE EXCEPTION 'license assignment factory mismatch: assignment %, license %', NEW.factory_id, license_factory;
  END IF;

  IF NEW.employee_id IS NOT NULL THEN
    SELECT factory_id INTO employee_factory FROM employees WHERE id = NEW.employee_id;
    IF employee_factory IS NOT NULL AND NEW.factory_id IS DISTINCT FROM employee_factory THEN
      RAISE EXCEPTION 'license assignment employee factory mismatch: assignment %, employee %', NEW.factory_id, employee_factory;
    END IF;
  END IF;

  IF NEW.user_id IS NOT NULL THEN
    SELECT factory_id INTO user_factory FROM users WHERE id = NEW.user_id;
    IF user_factory IS NOT NULL AND NEW.factory_id IS DISTINCT FROM user_factory THEN
      RAISE EXCEPTION 'license assignment user factory mismatch: assignment %, user %', NEW.factory_id, user_factory;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_license_assignment_factory ON license_assignments;
CREATE TRIGGER trg_license_assignment_factory
BEFORE INSERT OR UPDATE ON license_assignments
FOR EACH ROW
EXECUTE FUNCTION enforce_license_assignment_factory();
