# ═══════════════════════════════════════════════════════
# The Kinetic Vault — Setup & Run Script
# Chạy file này bằng: .\setup_and_run.ps1
# ═══════════════════════════════════════════════════════

$projectRoot = "c:\Users\hiepc\IT inventory\the-kinetic-vault-main"
$clientDir   = "$projectRoot\client"

Write-Host ""
Write-Host "⚡ The Kinetic Vault — Setup Script" -ForegroundColor Cyan
Write-Host "═" * 50 -ForegroundColor DarkGray
Write-Host ""

# ─── 1. Backend dependencies ────────────────────────────
Write-Host "📦 [1/4] Cài backend dependencies (bao gồm qrcode)..." -ForegroundColor Yellow
Set-Location $projectRoot
npm install
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ npm install (backend) thất bại!" -ForegroundColor Red
    exit 1
}
Write-Host "✅ Backend dependencies OK" -ForegroundColor Green
Write-Host ""

# ─── 2. Client (frontend) dependencies ─────────────────
Write-Host "📦 [2/4] Cài frontend dependencies..." -ForegroundColor Yellow
Set-Location $clientDir
npm install
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ npm install (client) thất bại!" -ForegroundColor Red
    exit 1
}
Write-Host "✅ Frontend dependencies OK" -ForegroundColor Green
Write-Host ""

# ─── 3. Database Migration ──────────────────────────────
Write-Host "🗄️  [3/4] Chạy database migrations..." -ForegroundColor Yellow
Set-Location $projectRoot

# Load .env để lấy DATABASE_URL
$envFile = "$projectRoot\.env"
if (Test-Path $envFile) {
    Get-Content $envFile | ForEach-Object {
        if ($_ -match "^\s*([^#][^=]+)=(.+)$") {
            $key   = $matches[1].Trim()
            $value = $matches[2].Trim()
            [System.Environment]::SetEnvironmentVariable($key, $value, "Process")
        }
    }
    Write-Host "  ✅ .env loaded" -ForegroundColor DarkGreen
} else {
    Write-Host "  ⚠️  Không tìm thấy .env — bỏ qua migration (MOCK_MODE)" -ForegroundColor Yellow
}

$dbUrl = [System.Environment]::GetEnvironmentVariable("DATABASE_URL", "Process")
if ($dbUrl) {
    Write-Host "  📡 DATABASE_URL detected — running migrations..." -ForegroundColor DarkGreen
    node src/config/migrate.js
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  ⚠️  Migration có lỗi (có thể đã chạy rồi — tiếp tục)" -ForegroundColor Yellow
    } else {
        Write-Host "✅ Migrations OK" -ForegroundColor Green
    }
} else {
    Write-Host "  ℹ️  DATABASE_URL không có — chạy ở MOCK_MODE, bỏ qua migration" -ForegroundColor Cyan
}
Write-Host ""

# ─── 4. Client Build Check ──────────────────────────────
Write-Host "🔨 [4/4] Kiểm tra build frontend..." -ForegroundColor Yellow
Set-Location $clientDir
npm run build 2>&1 | Select-Object -Last 10
if ($LASTEXITCODE -ne 0) {
    Write-Host "⚠️  Build có cảnh báo — kiểm tra lại" -ForegroundColor Yellow
} else {
    Write-Host "✅ Frontend build OK" -ForegroundColor Green
}
Write-Host ""

# ─── Done ───────────────────────────────────────────────
Write-Host "═" * 50 -ForegroundColor DarkGray
Write-Host ""
Write-Host "🎉 Setup hoàn tất! Để chạy dự án:" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Terminal 1 (Backend):"  -ForegroundColor White
Write-Host "  cd '$projectRoot'" -ForegroundColor DarkGray
Write-Host "  npm run dev" -ForegroundColor Green
Write-Host ""
Write-Host "  Terminal 2 (Frontend):" -ForegroundColor White
Write-Host "  cd '$clientDir'" -ForegroundColor DarkGray
Write-Host "  npm run dev" -ForegroundColor Green
Write-Host ""
Write-Host "  Sau đó mở: http://localhost:5173" -ForegroundColor Cyan
Write-Host ""
