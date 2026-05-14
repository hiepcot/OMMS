-- Migration 030: Phase 2 normalized fixed-asset fields

ALTER TABLE assets ADD COLUMN IF NOT EXISTS serial_number VARCHAR(120);
ALTER TABLE assets ADD COLUMN IF NOT EXISTS model VARCHAR(160);
ALTER TABLE assets ADD COLUMN IF NOT EXISTS purchase_date DATE;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS lifecycle_status VARCHAR(30);
ALTER TABLE assets ADD COLUMN IF NOT EXISTS depreciation_method VARCHAR(30) DEFAULT 'straight_line';

ALTER TABLE assets DROP CONSTRAINT IF EXISTS assets_lifecycle_status_check;
ALTER TABLE assets ADD CONSTRAINT assets_lifecycle_status_check
  CHECK (lifecycle_status IS NULL OR lifecycle_status IN ('available','assigned','repair','retired','disposed','lost'));

UPDATE assets
SET
  serial_number = COALESCE(serial_number, NULLIF(details->>'serial_number', ''), NULLIF(details->>'imei', '')),
  model = COALESCE(model, NULLIF(details->>'model', '')),
  purchase_date = COALESCE(purchase_date, start_using_date),
  lifecycle_status = COALESCE(
    lifecycle_status,
    CASE
      WHEN current_status = 'Active' AND assigned_user_id IS NOT NULL THEN 'assigned'
      WHEN current_status IN ('Active', 'In Storage') THEN 'available'
      WHEN current_status = 'Maintenance' THEN 'repair'
      WHEN current_status = 'Lost' THEN 'lost'
      WHEN current_status = 'Wait Scrap' THEN 'retired'
      WHEN current_status = 'Decommissioned' THEN 'disposed'
      ELSE NULL
    END
  )
WHERE item_type = 'asset';

CREATE INDEX IF NOT EXISTS idx_assets_factory_lifecycle
  ON assets(factory_id, lifecycle_status)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_assets_serial_number
  ON assets(serial_number)
  WHERE deleted_at IS NULL AND serial_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_assets_model
  ON assets(model)
  WHERE deleted_at IS NULL AND model IS NOT NULL;
