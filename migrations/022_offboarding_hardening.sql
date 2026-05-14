-- ============================================================
-- Migration 021: Offboarding Hardening
-- Thêm FK cross-reference để offboarding dùng ID thay email string.
-- ============================================================

-- 1. Thêm user_id (UUID) và personnel_asset_id (UUID) vào staff_roster
--    users.id và assets.id đều là UUID (từ initial schema)
ALTER TABLE staff_roster
  ADD COLUMN IF NOT EXISTS user_id            UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS personnel_asset_id UUID REFERENCES assets(id) ON DELETE SET NULL;

-- 2. Thêm roster_id vào employee_requests
--    staff_roster.id là SERIAL INTEGER
ALTER TABLE employee_requests
  ADD COLUMN IF NOT EXISTS roster_id INTEGER REFERENCES staff_roster(id) ON DELETE SET NULL;

-- 3. Index hỗ trợ case-insensitive email lookup trên staff_roster
DROP INDEX IF EXISTS idx_staff_roster_email;
CREATE INDEX IF NOT EXISTS idx_staff_roster_email_ci
  ON staff_roster(LOWER(email)) WHERE deleted_at IS NULL;

-- 4. Backfill user_id trên staff_roster từ users.email
UPDATE staff_roster sr
SET user_id = u.id
FROM users u
WHERE LOWER(u.email) = LOWER(sr.email)
  AND u.deleted_at IS NULL
  AND sr.deleted_at IS NULL
  AND sr.user_id IS NULL;

-- 5. Backfill personnel_asset_id trên staff_roster từ assets.employee_email
UPDATE staff_roster sr
SET personnel_asset_id = a.id
FROM assets a
WHERE LOWER(a.employee_email) = LOWER(sr.email)
  AND a.is_personnel = TRUE
  AND a.deleted_at IS NULL
  AND sr.deleted_at IS NULL
  AND sr.personnel_asset_id IS NULL;

-- 6. Backfill roster_id trên employee_requests (offboarding đã completed)
UPDATE employee_requests er
SET roster_id = sr.id
FROM staff_roster sr
WHERE er.type = 'offboarding'
  AND er.offboard_email IS NOT NULL
  AND LOWER(er.offboard_email) = LOWER(sr.email)
  AND er.roster_id IS NULL;

-- 7. Index cho FK lookups
CREATE INDEX IF NOT EXISTS idx_staff_roster_user_id  ON staff_roster(user_id)            WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_staff_roster_asset_id ON staff_roster(personnel_asset_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_emp_requests_roster   ON employee_requests(roster_id);
