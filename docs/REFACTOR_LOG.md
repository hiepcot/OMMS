# Refactor Log

This document records refactors completed during the onboarding data consistency stabilization work.

## Goal

Make onboarding a reliable business transaction without rewriting the whole system.

Primary goals:

- onboarding is the source of truth for new employee creation
- completed onboarding updates staff roster
- selected software creates license assignments
- selected devices create asset assignments
- reports query relationship/source tables
- audit log records related actions
- frontend behavior stays mostly the same

## Completed Refactors

### 1. Route-To-Service Extraction

Files:

- `src/routes/employee-requests.routes.js`
- `src/services/employee-requests.service.js`

Before:

- onboarding/offboarding workflow lived directly inside the Express route
- route mixed HTTP behavior, DB writes, transaction behavior, and audit writes

After:

- route is a thin adapter
- service owns lookup, list/create/update/delete, onboarding completion, and offboarding completion
- transaction behavior is concentrated in one place

Remaining:

- service still contains direct DB access
- next step is repository extraction

### 2. Onboarding Transaction Stabilization

Files:

- `src/services/employee-requests.service.js`
- `migrations/023_people_assignments.sql`

Added/used tables:

- `employees`
- `asset_assignments`
- `license_assignments`

Completion now does:

1. create/update employee
2. create/link user
3. create/update staff roster
4. create/update personnel asset compatibility cache
5. create license assignments
6. create asset assignments
7. update request completion fields
8. write audit logs

Remaining:

- add rollback tests
- split DB access into repository functions

### 3. Assignable Asset Backend Source Of Truth

Files:

- `src/routes/employee-requests.routes.js`
- `src/services/employee-requests.service.js`
- `client/src/api.js`
- `client/src/pages/Requests.jsx`

Before:

- React filtered assets itself
- backend validation used different rules
- unassigned device list could disagree with transaction validation

After:

- added `GET /api/employee-requests/assignable-assets`
- frontend calls backend endpoint
- onboarding completion validates selected assets again inside the transaction

Current assignable rules:

- same factory scope
- not deleted
- not personnel
- not software license
- not already assigned by `assigned_user_id`
- no active `asset_assignments` row
- status is not scrap/decommission/lost

### 4. Frontend Onboarding Screen Consolidation

Files:

- `client/src/pages/Requests.jsx`
- `client/src/pages/EmployeeRequests.jsx`

Before:

- there were two onboarding-related page implementations
- app mounted `Requests.jsx`
- `EmployeeRequests.jsx` could confuse debugging and future edits

After:

- `Requests.jsx` is the active implementation
- `EmployeeRequests.jsx` aliases `Requests`

Remaining:

- eventually delete alias only after confirming no imports depend on it

### 5. License Reporting Fixes

Files:

- `src/routes/licenses.routes.js`
- `client/src/api.js`
- `client/src/pages/Licenses.jsx`

Changes:

- license report uses `license_assignments`
- added software summary grouped by software name
- fixed department summary PostgreSQL grouping error

Software summary now shows:

- software name
- license pools
- total seats
- assigned seats
- available seats

Remaining:

- separate software master/license pool tables in a later domain refactor

### 6. Audit Schema Stabilization

Files:

- `migrations/024_expand_audit_action_length.sql`
- `src/config/migrate.js`

Problem:

- `audit_logs.action` was `VARCHAR(30)`
- onboarding actions like `ONBOARDING_LICENSE_PROVISIONED` exceeded 30 chars
- audit insert failure rolled back onboarding

Fix:

- expanded `audit_logs.action` to `VARCHAR(100)`

Remaining:

- add shared audit logging service
- standardize audit action naming

### 7. Offboarding Status Fix

Files:

- `src/services/employee-requests.service.js`
- `client/src/pages/Requests.jsx`

Problem:

- offboarding tried to set reclaimed assets to `Available`
- live DB constraint does not allow `Available`

Fix:

- reclaimed assets now move to `In Storage`
- UI text updated to match

Remaining:

- centralize status constants to avoid future mismatch

### 8. Employee Requests Repository Extraction

Files:

- `src/services/employee-requests.service.js`
- `src/repositories/employee-requests.repository.js`

Before:

- service owned shared DB helpers, request CRUD queries, assignable asset query construction, lookup queries, and audit insert shape
- future onboarding rollback tests would have to exercise a larger service/database surface directly

After:

- repository owns shared employee request DB access primitives
- service keeps workflow orchestration and transaction ordering
- assignable asset query rules remain backend-authoritative through the repository
- audit insert shape is centralized for this workflow

Remaining:

- extract more onboarding/offboarding table writes into repository functions while adding tests
- add rollback tests before larger response/API refactors

### 9. Onboarding Transaction Tests

Files:

- `src/services/__tests__/employee-requests.service.test.js`

Added coverage:

- employee-only onboarding completion commits through the transaction path
- missing selected asset rejects completion and rolls back
- failed license assignment insert rejects completion and rolls back

Notes:

- tests mock the repository/database boundary so they do not mutate the live local database
- broader integration tests should be added later against a dedicated test database

## Refactor Principles Going Forward

Do:

- keep behavior stable
- move one boundary at a time
- preserve current UI while correcting backend truth
- add tests around each transaction
- use backend as source of truth for business rules

Do not:

- rewrite the whole system at once
- make frontend-calculated reporting authoritative
- treat `users` as employees
- treat `assets.assigned_user_id` as assignment history
- add large new modules before onboarding is fully tested

## Next Refactor Plan

Recommended order:

1. ~~Continue repository extraction for remaining onboarding/offboarding table writes.~~ (In progress)
2. Add dedicated test database integration coverage for onboarding rollback.
3. ~~Standardize onboarding API responses.~~ → **Done (session 11): standardized 6 core routes**
4. ~~Add shared audit service.~~ → **Done: `core/audit/index.js` is canonical, `services/audit.service.js` delegates to it**
5. ~~Add shared constants for asset/user/request/license statuses.~~ → **Done: `shared/constants/index.js`**
6. Add manager linking fields and validation.
7. Begin license domain split: `software_master`, `license_pools`, `license_assignments`.

### 10. API Response Standardization — Session 11 (14/05/2026)

Files updated:

- `src/shared/errors/index.js` — `ok()` now attaches pagination as `pagination` key (not `meta`); `paginationMeta()` uses `totalPages` (not `pages`) to match frontend contract
- `src/routes/assets.routes.js` — standardized with `ok()`, `created()`, `AppError`
- `src/routes/users.routes.js` — standardized
- `src/routes/auth.routes.js` — standardized
- `src/routes/items.routes.js` — standardized, fixed shadowed `created` variable
- `src/routes/profile.routes.js` — standardized
- `src/routes/categories.routes.js` — standardized

Response contract (all standardized routes):

```json
{ "success": true, "data": <payload> }
{ "success": true, "data": [...], "pagination": { "page", "limit", "total", "totalPages" } }
{ "success": false, "error": "message", "code": "MACHINE_CODE" }
```

Frontend compatibility verified:
- `res.data` — ✅ unchanged
- `res.pagination` — ✅ matches (was `res.pagination` before, stays `res.pagination`)
- `pagination.totalPages` — ✅ matches (was `totalPages` before, stays `totalPages`)

Routes still using old format (not yet standardized):
- `dashboard.routes.js`
- `audit.routes.js`
- `reports.routes.js`
- `licenses.routes.js`
- `stock.routes.js`
- `maintenance.routes.js`
- `requests.routes.js`
- `employees.routes.js`
- `staff.routes.js`
- `departments.routes.js`
- `locations.routes.js`
