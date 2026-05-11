-- =====================================================
-- Enterprise IT Inventory — The Kinetic Vault
-- Initial Schema Migration
-- =====================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─── Departments ────────────────────────────────────
CREATE TABLE departments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Locations ──────────────────────────────────────
CREATE TABLE locations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(200) NOT NULL,
    building VARCHAR(100),
    floor VARCHAR(20),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Users ──────────────────────────────────────────
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(150) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255),
    role VARCHAR(20) NOT NULL DEFAULT 'Employee'
        CHECK (role IN ('SuperAdmin', 'DeptManager', 'Employee')),
    department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
    status VARCHAR(20) DEFAULT 'Active'
        CHECK (status IN ('Active', 'Inactive', 'Suspended')),
    avatar_url TEXT,
    deleted_at TIMESTAMPTZ DEFAULT NULL,  -- SOFT DELETE
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add manager reference to departments
ALTER TABLE departments
    ADD COLUMN manager_id UUID REFERENCES users(id) ON DELETE SET NULL;

-- ─── Asset Categories ───────────────────────────────
CREATE TABLE asset_categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(80) NOT NULL UNIQUE,
    icon VARCHAR(50) DEFAULT 'inventory_2',
    default_eol_years INTEGER DEFAULT 5,
    schema_template JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Assets (Core Table with JSONB) ─────────────────
CREATE TABLE assets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    asset_tag VARCHAR(50) UNIQUE,
    name VARCHAR(200) NOT NULL,
    category_id UUID NOT NULL REFERENCES asset_categories(id),
    assigned_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
    location_id UUID REFERENCES locations(id) ON DELETE SET NULL,
    current_status VARCHAR(30) DEFAULT 'Active'
        CHECK (current_status IN (
            'Active', 'In Storage', 'Maintenance',
            'Wait Scrap', 'Decommissioned', 'Lost'
        )),
    purchase_cost DECIMAL(12,2) DEFAULT 0,
    start_using_date DATE,
    warranty_expires DATE,
    notes TEXT,
    details JSONB DEFAULT '{}',          -- Dynamic EAV properties
    image_url TEXT,
    deleted_at TIMESTAMPTZ DEFAULT NULL,  -- SOFT DELETE
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Requests (Ticketing) ───────────────────────────
CREATE TABLE requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    requested_by UUID NOT NULL REFERENCES users(id),
    asset_id UUID REFERENCES assets(id) ON DELETE SET NULL,
    type VARCHAR(30) NOT NULL DEFAULT 'New Equipment'
        CHECK (type IN ('New Equipment', 'Repair', 'Replace', 'Return', 'Transfer')),
    priority VARCHAR(15) DEFAULT 'Medium'
        CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')),
    title VARCHAR(200) NOT NULL,
    description TEXT,
    status VARCHAR(20) DEFAULT 'New'
        CHECK (status IN ('New', 'In Progress', 'Resolved', 'Rejected', 'On Hold')),
    assigned_to UUID REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Audit Logs ─────────────────────────────────────
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(30) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id UUID,
    old_values JSONB DEFAULT '{}',
    new_values JSONB DEFAULT '{}',
    ip_address INET,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Import Sessions ────────────────────────────────
CREATE TABLE import_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    filename VARCHAR(255) NOT NULL,
    sheet_name VARCHAR(100),
    status VARCHAR(20) DEFAULT 'Pending'
        CHECK (status IN ('Pending', 'Mapping', 'Previewing', 'Committed', 'Failed')),
    total_rows INTEGER DEFAULT 0,
    imported_rows INTEGER DEFAULT 0,
    failed_rows INTEGER DEFAULT 0,
    column_mapping JSONB DEFAULT '{}',
    failed_row_data JSONB DEFAULT '[]',
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

-- ─── Indexes for Performance ────────────────────────
CREATE INDEX idx_assets_category ON assets(category_id);
CREATE INDEX idx_assets_status ON assets(current_status);
CREATE INDEX idx_assets_department ON assets(department_id);
CREATE INDEX idx_assets_assigned_user ON assets(assigned_user_id);
CREATE INDEX idx_assets_deleted ON assets(deleted_at);
CREATE INDEX idx_assets_details_gin ON assets USING GIN (details);
CREATE INDEX idx_users_deleted ON users(deleted_at);
CREATE INDEX idx_users_department ON users(department_id);
CREATE INDEX idx_requests_status ON requests(status);
CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_timestamp ON audit_logs(created_at DESC);

-- ─── Auto-update timestamp trigger ──────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_assets_updated_at
    BEFORE UPDATE ON assets
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_requests_updated_at
    BEFORE UPDATE ON requests
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_departments_updated_at
    BEFORE UPDATE ON departments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
