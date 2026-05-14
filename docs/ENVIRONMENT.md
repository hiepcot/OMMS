# Environment Variables

## Required In Production

| Variable | Purpose | Example |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL connection string. Enables live mode. | `postgresql://user:pass@host:5432/db` |
| `JWT_SECRET` | Secret used to sign and verify JWTs. Use a long random value. | `openssl rand -hex 32` |
| `NODE_ENV` | Runtime mode. | `production` |

## Server And URLs

| Variable | Purpose | Default |
| --- | --- | --- |
| `PORT` | Web port used by Render and other hosts. | unset |
| `API_PORT` | Local API port fallback when `PORT` is not set. | `3000` |
| `APP_URL` | Public app URL embedded in generated QR codes. | `http://localhost:3000` |
| `FRONTEND_URL` | External frontend origin for hosted deployments. | unset |
| `MOCK_MODE` | Force mock API routes when set to `true`. | inferred from missing `DATABASE_URL` |
| `ERROR_MONITOR_WEBHOOK_URL` | Optional webhook for production 500-level error events. | unset |

## Database Fallback

Used only when `DATABASE_URL` is not set:

| Variable | Default |
| --- | --- |
| `DB_HOST` | `localhost` |
| `DB_PORT` | `5432` |
| `DB_USER` | `vault_admin` |
| `DB_PASSWORD` | `vault_secret_2026` |
| `DB_NAME` | `vault_inventory` |

## Auth

| Variable | Purpose | Default |
| --- | --- | --- |
| `JWT_EXPIRES_IN` | JWT lifetime accepted by `jsonwebtoken`. | `7d` |

## Files

| Variable | Purpose | Default |
| --- | --- | --- |
| `UPLOAD_DIR` | Directory for uploaded documents/files. | `uploads` |
| `MAX_FILE_SIZE` | Upload limit in bytes. | `52428800` |

## Jobs

| Variable | Purpose | Default |
| --- | --- | --- |
| `TZ` | Timezone used by scheduled jobs. | `Asia/Ho_Chi_Minh` |
| `EOL_THRESHOLD_DAYS` | Days before EOL/warranty expiry to alert. | `60` |
| `EOL_CRON_SCHEDULE` | EOL scan cron expression. | `0 8 * * *` |
| `DECOMMISSION_RETENTION_YEARS` | Retention period for decommissioned assets. | `10` |
| `STOCK_INTEGRITY_CRON_ENABLED` | Set to `false` to disable stock integrity checks. | enabled |
| `STOCK_INTEGRITY_CRON_SCHEDULE` | Stock integrity cron expression. | `30 7 * * *` |

## LDAP / Active Directory

These can be overridden in the app settings UI after startup.

| Variable | Default |
| --- | --- |
| `LDAP_ENABLED` | `false` |
| `LDAP_URL` | `ldap://your-dc.company.local:389` |
| `LDAP_BASE_DN` | `DC=company,DC=local` |
| `LDAP_BIND_DN` | `CN=svc-vault,OU=ServiceAccounts,DC=company,DC=local` |
| `LDAP_BIND_PASSWORD` | empty |
| `LDAP_USER_SEARCH_BASE` | `OU=Users,DC=company,DC=local` |
| `LDAP_USER_FILTER` | `(&(objectClass=person)(sAMAccountName={{username}}))` |
| `LDAP_GROUP_SEARCH_BASE` | `OU=Groups,DC=company,DC=local` |
| `LDAP_GROUP_SUPERADMIN` | `IT-KineticVault-Admin` |
| `LDAP_GROUP_DEPTMANAGER` | `IT-KineticVault-Manager` |
| `LDAP_GROUP_EMPLOYEE` | `Domain Users` |
| `LDAP_TLS_REJECT_UNAUTH` | `true` |
| `LDAP_TIMEOUT` | `5000` |
| `COMPANY_DOMAIN` | `company.local` |

## Email

SMTP is stored in the database through Settings > Email & Alerts. When SMTP is not configured, notification delivery falls back to console mode.

`SMTP_HOST` is only used by system status checks to report whether SMTP appears configured.
