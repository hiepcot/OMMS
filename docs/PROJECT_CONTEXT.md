# Project Context

## Product

This project is an IT inventory and operations system for multi-factory environments.

Main capabilities:

- IT inventory and asset management
- User management
- Requests and approval workflows
- Audit log
- Reports and dashboard
- Email notification
- QR code
- Depreciation
- License compliance
- Stock engine
- Factory MMS / CMMS
- Onboarding automation
- Multi-factory isolation
- i18n: English, Vietnamese, Lao

## Current Stack

- Frontend: React + Vite
- Backend: Node.js + Express
- Database: PostgreSQL
- Infrastructure: Docker, Render, GitHub
- Authentication: JWT currently
- Preferred future authentication: Azure AD / Microsoft Entra ID

## Local Development

Backend API:

```text
http://127.0.0.1:5000
```

Health check:

```text
http://127.0.0.1:5000/api/health
```

Frontend Vite app:

```text
http://127.0.0.1:5173
```

Prefer `127.0.0.1` over `localhost` in the in-app browser because `localhost` has intermittently refused connections.

## Important Runtime Notes

- Backend may need to be restarted after route/service changes.
- Frontend Vite dev server may stop when Node processes are restarted; verify port `5173`.
- Live database mode is used when `DATABASE_URL` is configured.
- The app has a dirty working tree during active development. Do not revert unrelated files without explicit approval.

## Current Stabilization Focus

Immediate priority is data correctness, especially around onboarding:

1. Employee creation must be reliable.
2. Staff roster must reflect completed onboarding.
3. License assignments must be queryable immediately.
4. Asset assignments must be created as relationships, not only cached on assets.
5. Reports must read source tables and relationships.
6. Audit log must record every business action.

