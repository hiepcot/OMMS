# Database Backup And Restore

Use PostgreSQL custom-format backups so restores can cleanly rebuild schema and data.

## Prerequisites

- PostgreSQL client tools on `PATH` (`pg_dump` and `pg_restore`).
- `DATABASE_URL` set to the target database connection string.
- For production, create backups from a trusted terminal with access to the Render database URL.

## Create A Backup

```powershell
$env:DATABASE_URL = "postgresql://user:password@host:5432/database"
npm run db:backup
```

Backups are written to `backups/vault-YYYYMMDD-HHMMSS.dump` by default.

To choose another folder:

```powershell
npm run db:backup -- -OutputDir "D:\vault-backups"
```

## Restore A Backup

Restores are destructive for objects contained in the dump because the command uses `--clean --if-exists`.

```powershell
$env:DATABASE_URL = "postgresql://user:password@host:5432/database"
npm run db:restore -- -BackupFile "backups\vault-20260514-090000.dump"
```

After restore, run:

```powershell
npm run migrate:status
npm run verify:foundation
```

## Recommended Schedule

- Production: daily backup, keep at least 14 daily copies and 3 monthly copies.
- Before migrations or large imports: take an ad hoc backup.
- Test restore quarterly against a non-production database.
