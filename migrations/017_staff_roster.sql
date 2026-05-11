-- ─── Migration 017: Staff Roster — Danh sách nhân sự theo dõi license ────────
-- Đây là bảng tracking nhân sự để tính toán số lượng license cần mua.
-- KHÔNG phải tài khoản đăng nhập hệ thống.
-- Mỗi record active với email = 1 license MS Office 365.

CREATE TABLE IF NOT EXISTS staff_roster (
  id              SERIAL        PRIMARY KEY,
  full_name       VARCHAR(255)  NOT NULL,
  email           VARCHAR(255),
  department_name VARCHAR(255),
  position        VARCHAR(255),
  start_date      DATE,
  end_date        DATE,                          -- ngày nghỉ việc (offboard)
  status          VARCHAR(50)   DEFAULT 'Active', -- Active | Inactive
  source          VARCHAR(50)   DEFAULT 'manual', -- manual | onboarding | import
  onboarding_id   INT,                            -- link tới employee_requests.id
  factory_id      UUID,
  notes           TEXT,
  created_by      UUID,
  created_at      TIMESTAMPTZ   DEFAULT NOW(),
  updated_at      TIMESTAMPTZ   DEFAULT NOW(),
  deleted_at      TIMESTAMPTZ                     -- soft delete (offboard)
);

CREATE INDEX IF NOT EXISTS idx_staff_roster_status   ON staff_roster(status);
CREATE INDEX IF NOT EXISTS idx_staff_roster_factory  ON staff_roster(factory_id);
CREATE INDEX IF NOT EXISTS idx_staff_roster_email    ON staff_roster(email);
CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_roster_email_factory
  ON staff_roster(email, factory_id) WHERE deleted_at IS NULL AND email IS NOT NULL;
