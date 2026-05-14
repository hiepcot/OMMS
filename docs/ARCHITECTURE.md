# Architecture

## Current Application Shape

The current backend is still mostly route-based:

```text
src/
  app.js
  config/
  jobs/
  middleware/
  routes/
  services/
  utils/
```

The first stabilization step moved employee request business logic out of the route file:

```text
src/routes/employee-requests.routes.js
src/services/employee-requests.service.js
```

This refactor is intentionally incremental. The project is not ready for a full module rewrite yet because several legacy screens still depend on compatibility fields such as `assets.assigned_user_id`, `assets` license pools, and `staff_roster`.

The desired long-term shape is:

```text
routes -> controller -> service -> repository/db
```

Current refactor status:

```text
employee-requests.routes.js
  -> thin Express adapter
  -> calls employee-requests.service.js

employee-requests.service.js
  -> owns onboarding/offboarding transaction
  -> owns assignable asset server-side rules
  -> still contains direct SQL/Knex access

next step
  -> extract repository/db functions
  -> then add transaction rollback tests
```

Recommended target module layout:

```text
src/
  core/
    auth/
    rbac/
    audit/
    notification/
    workflow/
    factory-scope/
  modules/
    inventory/
    operations/
    people/
    licenses/
    procurement/
    reporting/
  shared/
    db/
    utils/
    validators/
    constants/
    errors/
  app.js
```

## Current Key Backend Areas

- `src/app.js`: Express app composition and route registration.
- `src/middleware/auth.js`: JWT authentication and role authorization.
- `src/middleware/factory.js`: multi-factory scoping.
- `src/routes/assets.routes.js`: physical asset CRUD and personnel offboarding compatibility paths.
- `src/routes/employee-requests.routes.js`: thin route adapter for onboarding/offboarding requests.
- `src/services/employee-requests.service.js`: onboarding/offboarding business transaction.
- `src/routes/licenses.routes.js`: license compliance and reporting queries.
- `src/routes/dashboard.routes.js`: dashboard numbers.
- `src/services/sync.service.js`: repair/sync logic for completed onboarding relationships.

## Refactor Boundaries

Do refactor in this order:

1. Stabilize data correctness first.
2. Move business logic out of route files.
3. Move repeated query rules into service/repository helpers.
4. Add tests around transactions.
5. Split into domain modules only after behavior is stable.

Avoid:

- rewriting the whole UI before backend correctness is stable
- changing all API response shapes at once
- removing compatibility fields before current screens are migrated
- using frontend filtering as the source of truth for business rules

## Current Refactored Flow Example

Assignable onboarding devices now use backend source of truth:

```text
Requests.jsx
  -> api.getAssignableOnboardingAssets()
  -> GET /api/employee-requests/assignable-assets
  -> employee-requests.service.getAssignableAssets()
  -> shared backend assignment predicates
```

Onboarding completion validates selected assets again inside the backend transaction. The frontend list is convenience only, not authority.

## Current Key Frontend Areas

- `client/src/App.jsx`: route mounting.
- `client/src/api.js`: frontend API client.
- `client/src/pages/Requests.jsx`: IT requests, onboarding, offboarding UI.
- `client/src/pages/EmployeeRequests.jsx`: compatibility alias to `Requests`.
- `client/src/pages/Licenses.jsx`: license compliance, staff roster, software summary.
- `client/src/pages/Dashboard.jsx`: dashboard.
- `client/src/pages/Inventory.jsx`: asset inventory.

## Domain Boundary Principles

Do not mix these concepts:

- Employee != User Account
- Asset != Stock Item
- Asset Assignment != Asset Record
- License Entitlement != Software Master
- Request != Work Order
- Incident != Maintenance Task

Recommended core entities:

- `employees`: real company people
- `users`: login accounts
- `assets`: physical fixed assets
- `asset_assignments`: who is using what asset
- `items`: master catalog
- `stock_transactions`: inventory movement ledger
- `licenses` / current compatibility table `assets` with Software License category: license pools
- `license_assignments`: software assigned to employee/user

## Stock Engine Principle

Stock flow:

```text
Item Master -> Stock Transaction -> Inventory Balance
```

`stock_transactions` should be the source of truth for inventory movement. Balances should be derived or safely maintained from transactions.

## Multi-Factory Architecture

Factory isolation is enforced through `req.factoryId` and `factoryScope()`.

Rules:

- Normal users see only their factory data.
- Department managers should see factory/department scoped data.
- SuperAdmin can switch factory context.
- Shared categories can be global.
- Assets cannot be transferred between factories unless explicitly allowed.
