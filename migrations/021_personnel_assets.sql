-- =====================================================================
-- Migration 021: Personnel Asset Management
-- Nhân viên được quản lý như 1 loại tài sản trong bảng assets
-- =====================================================================

-- 1. Thêm cột đặc thù cho Personnel Assets vào bảng assets
ALTER TABLE assets ADD COLUMN IF NOT EXISTS is_personnel      BOOLEAN DEFAULT FALSE;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS employee_email    TEXT;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS employee_phone    TEXT;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS employee_position TEXT;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS employee_start_date DATE;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS employee_end_date   DATE;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS termination_reason  TEXT;

-- 2. Thêm cột quantity_assigned cho License Pool tracking
ALTER TABLE assets ADD COLUMN IF NOT EXISTS quantity_assigned INTEGER DEFAULT 0;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS total_seats       INTEGER DEFAULT 0;

-- 3. Mở rộng trạng thái current_status để thêm Terminated và Inactive
ALTER TABLE assets DROP CONSTRAINT IF EXISTS assets_current_status_check;
ALTER TABLE assets ADD CONSTRAINT assets_current_status_check
  CHECK (current_status IN (
    'Active', 'In Storage', 'Maintenance',
    'Wait Scrap', 'Decommissioned', 'Lost',
    'Inactive', 'Terminated'
  ));

-- 4. Tạo category "Nhân viên" cho mỗi factory (nếu chưa có)
-- (category_id sẽ được insert bởi seed hoặc app khi cần)
INSERT INTO asset_categories (name, icon, default_eol_years)
VALUES ('Nhân viên', 'badge', 0)
ON CONFLICT (name) DO NOTHING;

-- 5. Index hỗ trợ query nhanh
CREATE INDEX IF NOT EXISTS idx_assets_is_personnel    ON assets(is_personnel) WHERE is_personnel = TRUE;
CREATE INDEX IF NOT EXISTS idx_assets_employee_email  ON assets(employee_email);
CREATE INDEX IF NOT EXISTS idx_assets_terminated      ON assets(current_status) WHERE current_status = 'Terminated';

-- 6. Migrate dữ liệu từ staff_roster → assets (nếu bảng tồn tại)
DO $$
DECLARE
  personnel_cat_id UUID;
BEGIN
  -- Lấy id của category Nhân viên
  SELECT id INTO personnel_cat_id FROM asset_categories WHERE name = 'Nhân viên' LIMIT 1;

  IF personnel_cat_id IS NULL THEN
    RAISE NOTICE 'Category "Nhân viên" not found, skipping staff_roster migration';
    RETURN;
  END IF;

  -- Chỉ migrate nếu bảng staff_roster tồn tại
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'staff_roster') THEN
    INSERT INTO assets (
      name, category_id, is_personnel,
      employee_email, employee_phone, employee_position,
      employee_start_date, employee_end_date,
      current_status, factory_id,
      department_id,
      notes,
      created_at
    )
    SELECT
      sr.full_name,
      personnel_cat_id,
      TRUE,
      sr.email,
      COALESCE(sr.mobile_phone, sr.office_phone),
      sr.position,
      sr.start_date,
      sr.end_date,
      CASE
        WHEN sr.status = 'Terminated' THEN 'Terminated'
        WHEN sr.status = 'Inactive'   THEN 'Inactive'
        ELSE 'Active'
      END,
      sr.factory_id,
      (SELECT d.id FROM departments d
       WHERE d.name ILIKE sr.department_name AND d.factory_id = sr.factory_id LIMIT 1),
      sr.notes,
      sr.created_at
    FROM staff_roster sr
    WHERE sr.deleted_at IS NULL
      -- Tránh duplicate nếu chạy lại migration
      AND NOT EXISTS (
        SELECT 1 FROM assets a
        WHERE a.is_personnel = TRUE
          AND a.employee_email = sr.email
          AND a.factory_id = sr.factory_id
      );

    RAISE NOTICE 'staff_roster migration completed';
  ELSE
    RAISE NOTICE 'staff_roster table not found, skipping migration';
  END IF;
END $$;
