# Onboarding Flow

## Required Business Flow

```text
HR / Admin creates onboarding request
        |
Manager / IT reviews
        |
Complete onboarding
        |
System creates Employee as source of truth
        |
System updates Staff Roster
        |
System provisions licenses
        |
System assigns assets
        |
Reports read from database relationships
        |
Audit log records all actions
```

## Completion Transaction

Onboarding completion must run as one database transaction:

```text
BEGIN

1. Create or update employee
2. Create or link user account if needed
3. Create or update staff_roster
4. Assign selected licenses/software
5. Assign selected assets
6. Write audit logs
7. Emit notification/events if needed

COMMIT
```

On failure:

```text
ROLLBACK
Return clear error
```

## Current Implementation

Backend:

- Route adapter: `src/routes/employee-requests.routes.js`
- Workflow service: `src/services/employee-requests.service.js`
- Assignable devices endpoint: `GET /api/employee-requests/assignable-assets`

Current backend refactor state:

- Route file is intentionally thin.
- Service owns the transaction.
- Assignable device rules are centralized in service logic.
- Repository extraction is the next backend refactor.

Frontend:

- Main UI: `client/src/pages/Requests.jsx`
- API client: `client/src/api.js`
- Compatibility alias: `client/src/pages/EmployeeRequests.jsx`

Current frontend refactor state:

- `Requests.jsx` is the only active onboarding/offboarding screen.
- `EmployeeRequests.jsx` is kept as an alias only to avoid old imports breaking.
- Frontend no longer decides which devices are assignable.
- Frontend asks the backend for assignable devices.

## Email Rules

On request creation:

- `manager_name`: team leader / reporting manager
- `manager_email`: manager email, should often already exist in users/staff

On completion:

- `email`: new employee company email

Do not use `manager_email` as the new employee account email.

## Asset Assignment Rules

The frontend must call:

```text
GET /api/employee-requests/assignable-assets
```

The backend decides which devices can be assigned.

Current backend eligibility rules:

- same factory scope
- `deleted_at IS NULL`
- `assigned_user_id IS NULL`
- `is_personnel != true`
- `item_type = 'asset'`
- category is not `Software License`
- status is not `Decommissioned`, `Wait Scrap`, `Scrapped`, `Disposed`, or `Lost`
- no active row exists in `asset_assignments`

Selected assets are submitted during completion:

```json
{
  "status": "Completed",
  "email": "new.employee@company.com",
  "provisioned_software": ["Office 365"],
  "assigned_asset_ids": ["asset-uuid"],
  "it_notes": "..."
}
```

The backend validates selected assets again inside the transaction.

This double validation is required. The list shown to IT may become stale if another user assigns an asset before completion.

## License Assignment Rules

Software selected during completion creates active rows in `license_assignments`.

Current compatibility behavior:

- license pools are stored in `assets`
- software category is `Software License`
- `quantity_assigned` is updated from active assignment counts
- reports query `license_assignments`

## Expected Result After Completion

- Employee appears in staff roster.
- Personnel count is correct.
- Office / license report includes employee.
- Assigned assets are linked correctly.
- Dashboard numbers are correct.
- Audit log shows related actions.

## Refactor Notes

Completed refactors:

- Moved onboarding/offboarding logic from route into service.
- Added `employees`, `asset_assignments`, and `license_assignments`.
- Added assignable asset endpoint.
- Removed duplicate frontend onboarding screen behavior.
- Added software license summary endpoint.
- Changed offboarding reclaimed device status to `In Storage` to match DB constraints.

Next refactors:

- Extract onboarding repository layer.
- Add rollback tests.
- Standardize onboarding API responses.
- Add explicit manager linking.
