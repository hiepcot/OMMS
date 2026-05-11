-- ─── Migration 018: Offboarding — Thêm type vào employee_requests ────────────
ALTER TABLE employee_requests
  ADD COLUMN IF NOT EXISTS type             VARCHAR(20)  DEFAULT 'onboarding', -- onboarding | offboarding
  ADD COLUMN IF NOT EXISTS offboard_email  VARCHAR(255),  -- email nhân viên cần offboard
  ADD COLUMN IF NOT EXISTS offboard_reason TEXT,          -- lý do nghỉ việc
  ADD COLUMN IF NOT EXISTS last_work_date  DATE;          -- ngày làm việc cuối cùng

CREATE INDEX IF NOT EXISTS idx_emp_requests_type ON employee_requests(type);
