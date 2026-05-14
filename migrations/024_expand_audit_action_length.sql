-- Expand audit_logs.action to support workflow-specific audit event names.
ALTER TABLE audit_logs
  ALTER COLUMN action TYPE VARCHAR(100);
