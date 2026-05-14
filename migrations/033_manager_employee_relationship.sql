-- Phase 3 people boundary: keep manager relationships by employee id.

ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS manager_employee_id UUID REFERENCES employees(id) ON DELETE SET NULL;

ALTER TABLE employee_requests
  ADD COLUMN IF NOT EXISTS manager_employee_id UUID REFERENCES employees(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_employees_manager_employee
  ON employees(manager_employee_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_employee_requests_manager_employee
  ON employee_requests(manager_employee_id);

UPDATE employee_requests er
SET manager_employee_id = manager.id
FROM employees manager
WHERE er.manager_employee_id IS NULL
  AND er.manager_email IS NOT NULL
  AND manager.factory_id = er.factory_id
  AND LOWER(manager.email) = LOWER(er.manager_email)
  AND manager.deleted_at IS NULL;

UPDATE employees e
SET manager_employee_id = er.manager_employee_id
FROM employee_requests er
WHERE e.manager_employee_id IS NULL
  AND er.manager_employee_id IS NOT NULL
  AND e.onboarding_id = er.id
  AND e.factory_id = er.factory_id
  AND e.deleted_at IS NULL;
