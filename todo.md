# TODO - Future Construction Roadmap

This file is the working development checklist for growing the current IT Inventory app into a multi-factory asset, inventory, operations, and compliance platform.

## Guiding Architecture

Target backend structure:

```text
src/
+-- core/
|   +-- auth/
|   +-- rbac/
|   +-- audit/
|   +-- notification/
|   +-- workflow/
|   +-- factory-scope/
|
+-- modules/
|   +-- inventory/
|   |   +-- items/
|   |   +-- assets/
|   |   +-- stock/
|   |   +-- transactions/
|   |   +-- assignments/
|   |
|   +-- operations/
|   |   +-- maintenance/
|   |   +-- incidents/
|   |   +-- checklists/
|   |   +-- preventive-maintenance/
|   |
|   +-- people/
|   |   +-- employees/
|   |   +-- users/
|   |   +-- onboarding/
|   |   +-- staff-roster/
|   |
|   +-- licenses/
|   |   +-- software/
|   |   +-- entitlements/
|   |   +-- compliance/
|   |
|   +-- procurement/
|   |   +-- vendors/
|   |   +-- purchase-requests/
|   |   +-- purchase-orders/
|   |   +-- goods-receipt/
|   |
|   +-- reporting/
|       +-- dashboards/
|       +-- asset-reports/
|       +-- license-reports/
|       +-- maintenance-reports/
|
+-- shared/
|   +-- db/
|   +-- utils/
|   +-- validators/
|   +-- constants/
|   +-- errors/
|
+-- app.js
```

For bug fixes, keep changes minimal and compatible with the current structure. For new features and larger refactors, move toward this structure gradually.

## Domain Boundaries

Keep these concepts separate in code, schema, API names, and UI labels:

- Employee is not the same as User Account.
- Asset is not the same as Stock Item.
- Asset Assignment is not the same as Asset Record.
- License Entitlement is not the same as Software Master.
- Request is not the same as Work Order.
- Incident is not the same as Maintenance Task.

Recommended entity meaning:

- `employees`: real company people.
- `users`: login accounts.
- `assets`: physical fixed assets.
- `asset_assignments`: who is using what asset.
- `items`: master catalog / SKU definition.
- `stock_transactions`: inventory movement ledger.
- `inventory_balances`: derived or maintained balance from transactions.
- `software`: software master data.
- `license_entitlements`: purchased or available license pool.
- `license_assignments`: software/license assigned to employee or user.
- `requests`: business approval request.
- `work_orders`: execution task for maintenance or operations.
- `incidents`: event or issue report.
- `maintenance_tasks`: planned or corrective maintenance action.

## Inventory Rule

The stock engine must follow this chain:

```text
Item Master
    |
    v
Stock Transaction
    |
    v
Inventory Balance
```

Rules:

- Item Master defines SKU and metadata only.
- Stock Transaction is the source of truth for movements: receive, issue, adjust, transfer, return.
- Inventory Balance must be derived from transactions or maintained by transaction-safe service logic.
- Do not manually edit balance as an independent source of truth.
- Every stock-changing business action must create a transaction record.

## Current Stack

- Frontend: React + Vite.
- Backend: Node.js + Express.
- Database: PostgreSQL.
- Infrastructure: Docker, Render, GitHub.
- Authentication: JWT now.
- Future authentication: Azure AD / Microsoft Entra ID preferred.
- i18n: English, Vietnamese, Lao.

## Phase 0 - Stabilize Current System

- [x] Confirm all migrations run cleanly from empty database to latest schema.
- [x] Resolve duplicate or conflicting migration numbering.
- [x] Add a migration status check command for local and Render deployments.
- [x] Ensure backend health check validates database connectivity.
- [x] Review all write flows for PostgreSQL transaction safety.
  - Progress: multi-table request, onboarding/offboarding, stock, assignment, bulk, budget, maintenance, asset, and item mutations now use transactions around business rows plus audit/workflow rows; import/staff batch flows intentionally keep per-row partial success semantics.
- [x] Make onboarding completion idempotent.
- [x] Make offboarding completion idempotent.
- [x] Ensure every business action writes audit log entries.
  - Progress: category, department, location, user, profile/password, asset, item, stock, onboarding/offboarding core writes, maintenance work orders/incidents/schedules/checklists, budget forecast writes, and license repair now have audit coverage; remaining procurement/reporting-side writes need review as those modules expand.
- [x] Confirm every factory-scoped query filters by `factory_id`.
  - Progress: maintenance child resources, budget child edits, license assignment reporting, offboarding lookups/writes, asset tag counts, asset updates, item updates, and check-in/out mutations now use scoped reads/writes or explicit `factory_id` predicates.
- [x] Define SuperAdmin aggregate-view behavior when `req.factoryId` is empty.
- [x] Add backend tests for onboarding, offboarding, assignments, stock, and licenses.
  - Progress: onboarding idempotency/rollback basics, offboarding revoke/idempotency, assignment transfer/return/lost/damaged routes, stock service guardrails, and license sync-repair are covered.
- [x] Add frontend smoke tests for login, dashboard, assets, stock, requests, users, settings.
  - Progress: route/API smoke script covers login, dashboard, assets, stock, requests, users, and settings.

## Phase 1 - Core Platform Services

### Auth

- [x] Keep JWT auth stable for current users.
- [x] Normalize user account fields: email, display name, role, factory access, active status.
- [x] Add token refresh or session expiry behavior.
- [x] Prepare auth LDAP
- [x] Create control pannel for config Auth users with details permision for each user and funtion
- [x] Add account disabling behavior for offboarding.

### RBAC

- [x] Centralize role and permission checks in `core/rbac`.
- [x] Define roles: SuperAdmin, FactoryAdmin, IT, HR, Manager, Requester, Viewer.
- [x] Replace scattered role checks with reusable middleware.
- [x] Add permission matrix documentation.
- [x] Add tests for role access across factories.

### Audit

- [x] Centralize audit service in `core/audit`.
- [x] Standardize audit fields: actor, action, entity type, entity id, factory id, before, after, timestamp.
- [x] Add audit coverage for create, update, delete, approve, reject, assign, unassign, receive, issue, transfer, adjust.
- [x] Add audit filters by factory, actor, entity, date, and action.

### Factory Scope

- [x] Centralize factory-scope middleware in `core/factory-scope`.
- [x] Ensure all tables that need isolation include `factory_id`.
- [x] Add composite indexes using `factory_id` plus common filters.
- [x] Prevent cross-factory assignments unless explicitly supported.
- [x] Add tests for factory data isolation.

### Notification

- [x] Centralize email notification service in `core/notification`.
- [x] Add notification templates for requests, approvals, onboarding, offboarding, maintenance, low stock, license expiry.
- [x] Add notification delivery log.
- [x] Add retry handling for failed email sends.

### Workflow

- [x] Centralize request approval state machine in `core/workflow`.
- [x] Define statuses and transitions consistently.
- [x] Separate request approval from work execution.
- [x] Add approval delegation and department approver rules.

## Phase 2 - Inventory Module

### Item Master

- [x] Create or normalize `items` as the catalog table.
- [x] Add item code uniqueness per factory or global policy.
- [x] Add item type: asset, consumable, spare part, software, service, material.
- [x] Add unit, category, default vendor, reorder point, status, QR/barcode metadata.
- [x] Build item list, item detail, and item form UI.

### Assets

- [x] Keep fixed assets separate from stock items.
- [x] Normalize asset fields: asset tag, serial number, model, purchase date, warranty, depreciation, status.
- [x] Link asset to item master where applicable.
- [x] Keep assignment state in `asset_assignments`, not only cached on asset row.
- [x] Support asset lifecycle: available, assigned, repair, retired, disposed, lost.
- [x] Add asset history timeline from audit and assignment records.

### Asset Assignments

- [x] Normalize `asset_assignments` table.
- [x] Link assignment to employee and optionally user account.
- [x] Support assign, transfer, return, lost, damaged.
- [x] Prevent active duplicate assignment for the same asset.
- [x] Add assignment documents or handover confirmation.

### Stock Transactions

- [x] Create stock transaction service as the only stock mutation path.
- [x] Support receive, issue, adjust, transfer, return.
- [x] Add transaction reference fields: request id, PO id, work order id, actor, reason.
- [x] Use database transactions for stock mutation and balance update.
- [x] Prevent negative stock unless item policy allows it.
- [x] Add transaction reversal or correction flow.

### Inventory Balance

- [x] Define `inventory_balances` by factory, location, item, lot/serial if needed.
- [x] Recalculate balances from ledger for verification.
- [x] Add stock aging, low-stock, and reorder reports.
- [x] Add scheduled balance integrity check.

## Phase 3 - People Module

- [x] Separate employee profile from login account.
  - Progress: added first-class `/api/employees` profile CRUD and frontend API methods; login accounts remain under `/api/users` and can be linked through `employee_id` without being created by default.
- [x] Normalize employee status: active, onboarding, transferred, suspended, terminated.
  - Progress: employee profile writes now validate the canonical `Active`, `Onboarding`, `Transferred`, `Suspended`, and `Terminated` statuses; delete/termination uses `Terminated`.
- [x] Ensure staff roster is generated from onboarding completion.
  - Progress: onboarding completion upserts `staff_roster` with `employee_id`, `user_id`, `personnel_asset_id`, onboarding source metadata, and audit records inside the onboarding transaction.
- [ ] Keep manager relationship by employee id, not only email.
- [ ] Support employee transfer between department, location, and factory.
- [ ] Ensure onboarding creates employee, optional user, roster, asset assignments, license assignments.
- [ ] Ensure offboarding revokes asset assignments, licenses, and user access.

## Phase 4 - License Compliance

- [ ] Separate software master from license entitlement.
- [ ] Normalize software records: name, vendor, version, category, status.
- [ ] Normalize entitlement records: purchase, seats, expiry, contract, cost, factory scope.
- [ ] Normalize license assignments to employee or user.
- [ ] Track assigned seats vs total seats.
- [ ] Alert before expiry and over-assignment.
- [ ] Add compliance dashboard and export.

## Phase 5 - Requests, Procurement, And Workflow

- [ ] Separate request from work order.
- [ ] Add purchase request flow.
- [ ] Add purchase order records.
- [ ] Add goods receipt that creates stock transactions.
- [ ] Link request, approval, PO, goods receipt, stock transaction, and audit trail.
- [ ] Add vendor master data.
- [ ] Add budget and cost-center fields.

## Phase 6 - Factory MMS / CMMS

- [ ] Separate incident from maintenance task.
- [ ] Add work orders for corrective and preventive maintenance.
- [ ] Add preventive maintenance schedules.
- [ ] Add checklists with pass/fail and measurement fields.
- [ ] Link maintenance records to assets.
- [ ] Add downtime, root cause, action taken, spare parts consumed.
- [ ] Issue spare parts through stock transactions.
- [ ] Add maintenance reports by asset, line, department, factory, downtime, and cost.

## Phase 7 - Reporting

- [ ] Create reporting module boundaries for dashboards, asset reports, license reports, maintenance reports.
- [ ] Ensure reports read from source tables and relationship tables, not stale cached fields.
- [ ] Add exports for CSV and Excel.
- [ ] Add factory-level and global views.
- [ ] Add date filters, department filters, location filters, and status filters.
- [ ] Add scheduled report email delivery.

## Phase 8 - Frontend And i18n

- [ ] Keep React + Vite structure stable while backend refactors progress.
- [ ] Add route guards based on central permissions.
- [ ] Replace hardcoded labels with i18n keys.
- [ ] Keep EN / VI / LO translations updated together.
- [ ] Use consistent empty states, loading states, error states, and success toasts.
- [ ] Add clear UI distinction between employee, user, item, asset, assignment, software, entitlement.
- [ ] Add QR scan workflows for asset lookup, stock movement, and maintenance.

## Phase 9 - Infrastructure

- [ ] Keep Docker local startup reliable.
- [ ] Keep Render deployment health check reliable.
- [ ] Add database backup and restore procedure.
- [ ] Add seed data for local development.
- [ ] Add CI checks on GitHub for lint, test, migration dry run, and build.
- [ ] Add environment variable documentation.
- [ ] Add production logging and error monitoring.

## Development Rules Going Forward

- [ ] Prefer minimal changes for bug fixes.
- [ ] Prefer target module structure for new features.
- [ ] Do not introduce new business logic without audit coverage.
- [ ] Do not mutate stock balance outside the stock transaction service.
- [ ] Do not assign assets by writing only to the asset row.
- [ ] Do not use email string as the primary relationship when employee or user id is available.
- [ ] Do not skip `factory_id` filtering on factory-scoped data.
- [ ] Do not mix employee and user account responsibilities.
- [ ] Use PostgreSQL-safe query patterns.
- [ ] Use database transactions for multi-table business writes.

## Near-Term Recommended Build Order

1. Stabilize migrations and data integrity checks.
2. Centralize factory scope, audit, and RBAC.
3. Normalize people boundaries: employees, users, staff roster.
4. Normalize asset assignments.
5. Build stock transaction ledger and balance integrity checks.
6. Split software master, license entitlements, and license assignments.
7. Separate requests from work orders.
8. Expand procurement and goods receipt.
9. Expand MMS / CMMS with incidents, work orders, checklists, and preventive maintenance.
10. Harden reporting, exports, notifications, and deployment.
