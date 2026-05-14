-- Migration 036: Phase 5 requests, procurement, and workflow boundaries.

ALTER TABLE vendors
  ADD COLUMN IF NOT EXISTS factory_id UUID REFERENCES factories(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tax_id VARCHAR(80),
  ADD COLUMN IF NOT EXISTS website VARCHAR(255),
  ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'Active',
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_vendors_factory_status
  ON vendors(factory_id, status);

CREATE TABLE IF NOT EXISTS cost_centers (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  factory_id  UUID REFERENCES factories(id) ON DELETE SET NULL,
  code        VARCHAR(80) NOT NULL,
  name        VARCHAR(255) NOT NULL,
  department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
  budget_owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
  annual_budget NUMERIC(14,2) DEFAULT 0,
  currency    VARCHAR(10) DEFAULT 'USD',
  status      VARCHAR(50) DEFAULT 'Active',
  notes       TEXT,
  created_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW(),
  deleted_at  TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cost_centers_factory_code_active
  ON cost_centers(factory_id, LOWER(code))
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS purchase_requests (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id      UUID REFERENCES requests(id) ON DELETE SET NULL,
  factory_id      UUID REFERENCES factories(id) ON DELETE SET NULL,
  requested_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  vendor_id       UUID REFERENCES vendors(id) ON DELETE SET NULL,
  cost_center_id  UUID REFERENCES cost_centers(id) ON DELETE SET NULL,
  title           VARCHAR(255) NOT NULL,
  description     TEXT,
  priority        VARCHAR(50) DEFAULT 'Medium',
  status          VARCHAR(50) DEFAULT 'Draft',
  needed_by       DATE,
  estimated_total NUMERIC(14,2) DEFAULT 0,
  currency        VARCHAR(10) DEFAULT 'USD',
  budget_code     VARCHAR(120),
  approval_note   TEXT,
  approved_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW(),
  deleted_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_purchase_requests_factory_status
  ON purchase_requests(factory_id, status)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_purchase_requests_request
  ON purchase_requests(request_id);

CREATE TABLE IF NOT EXISTS purchase_request_lines (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_request_id UUID NOT NULL REFERENCES purchase_requests(id) ON DELETE CASCADE,
  item_id             UUID REFERENCES assets(id) ON DELETE SET NULL,
  catalog_item_id     UUID REFERENCES items(id) ON DELETE SET NULL,
  description         TEXT NOT NULL,
  quantity            NUMERIC(12,3) NOT NULL CHECK (quantity > 0),
  unit                VARCHAR(30) DEFAULT 'PCS',
  estimated_unit_cost NUMERIC(14,2) DEFAULT 0,
  estimated_total     NUMERIC(14,2) DEFAULT 0,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_purchase_request_lines_pr
  ON purchase_request_lines(purchase_request_id);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  po_number           VARCHAR(120) NOT NULL UNIQUE,
  purchase_request_id UUID REFERENCES purchase_requests(id) ON DELETE SET NULL,
  request_id          UUID REFERENCES requests(id) ON DELETE SET NULL,
  factory_id          UUID REFERENCES factories(id) ON DELETE SET NULL,
  vendor_id           UUID REFERENCES vendors(id) ON DELETE SET NULL,
  cost_center_id      UUID REFERENCES cost_centers(id) ON DELETE SET NULL,
  status              VARCHAR(50) DEFAULT 'Draft',
  order_date          DATE DEFAULT CURRENT_DATE,
  expected_date       DATE,
  currency            VARCHAR(10) DEFAULT 'USD',
  subtotal            NUMERIC(14,2) DEFAULT 0,
  total_amount        NUMERIC(14,2) DEFAULT 0,
  notes               TEXT,
  created_by          UUID REFERENCES users(id) ON DELETE SET NULL,
  issued_by           UUID REFERENCES users(id) ON DELETE SET NULL,
  issued_at           TIMESTAMPTZ,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW(),
  deleted_at          TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_factory_status
  ON purchase_orders(factory_id, status)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_purchase_orders_pr
  ON purchase_orders(purchase_request_id);

CREATE TABLE IF NOT EXISTS purchase_order_lines (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id        UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  purchase_request_line_id UUID REFERENCES purchase_request_lines(id) ON DELETE SET NULL,
  item_id                  UUID REFERENCES assets(id) ON DELETE SET NULL,
  catalog_item_id          UUID REFERENCES items(id) ON DELETE SET NULL,
  description              TEXT NOT NULL,
  ordered_quantity         NUMERIC(12,3) NOT NULL CHECK (ordered_quantity > 0),
  received_quantity        NUMERIC(12,3) DEFAULT 0,
  unit                     VARCHAR(30) DEFAULT 'PCS',
  unit_cost                NUMERIC(14,2) DEFAULT 0,
  line_total               NUMERIC(14,2) DEFAULT 0,
  created_at               TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_purchase_order_lines_po
  ON purchase_order_lines(purchase_order_id);

CREATE TABLE IF NOT EXISTS goods_receipts (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number    VARCHAR(120) NOT NULL UNIQUE,
  purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  request_id        UUID REFERENCES requests(id) ON DELETE SET NULL,
  factory_id        UUID REFERENCES factories(id) ON DELETE SET NULL,
  vendor_id         UUID REFERENCES vendors(id) ON DELETE SET NULL,
  received_by       UUID REFERENCES users(id) ON DELETE SET NULL,
  received_at       TIMESTAMPTZ DEFAULT NOW(),
  status            VARCHAR(50) DEFAULT 'Received',
  notes             TEXT,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_goods_receipts_po
  ON goods_receipts(purchase_order_id);
CREATE INDEX IF NOT EXISTS idx_goods_receipts_factory
  ON goods_receipts(factory_id, received_at DESC);

CREATE TABLE IF NOT EXISTS goods_receipt_lines (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goods_receipt_id       UUID NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
  purchase_order_line_id UUID REFERENCES purchase_order_lines(id) ON DELETE SET NULL,
  item_id                UUID REFERENCES assets(id) ON DELETE SET NULL,
  quantity_received      NUMERIC(12,3) NOT NULL CHECK (quantity_received > 0),
  to_location_id         UUID REFERENCES locations(id) ON DELETE SET NULL,
  stock_transaction_id   UUID REFERENCES stock_transactions(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_goods_receipt_lines_receipt
  ON goods_receipt_lines(goods_receipt_id);

ALTER TABLE stock_transactions
  ADD COLUMN IF NOT EXISTS goods_receipt_id UUID REFERENCES goods_receipts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_stock_transactions_goods_receipt
  ON stock_transactions(goods_receipt_id);

ALTER TABLE requests
  ADD COLUMN IF NOT EXISTS work_order_id INTEGER REFERENCES work_orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS purchase_request_id UUID REFERENCES purchase_requests(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cost_center_id UUID REFERENCES cost_centers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS budget_code VARCHAR(120),
  ADD COLUMN IF NOT EXISTS estimated_cost NUMERIC(14,2) DEFAULT 0;

ALTER TABLE work_orders
  ADD COLUMN IF NOT EXISTS request_id UUID REFERENCES requests(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cost_center_id UUID REFERENCES cost_centers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS budget_code VARCHAR(120);

CREATE INDEX IF NOT EXISTS idx_requests_purchase_request
  ON requests(purchase_request_id);
CREATE INDEX IF NOT EXISTS idx_work_orders_request
  ON work_orders(request_id);
