-- Migration 035: Phase 4 license compliance normalization.

CREATE TABLE IF NOT EXISTS software (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  factory_id  UUID REFERENCES factories(id) ON DELETE SET NULL,
  name        VARCHAR(255) NOT NULL,
  vendor      VARCHAR(255),
  version     VARCHAR(120),
  category    VARCHAR(120),
  status      VARCHAR(50) DEFAULT 'Active'
    CHECK (status IN ('Active', 'Inactive', 'Deprecated')),
  metadata    JSONB DEFAULT '{}',
  created_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW(),
  deleted_at  TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_software_identity_factory_active
  ON software(factory_id, LOWER(name), COALESCE(LOWER(vendor), ''), COALESCE(LOWER(version), ''))
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_software_factory_status
  ON software(factory_id, status)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS license_entitlements (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  software_id        UUID NOT NULL REFERENCES software(id) ON DELETE CASCADE,
  factory_id         UUID REFERENCES factories(id) ON DELETE SET NULL,
  source_asset_id    UUID REFERENCES assets(id) ON DELETE SET NULL,
  entitlement_code   VARCHAR(120),
  purchase_date      DATE,
  seats_purchased    INTEGER NOT NULL DEFAULT 1 CHECK (seats_purchased >= 0),
  expiry_date        DATE,
  contract_number    VARCHAR(120),
  vendor             VARCHAR(255),
  cost               NUMERIC(14,2) DEFAULT 0,
  currency           VARCHAR(10) DEFAULT 'USD',
  status             VARCHAR(50) DEFAULT 'Active'
    CHECK (status IN ('Active', 'Expired', 'Pending', 'Cancelled')),
  notes              TEXT,
  metadata           JSONB DEFAULT '{}',
  created_by         UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at         TIMESTAMPTZ DEFAULT NOW(),
  updated_at         TIMESTAMPTZ DEFAULT NOW(),
  deleted_at         TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_license_entitlements_software
  ON license_entitlements(software_id);

CREATE INDEX IF NOT EXISTS idx_license_entitlements_factory_status
  ON license_entitlements(factory_id, status)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_license_entitlements_expiry
  ON license_entitlements(expiry_date)
  WHERE deleted_at IS NULL;

ALTER TABLE license_assignments
  ADD COLUMN IF NOT EXISTS entitlement_id UUID REFERENCES license_entitlements(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS software_id UUID REFERENCES software(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_license_assignments_entitlement
  ON license_assignments(entitlement_id);

CREATE INDEX IF NOT EXISTS idx_license_assignments_software
  ON license_assignments(software_id);

WITH license_assets AS (
  SELECT
    a.*,
    COALESCE(NULLIF(a.details->>'vendor', ''), NULLIF(a.details->>'publisher', '')) AS software_vendor,
    NULLIF(a.details->>'version', '') AS software_version,
    COALESCE(NULLIF(a.details->>'category', ''), 'Software') AS software_category
  FROM assets a
  JOIN asset_categories ac ON ac.id = a.category_id
  WHERE a.deleted_at IS NULL
    AND (
      ac.name ILIKE '%license%'
      OR ac.name ILIKE '%software%'
      OR ac.name ILIKE '%phần mềm%'
    )
)
INSERT INTO software (
  factory_id, name, vendor, version, category, status, metadata, created_at, updated_at
)
SELECT DISTINCT
  la.factory_id,
  la.name,
  la.software_vendor,
  la.software_version,
  la.software_category,
  CASE WHEN la.current_status IN ('Inactive', 'Deprecated') THEN la.current_status ELSE 'Active' END,
  jsonb_build_object('backfilled_from_assets', true),
  NOW(),
  NOW()
FROM license_assets la
WHERE la.name IS NOT NULL
ON CONFLICT DO NOTHING;

WITH license_assets AS (
  SELECT
    a.*,
    COALESCE(NULLIF(a.details->>'vendor', ''), NULLIF(a.details->>'publisher', '')) AS software_vendor,
    NULLIF(a.details->>'version', '') AS software_version
  FROM assets a
  JOIN asset_categories ac ON ac.id = a.category_id
  WHERE a.deleted_at IS NULL
    AND (
      ac.name ILIKE '%license%'
      OR ac.name ILIKE '%software%'
      OR ac.name ILIKE '%phần mềm%'
    )
),
matched AS (
  SELECT
    la.*,
    s.id AS software_id
  FROM license_assets la
  JOIN software s
    ON s.factory_id IS NOT DISTINCT FROM la.factory_id
   AND LOWER(s.name) = LOWER(la.name)
   AND COALESCE(LOWER(s.vendor), '') = COALESCE(LOWER(la.software_vendor), '')
   AND COALESCE(LOWER(s.version), '') = COALESCE(LOWER(la.software_version), '')
   AND s.deleted_at IS NULL
)
INSERT INTO license_entitlements (
  software_id, factory_id, source_asset_id, entitlement_code,
  purchase_date, seats_purchased, expiry_date, contract_number,
  vendor, cost, status, notes, metadata, created_at, updated_at
)
SELECT
  m.software_id,
  m.factory_id,
  m.id,
  m.asset_tag,
  m.purchase_date,
  GREATEST(COALESCE(m.total_seats, 0), COALESCE(m.quantity_assigned, 0), 1),
  m.warranty_expires,
  NULLIF(m.details->>'contract_number', ''),
  m.software_vendor,
  COALESCE(m.purchase_cost, 0),
  CASE
    WHEN m.current_status IN ('Expired', 'Pending') THEN m.current_status
    WHEN m.warranty_expires IS NOT NULL AND m.warranty_expires < CURRENT_DATE THEN 'Expired'
    ELSE 'Active'
  END,
  m.notes,
  jsonb_build_object('backfilled_from_asset_id', m.id),
  NOW(),
  NOW()
FROM matched m
WHERE NOT EXISTS (
  SELECT 1
  FROM license_entitlements le
  WHERE le.source_asset_id = m.id
    AND le.deleted_at IS NULL
);

UPDATE license_assignments la
SET entitlement_id = le.id,
    software_id = le.software_id,
    updated_at = NOW()
FROM license_entitlements le
WHERE la.entitlement_id IS NULL
  AND la.license_id = le.source_asset_id
  AND (
    la.employee_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM employees e
      WHERE e.id = la.employee_id
        AND e.factory_id IS NOT DISTINCT FROM la.factory_id
    )
  )
  AND (
    la.user_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM users u
      WHERE u.id = la.user_id
        AND u.factory_id IS NOT DISTINCT FROM la.factory_id
    )
  );
