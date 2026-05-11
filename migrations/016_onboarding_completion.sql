-- ─── Migration 016: Onboarding Completion — IT Provisioning Fields ────────────
-- Thêm thông tin IT nhập khi hoàn thành onboarding:
--   email            : email được cấp cho nhân viên mới
--   provisioned_software : danh sách phần mềm đã cài thực tế (JSON array)
--   system_user_id   : FK tới users.id (UUID) sau khi tạo tài khoản
--   o365_license_id  : FK tới assets.id (UUID) sau khi tạo license O365

ALTER TABLE employee_requests
  ADD COLUMN IF NOT EXISTS email                VARCHAR(255),
  ADD COLUMN IF NOT EXISTS provisioned_software JSONB   DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS system_user_id       UUID,
  ADD COLUMN IF NOT EXISTS o365_license_id      UUID;

-- Index để tìm nhanh theo email
CREATE INDEX IF NOT EXISTS idx_emp_requests_email ON employee_requests(email);
