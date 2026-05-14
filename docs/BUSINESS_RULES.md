# Business Rules

## People

- `employees` are the source of truth for real company people.
- `users` are login accounts.
- One employee may have one linked user account.
- A user account must not be confused with a person record.
- `manager_name` and `manager_email` on onboarding are reporting manager metadata, not the new employee email.
- The new employee email is entered during onboarding completion as the employee company email.

## Onboarding

- Onboarding completion is the single source of truth for creating a new employee.
- Completing onboarding must create or update:
  - `employees`
  - `users`
  - `staff_roster`
  - `asset_assignments` when devices are selected
  - `license_assignments` when software is selected
  - `audit_logs`
- The workflow must use a database transaction.
- If any required step fails, rollback the whole transaction and return a clear error.
- Do not silently skip roster, license, asset, or audit writes.

## Assets

- `assets` represent physical fixed assets or compatibility license pools.
- `asset_assignments` represent who is using an asset.
- `assets.assigned_user_id` is a compatibility/cache field only.
- Assignment history must live in `asset_assignments`.
- Assignable onboarding devices must:
  - belong to the selected factory
  - not be deleted
  - not be personnel records
  - not be software license records
  - not already have `assigned_user_id`
  - not have an active `asset_assignments` row
  - not be in `Decommissioned`, `Wait Scrap`, `Scrapped`, `Disposed`, or `Lost`
- Offboarding returns reclaimed devices to `In Storage`, because the live DB constraint does not allow `Available`.

## Licenses

- Software selected during onboarding creates `license_assignments`.
- Reports should count active `license_assignments`, not stale frontend counters.
- License pools are currently stored as `assets` under the `Software License` category for compatibility.
- Software summary should group by software name and show:
  - license pools
  - total seats
  - assigned seats
  - available seats

## Staff Roster

- Completed onboarding must create or update `staff_roster`.
- Staff roster should link back to:
  - `employees.employee_id`
  - `users.user_id`
  - personnel asset cache if needed by current UI
- Staff roster should not be manually treated as the only source of employee truth.

## Audit

- Audit log records are immutable.
- Never update existing audit records.
- Onboarding completion should log:
  - employee create/update
  - roster create/update
  - license assignment/provisioning
  - asset assignment
  - onboarding completed
- Offboarding should log completion and related asset/license/user changes where possible.

## Reporting

Reports must not depend on stale manually updated counters.

Bad:

```text
Update report_count manually after onboarding
```

Good:

```text
Reports query employees, staff_roster, asset_assignments, license_assignments, stock_transactions, work_orders.
```

If performance becomes slow, use a database view, materialized view, or scheduled refresh. Frontend-calculated reporting is not a source of truth.

