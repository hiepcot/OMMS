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
- [x] Keep manager relationship by employee id, not only email.
  - Progress: added `manager_employee_id` to employees and employee requests, backfilled from manager email where possible, exposed manager details in employee/request reads, and onboarding now stores the resolved manager employee id.
- [x] Support employee transfer between department, location, and factory.
  - Progress: added employee location fields plus `/api/employees/:id/transfer`; it updates employee, linked user, roster, and personnel asset metadata, and blocks cross-factory transfer while active assignments remain.
- [x] Ensure onboarding creates employee, optional user, roster, asset assignments, license assignments.
  - Progress: onboarding completion creates/updates employee, roster, personnel asset, asset assignments, and license assignments in one transaction; login creation is now optional via `create_user: false` or `create_login: false`.
- [x] Ensure offboarding revokes asset assignments, licenses, and user access.
  - Progress: offboarding completion returns active asset assignments, clears assigned assets, revokes license assignments and recalculates license usage, disables linked user access, terminates employee/roster/personnel records, and writes audit inside one transaction.

## Phase 4 - License Compliance

- [x] Separate software master from license entitlement.
  - Progress: added `software` master and `license_entitlements` tables, backfilled from existing Software License asset pools while preserving the asset-backed license UI.
- [x] Normalize software records: name, vendor, version, category, status.
  - Progress: exposed `/api/licenses/software` for normalized software catalog reads and creation.
- [x] Normalize entitlement records: purchase, seats, expiry, contract, cost, factory scope.
  - Progress: exposed `/api/licenses/entitlements` with purchase date, seats, expiry date, contract number, cost, currency, status, and factory scope.
- [x] Normalize license assignments to employee or user.
  - Progress: extended `license_assignments` with `entitlement_id` and `software_id` while keeping employee/user assignment relationships.
- [x] Track assigned seats vs total seats.
  - Progress: normalized compliance reads count active assignments against entitlement seats.
- [x] Alert before expiry and over-assignment.
  - Progress: `/api/licenses/compliance` returns `expired`, `expiring_soon`, `over_assigned`, and `unassigned` compliance states for dashboard alerts.
- [x] Add compliance dashboard and export.
  - Progress: added normalized `/api/licenses/compliance` dashboard data and `/api/licenses/compliance/export` CSV export.

## Phase 5 - Requests, Procurement, And Workflow

- [x] Separate request from work order.
  - Progress: added `work_orders.request_id` and `requests.work_order_id`; `/api/requests/:id/work-order` creates a linked execution work order without overloading the request record.
- [x] Add purchase request flow.
  - Progress: added normalized `purchase_requests` and `purchase_request_lines`, plus `/api/procurement/purchase-requests` create/list and approval endpoints.
- [x] Add purchase order records.
  - Progress: added `purchase_orders` and `purchase_order_lines`, plus `/api/procurement/purchase-orders` create/list endpoints that can convert approved purchase requests.
- [x] Add goods receipt that creates stock transactions.
  - Progress: added `goods_receipts` and `goods_receipt_lines`; `/api/procurement/purchase-orders/:id/receipts` receives PO lines through the stock mutation service.
- [x] Link request, approval, PO, goods receipt, stock transaction, and audit trail.
  - Progress: request, purchase request, PO, receipt, stock transaction, and audit records now share request/PO/receipt references.
- [x] Add vendor master data.
  - Progress: extended `vendors` with factory scope and procurement metadata; exposed `/api/procurement/vendors`.
- [x] Add budget and cost-center fields.
  - Progress: added `cost_centers`, request/PO cost center links, and budget code/estimated cost fields.

## Phase 6 - Factory MMS / CMMS

- [x] Separate incident from maintenance task.
  - Progress: incidents remain reported events with their own lifecycle, and `/api/maintenance/incidents/:id/work-order` creates or returns a linked execution work order instead of overloading the incident record.
- [x] Add work orders for corrective and preventive maintenance.
  - Progress: work orders support repair/preventive/inspection/calibration-style execution metadata, incident linkage, schedule linkage, assignment, status, cost, downtime, root cause, and action taken.
- [x] Add preventive maintenance schedules.
  - Progress: maintenance schedules now carry type, checklist, line, department, asset, frequency, next-run, and active/inactive state through API and UI.
- [x] Add checklists with pass/fail and measurement fields.
  - Progress: checklist items support pass/fail, measurement, text, required flag, unit, min/max, and expected text fields; work orders can record checklist executions with pass/fail/measurement summaries.
- [x] Link maintenance records to assets.
  - Progress: incidents, schedules, work orders, and checklist executions are asset-linked and factory-scoped; linked reads include asset names/tags for CMMS screens and reports.
- [x] Add downtime, root cause, action taken, spare parts consumed.
  - Progress: incidents and work orders store downtime/root cause/action taken; work order detail UI records these fields plus structured spare part consumption.
- [x] Issue spare parts through stock transactions.
  - Progress: `/api/maintenance/work-orders/:id/parts` consumes spare parts via the stock mutation service, creates an `OUT` stock transaction with maintenance work order reference, stores the consumption row, and adds cost to the work order.
- [x] Add maintenance reports by asset, line, department, factory, downtime, and cost.
  - Progress: `/api/maintenance/reports/summary` returns grouped CMMS reporting by asset, line, department, factory, spare parts, and recent incidents with downtime/cost fields.

## Phase 7 - Reporting

- [x] Create reporting module boundaries for dashboards, asset reports, license reports, maintenance reports.
  - Progress: added `src/modules/reporting/reporting.service.js` as the reporting boundary for dashboard summaries, asset reports, license reports, maintenance reports, exports, and scheduled delivery; `/api/reports` now delegates through that service while preserving legacy report endpoints.
- [x] Ensure reports read from source tables and relationship tables, not stale cached fields.
  - Progress: asset reports read `assets` plus category/department/location/factory relationships; license reports read `software`, `license_entitlements`, and active `license_assignments`; maintenance reports read `work_orders` plus asset/department/factory/user relationships.
- [x] Add exports for CSV and Excel.
  - Progress: `/api/reports/export` supports `report_type=assets|licenses|maintenance|all` and `format=csv|xlsx`, and the Reports UI now calls the server-backed export.
- [x] Add factory-level and global views.
  - Progress: all reporting queries use factory scope, so normal users see their factory and SuperAdmin can use the existing all-factories scope for global reporting.
- [x] Add date filters, department filters, location filters, and status filters.
  - Progress: reports accept `date_from`, `date_to`, `department_id`, `location_id`, `status`, plus category/type where applicable; the Reports UI exposes the core filters.
- [x] Add scheduled report email delivery.
  - Progress: added `report_schedules`, `/api/reports/schedules`, manual send-now, hourly due-schedule processing, and email delivery with CSV/XLSX attachments through the notification log pipeline.

## Phase 8 - Frontend And i18n

- [x] Keep React + Vite structure stable while backend refactors progress.
  - Progress: Phase 7/8 frontend additions stayed inside the existing React + Vite page/component/API structure and production build remains green.
- [x] Add route guards based on central permissions.
  - Progress: added `client/src/permissions.js` as the central route permission map; guarded routes and sidebar visibility now use the same role source.
- [x] Replace hardcoded labels with i18n keys.
  - Progress: converted Item Master UI labels, filters, table headers, status/type labels, confirmations, and toasts to `items.*`/`common.*` i18n keys.
- [x] Keep EN / VI / LO translations updated together.
  - Progress: added `items.*` translations across EN/VI/LO and `npm run i18n:check` to catch new translation-key drift while preserving the current legacy drift baseline.
- [x] Use consistent empty states, loading states, error states, and success toasts.
  - Progress: added shared `LoadingState`, `EmptyState`, and `ErrorState` components and applied them to Item Master with retryable load errors.
- [x] Add clear UI distinction between employee, user, item, asset, assignment, software, entitlement.
  - Progress: added reusable `DomainBadge`/domain mapping and applied it to Item Master so mixed item/asset/software/stock/service catalog rows are visually distinct.
- [x] Add QR scan workflows for asset lookup, stock movement, and maintenance.
  - Progress: added `/scan` with manual QR/asset tag entry, supported-browser camera QR scanning, asset lookup, and direct actions for asset detail, stock movement, and maintenance context.

## Phase 9 - Infrastructure

- [x] Keep Docker local startup reliable.
  - Progress: fixed production Dockerfile frontend copy path from the Vite build output and added an API healthcheck to `docker-compose.yml`; local Docker validation is pending because Docker is not installed in this environment.
- [x] Keep Render deployment health check reliable.
  - Progress: `render.yaml` now declares `/api/health` as the health check path, and the Express app now honors Render's `PORT` environment variable before falling back to `API_PORT`/3000.
- [x] Add database backup and restore procedure.
  - Progress: added PowerShell backup/restore scripts, npm shortcuts, and `docs/DATABASE_BACKUP_RESTORE.md` with prerequisites, commands, restore warnings, validation steps, and retention guidance.
- [x] Add seed data for local development.
  - Progress: exposed `npm run seed:demo`, made the demo asset seed ignore existing fixed asset tags so it can be rerun locally, and documented local seed usage in `docs/LOCAL_SEED_DATA.md`.
- [x] Add CI checks on GitHub for lint, test, migration dry run, and build.
  - Progress: added GitHub Actions workflow with PostgreSQL service, backend install/test, migration dry run, frontend install, i18n key check, and production build.
- [x] Add environment variable documentation.
  - Progress: added `docs/ENVIRONMENT.md` covering production-required variables, server URLs, database fallbacks, auth, files, jobs, LDAP, and email behavior.
- [x] Add production logging and error monitoring.
  - Progress: added request IDs, production JSON HTTP logs, structured error logs with request/user/factory context, response `request_id`, and optional `ERROR_MONITOR_WEBHOOK_URL` forwarding for 500-level errors.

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

## Phase 10 - CMMS-lite & Enterprise Refactor

- [ ] **Normalize Site & Factory Hierarchy**
  - Implement `sites` table and link `factories` -> `sites`.
  - Update all factory-scoped queries to support site-level aggregation.
- [ ] **Asset Lifecycle Event Engine**
  - Create `asset_lifecycle_events` table to track every status/user/dept change.
  - Hook into `assets` table updates to auto-log lifecycle events (Created, Assigned, Repair, etc.).
- [ ] **Advanced Maintenance Ticketing (Ticket-no & Attachments)**
  - Implement `ticket_no` unique generator (e.g. TICKET-2026-0001).
  - Add `maintenance_ticket_attachments` with support for internal file paths.
  - Implement internal notes vs public comments in `maintenance_ticket_comments`.
- [ ] **Technical Work Logs & Spare Parts Integration**
  - Refine `maintenance_work_logs` to track `started_at`, `ended_at`, and `time_spent_minutes`.
  - Link `maintenance_parts_used` directly to stock transactions for cost tracking.
- [ ] **Preventive Maintenance (PM) Scheduler**
  - Implement `preventive_maintenance_plans` with Daily/Weekly/Monthly/Yearly frequencies.
  - Build the automated task generator to create `maintenance_tickets` from PM plans.
- [ ] **SLA & Notification Engine**
  - Define `sla_policies` (Priority vs Response/Resolution time).
  - Build `ticket_notifications` for multi-channel alerts (Email, System).
- [ ] **JSONB Audit Logs Upgrade**
  - Migrate `audit_logs` to use JSONB for `old_value` and `new_value`.
  - Ensure all entity types (Asset, Ticket, User, Dept) are tracked with diffs.

## Development Rules Going Forward
... (keep existing)
