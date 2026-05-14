# Current Issues And Next Work

## Recently Fixed

Onboarding data consistency:

- Added `employees`, `asset_assignments`, and `license_assignments`.
- Onboarding completion now runs as a transaction.
- Staff roster is created/updated on completion.
- License assignments are created and queryable.
- Asset assignments are created and linked to employees/users.
- Audit logs are written for related onboarding actions.

Frontend and route cleanup:

- `EmployeeRequests.jsx` is now an alias to `Requests.jsx`.
- `Requests.jsx` is the active onboarding/offboarding UI.
- Removed frontend-only assignable asset filtering.
- Added backend source of truth for assignable onboarding devices.

License reporting:

- Added software summary by software name.
- Fixed `/api/licenses/summary` PostgreSQL grouping issue.
- Expanded `audit_logs.action` from `VARCHAR(30)` to `VARCHAR(100)`.

Offboarding:

- Reclaimed assets now move to `In Storage`, matching DB constraints.

Refactor work completed:

- Route-to-service extraction for employee requests.
- Centralized assignable onboarding device rules in backend.
- Frontend now consumes backend assignable device endpoint.
- `EmployeeRequests.jsx` was reduced to a compatibility alias.
- License department summary query was repaired.
- Software license summary was added.

Phase 0 hardening progress:

- Migration status tracking now reports applied migrations correctly.
- Added audit entries for category, department, location, user, profile, and password-management writes.
- Added focused stock service tests for ledger/balance/audit updates and negative-stock prevention.
- Latest verification: Jest, foundation verification, migration status, frontend build, and API smoke checks pass.

## Known Issues / Risks

API response format is inconsistent.

- ~~Some endpoints return raw arrays.~~ → **Partially fixed in session 11**
- ~~Some return `{ data, stats }`.~~
- ~~Some return `{ success }`.~~
- ~~Errors currently often return `{ error }`.~~
- **Status:** 6 core routes (assets, users, auth, items, profile, categories) now return `{ success, data, pagination? }` with `AppError` for errors.
- **Remaining:** dashboard, audit, reports, licenses, stock, maintenance, requests, employees, staff, departments, locations still use old format.
- Standardize gradually without breaking the frontend.

Business logic is still too large in service files.

- `employee-requests.service.js` now contains most workflow logic.
- Next step is repository extraction for DB access.
- The service still directly knows too much about tables and write ordering.

License pools are still represented as `assets`.

- This is kept for compatibility.
- Long-term target should separate `software_master`, license pools, and `license_assignments`.
- Current compatibility is acceptable short-term because existing screens already read license pools from `assets`.

Asset assignment compatibility fields still exist.

- `assets.assigned_user_id` is maintained for current UI.
- Source of truth should be `asset_assignments`.
- Reports and future screens should move toward `asset_assignments`.

Testing is weak.

- Jest now covers onboarding idempotency/rollback basics and stock transaction guardrails.
- Still need tests for offboarding, assignment transfer/return/lost/damaged routes, license repair/reporting, and frontend smoke flows.

Frontend text/i18n is inconsistent.

- Some strings are hardcoded.
- Some Vietnamese/Lao text has encoding artifacts.
- i18n cleanup should be separate from data correctness work.

## Recommended Next Refactor

1. Continue repository extraction for onboarding/offboarding table writes.

2. Continue API response standardization for remaining routes:
   - `requests.routes.js`, `employees.routes.js`, `staff.routes.js`
   - `licenses.routes.js`, `stock.routes.js`
   - `dashboard.routes.js`, `audit.routes.js`, `reports.routes.js`
   - `departments.routes.js`, `locations.routes.js`, `maintenance.routes.js`

3. Add integration tests with dedicated test database for onboarding rollback.

4. Add manager linking fields and validation.

5. Begin license domain split: `software_master`, `license_pools`, `license_assignments`.

## Manual Smoke Tests

After each onboarding/offboarding change:

1. Create onboarding request.
2. Complete with a unique new employee company email.
3. Select software.
4. Select an assignable device.
5. Verify staff roster.
6. Verify license software summary.
7. Verify asset assignment.
8. Verify dashboard numbers.
9. Verify audit log.
10. Offboard the employee and confirm assets move to `In Storage`.
