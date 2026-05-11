-- ─── Migration 019: Budget Forecasting & Asset Replacement ──────────────────
ALTER TABLE assets
  ADD COLUMN IF NOT EXISTS replacement_cost_estimate  DECIMAL(15,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS maintenance_threshold_pct  INT           DEFAULT 30,
  ADD COLUMN IF NOT EXISTS useful_life_years          INT           DEFAULT 5,
  ADD COLUMN IF NOT EXISTS priority                   VARCHAR(20)   DEFAULT 'Medium';

CREATE TABLE IF NOT EXISTS budget_forecasts (
  id                    UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  fiscal_year           INT           NOT NULL,
  factory_id            UUID,
  total_estimated_budget DECIMAL(15,2) DEFAULT 0,
  item_count            INT           DEFAULT 0,
  status                VARCHAR(20)   DEFAULT 'draft',
  notes                 TEXT,
  created_by            UUID,
  created_at            TIMESTAMPTZ   DEFAULT NOW(),
  updated_at            TIMESTAMPTZ   DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS budget_items (
  id                  UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id           UUID          REFERENCES budget_forecasts(id) ON DELETE CASCADE,
  asset_id            UUID,
  replacement_reason  TEXT,
  estimated_cost      DECIMAL(15,2) DEFAULT 0,
  replacement_score   DECIMAL(5,4)  DEFAULT 0,
  priority            VARCHAR(10)   DEFAULT 'medium',
  age_score           DECIMAL(5,4)  DEFAULT 0,
  repair_score        DECIMAL(5,4)  DEFAULT 0,
  criticality_score   DECIMAL(5,4)  DEFAULT 0,
  repair_count_12m    INT           DEFAULT 0,
  notes               TEXT,
  created_at          TIMESTAMPTZ   DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_budget_forecasts_year    ON budget_forecasts(fiscal_year);
CREATE INDEX IF NOT EXISTS idx_budget_forecasts_factory ON budget_forecasts(factory_id);
CREATE INDEX IF NOT EXISTS idx_budget_items_budget      ON budget_items(budget_id);
CREATE INDEX IF NOT EXISTS idx_budget_items_asset       ON budget_items(asset_id);
