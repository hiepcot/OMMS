# API Contract

## Current Style

The project currently has mixed response shapes.

Existing examples:

```json
{
  "data": [],
  "pagination": {}
}
```

```json
{
  "success": true
}
```

```json
{
  "error": "Message"
}
```

Recommended future standard:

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

Do not change all endpoints at once. Standardize gradually and preserve frontend compatibility.

## Employee Requests

Base path:

```text
/api/employee-requests
```

List requests:

```text
GET /api/employee-requests
```

Create request:

```text
POST /api/employee-requests
```

Create onboarding request body:

```json
{
  "type": "onboarding",
  "full_name": "New Employee",
  "position": "Operator",
  "department_name": "Production",
  "manager_name": "Team Leader",
  "manager_email": "leader@company.com",
  "mobile_phone": "",
  "office_phone": "",
  "start_date": "2026-05-13",
  "software_requirements": ["Office 365"],
  "other_requirements": ""
}
```

Complete onboarding:

```text
PUT /api/employee-requests/:id
```

Body:

```json
{
  "status": "Completed",
  "email": "new.employee@company.com",
  "provisioned_software": ["Office 365", "SAP"],
  "assigned_asset_ids": ["asset-uuid"],
  "it_notes": "Provisioned by IT"
}
```

Assignable devices:

```text
GET /api/employee-requests/assignable-assets
```

Returns a list of device rows eligible for onboarding assignment.

Employee lookup for offboarding:

```text
GET /api/employee-requests/lookup?q=<search>
```

Assets by employee email:

```text
GET /api/employee-requests/assets-by-email?email=<email>
```

## Licenses

Base path:

```text
/api/licenses
```

License list:

```text
GET /api/licenses
```

Department summary:

```text
GET /api/licenses/summary
```

Software summary:

```text
GET /api/licenses/software-summary
```

Software summary response:

```json
[
  {
    "software_name": "Office 365",
    "pools": 1,
    "total_seats": 210,
    "assigned_seats": 210,
    "available_seats": 0
  }
]
```

## Staff

Base path:

```text
/api/staff
```

Used by license/staff roster UI.

## Dashboard

Base path:

```text
/api/dashboard
```

Dashboard counts should query live source tables, especially `employees`, `staff_roster`, and `license_assignments`.

