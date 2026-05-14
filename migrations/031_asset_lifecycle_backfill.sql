-- Migration 031: Backfill lifecycle status for terminal personnel/asset rows

UPDATE assets
SET lifecycle_status = 'disposed'
WHERE current_status IN ('Terminated', 'Decommissioned')
  AND lifecycle_status IS NULL;
