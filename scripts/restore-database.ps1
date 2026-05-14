param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile
)

$ErrorActionPreference = "Stop"

if (-not $env:DATABASE_URL) {
  throw "DATABASE_URL is required."
}

if (-not (Test-Path $BackupFile)) {
  throw "Backup file not found: $BackupFile"
}

if (-not (Get-Command pg_restore -ErrorAction SilentlyContinue)) {
  throw "pg_restore was not found on PATH. Install PostgreSQL client tools first."
}

pg_restore --clean --if-exists --no-owner --no-acl --dbname $env:DATABASE_URL $BackupFile

Write-Host "Restore completed from $BackupFile"
