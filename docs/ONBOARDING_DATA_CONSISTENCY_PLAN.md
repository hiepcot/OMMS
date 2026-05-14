# Onboarding Data Consistency And Domain Boundary Plan

## Required Onboarding Flow

HR / Admin creates onboarding request

Manager / IT reviews

Complete onboarding

System creates Employee as source of truth

System updates Staff Roster

System provisions licenses

System assigns assets

Reports read from database relationships

Audit log records all actions

## Expected Result

After onboarding completion:

- Employee appears in staff roster
- Personnel count is correct
- Office / license report includes employee
- Assigned assets are linked correctly
- Dashboard numbers are correct
- Audit log shows all related actions

This problem is already mentioned in the development log as a reporting discrepancy where personnel existed in assets but were missing from Office/license reports.

## Recommended Database Core

### People

`employees`

- `id`
- `employee_code`
- `full_name`
- `email`
- `department_id`
- `factory_id`
- `position`
- `status`
- `start_date`
- `created_at`
- `updated_at`

`users`

- `id`
- `employee_id`
- `email`
- `password_hash`
- `role`
- `factory_id`
- `is_active`
- `created_at`
- `updated_at`

`staff_roster`

- `id`
- `employee_id`
- `factory_id`
- `department_id`
- `status`
- `microsoft_365_status`
- `created_at`
- `updated_at`

### Assets

`assets`

- `id`
- `asset_code`
- `item_id`
- `category_id`
- `factory_id`
- `department_id`
- `location_id`
- `status`
- `condition`
- `purchase_date`
- `warranty_end_date`
- `cost`
- `created_at`
- `updated_at`

`asset_assignments`

- `id`
- `asset_id`
- `employee_id`
- `assigned_at`
- `returned_at`
- `assigned_by`
- `return_condition`
- `notes`

Do not rely only on `assets.assigned_user_id`.

That can be kept as a cache only if needed, but the real history must be in `asset_assignments`.

### Licenses

`software_master`

- `id`
- `name`
- `vendor`
- `license_type`
- `total_seats`
- `active`

`license_assignments`

- `id`
- `software_id`
- `employee_id`
- `assigned_at`
- `revoked_at`
- `assigned_by`
- `status`

Reports should calculate from `license_assignments`, not manually updated counters.

### Inventory / Stock

`items`

- `id`
- `item_code`
- `item_name`
- `item_type`
- `unit`
- `category_id`
- `vendor_id`
- `factory_scope`

`stock_transactions`

- `id`
- `item_id`
- `factory_id`
- `location_id`
- `transaction_type`
- `quantity`
- `reference_type`
- `reference_id`
- `created_by`
- `created_at`

### Audit

`audit_logs`

- `id`
- `actor_user_id`
- `factory_id`
- `entity_type`
- `entity_id`
- `action`
- `old_value`
- `new_value`
- `created_at`

Audit log must be immutable. Never update audit records.

## Reporting Rule

Reports must not depend on stale counters.

Bad:

- Update `report_count` manually after onboarding

Good:

- Reports query from source tables:
- `employees`
- `staff_roster`
- `asset_assignments`
- `license_assignments`
- `stock_transactions`
- `work_orders`

If performance is slow, create:

- Database view
- Materialized view
- Scheduled refresh

Do not use frontend-calculated reporting as the source of truth.

## Multi-Factory Rule

The project must enforce factory isolation.

Rules:

- Normal users only see their factory data
- Department managers only see their factory/department scope
- SuperAdmin can switch factory context
- Shared categories can be global
- Assets cannot be transferred between factories unless explicitly allowed

This requirement already exists in the roadmap: assets, users, departments, locations, stock, and requests must be isolated per factory, while SuperAdmins can switch factories and view consolidated data.

## Core Refactor Tasks For Codex / AG

### Task 1 - Map Current Data Flow

Inspect these files:

- `src/routes/onboarding.routes.js`
- `src/routes/users.routes.js`
- `src/routes/assets.routes.js`
- `src/routes/licenses.routes.js`
- `src/routes/reports.routes.js`
- `src/routes/dashboard.routes.js`
- `src/routes/audit.routes.js`
- `src/routes/stock.routes.js`
- `src/routes/maintenance.routes.js`
- `src/middleware/factoryScope.js`
- `migrations/*.sql`

Frontend:

- `client/src/pages/Onboarding.jsx`
- `client/src/pages/Licenses.jsx`
- `client/src/pages/Reports.jsx`
- `client/src/pages/Dashboard.jsx`
- `client/src/pages/Inventory.jsx`
- `client/src/api.js`

### Task 2 - Fix Onboarding Data Consistency

Implement transaction-safe onboarding completion.

Required checks:

- Does onboarding create employee?
- Does it update `staff_roster`?
- Does it assign software/license correctly?
- Does it assign assets correctly?
- Does report query include new employee?
- Does audit log record every step?
- Does `factory_id` propagate correctly?

### Task 3 - Add Safe Database Constraints

Add constraints where missing:

- `employee_code` unique per factory
- `email` unique where applicable
- `asset_code` unique per factory
- Foreign keys for `employee_id`, `asset_id`, `software_id`
- `NOT NULL` for `factory_id` on factory-scoped tables
- `created_at` default `now()`
- `updated_at` maintained

### Task 4 - Standardize API Response

All API responses should follow:

```json
{
  "success": true,
  "data": {},
  "message": "OK"
}
```

Errors:

```json
{
  "success": false,
  "error": {
    "code": "ONBOARDING_LICENSE_ASSIGN_FAILED",
    "message": "License assignment failed",
    "details": {}
  }
}
```

### Task 5 - Standardize Services

Move heavy business logic out of route files.

Recommended pattern:

- `routes -> controller -> service -> repository/db`

Example:

- `onboarding.routes.js`
- `onboarding.controller.js`
- `onboarding.service.js`
- `onboarding.repository.js`

Do not keep large business workflows directly inside route files.

### Task 6 - Create Automated Validation Tests

Add tests for:

- Complete onboarding with employee only
- Complete onboarding with employee + Microsoft 365 license
- Complete onboarding with employee + assigned laptop
- Complete onboarding with employee + license + asset
- Failed license assignment rollback
- Failed asset assignment rollback
- Factory isolation

## Immediate Priority

Do not add new modules now.

Priority order:

1. Stabilize onboarding
2. Fix staff roster consistency
3. Fix license report consistency
4. Fix asset assignment consistency
5. Fix dashboard/report queries
6. Add audit coverage
7. Add tests
8. Then continue feature development

## Final Instruction For Codex / AG

Implement the safest minimal architecture stabilization.

Do not redesign UI first.
Do not add new features.
Do not rewrite the whole system.
Focus on data correctness, domain boundaries, transactions, auditability, and reports.

After completion, provide:

1. Root cause
2. Files changed
3. Database changes
4. Migration required or not
5. How to test manually
6. Risks remaining
7. Recommended next refactor
