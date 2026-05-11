-- ─── Migration 013: Fix Department Approver Column Type ───────────────────────
-- BUG FIX: Migration 010 incorrectly added superuser_id as INT but users.id is UUID
-- This migration drops the wrong INT column and re-creates it as UUID

-- Step 1: Drop existing wrong-typed column if it exists (INT type)
DO $$
BEGIN
  -- Check if superuser_id column exists and is of type integer
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'departments'
      AND column_name = 'superuser_id'
      AND data_type = 'integer'
  ) THEN
    ALTER TABLE departments DROP COLUMN superuser_id;
    RAISE NOTICE 'Dropped integer superuser_id column from departments';
  END IF;
END $$;

-- Step 2: Add superuser_id as UUID (correct type to match users.id)
ALTER TABLE departments
  ADD COLUMN IF NOT EXISTS superuser_id UUID REFERENCES users(id) ON DELETE SET NULL;

-- Step 3: Add superuser_email if not exists
ALTER TABLE departments
  ADD COLUMN IF NOT EXISTS superuser_email VARCHAR(255);

-- Step 4: Index for performance
CREATE INDEX IF NOT EXISTS idx_departments_superuser ON departments(superuser_id);

-- Verification
SELECT 
  column_name,
  data_type,
  is_nullable
FROM information_schema.columns
WHERE table_name = 'departments'
  AND column_name IN ('superuser_id', 'superuser_email')
ORDER BY column_name;
