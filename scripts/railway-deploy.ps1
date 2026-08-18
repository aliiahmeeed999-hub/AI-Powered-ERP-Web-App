# Deploy INFO JOB ERP to Railway directly from this folder (no GitHub required).
# Run from project root:  .\scripts\railway-deploy.ps1

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..

Write-Host "=== Railway local deploy ===" -ForegroundColor Cyan
Write-Host "Project folder: $(Get-Location)" -ForegroundColor Gray

# 1. Login (opens browser once)
$whoami = npx railway whoami 2>&1
if ($LASTEXITCODE -ne 0) {
  Write-Host "`nStep 1: Login to Railway (browser will open)..." -ForegroundColor Yellow
  npx railway login
}

# 2. Link or create project
if (-not (Test-Path ".railway")) {
  Write-Host "`nStep 2: Create or link a Railway project..." -ForegroundColor Yellow
  npx railway init
} else {
  Write-Host "`nStep 2: Already linked to a Railway project (.railway exists)" -ForegroundColor Green
}

# 3. Remind about Postgres + env vars
Write-Host @"

Step 3: In Railway dashboard (or CLI), ensure you have:
  - PostgreSQL database added to the same project
  - DATABASE_URL linked to this service
  - NODE_ENV=production
  - JWT_SECRET and JWT_REFRESH_SECRET (32+ chars each)
  - SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM

  Dashboard:  npm run railway:open
  Add Postgres: npx railway add --database postgres

"@ -ForegroundColor Yellow

$confirm = Read-Host "Continue deploy from this folder? (y/n)"
if ($confirm -ne "y") {
  Write-Host "Cancelled." -ForegroundColor Red
  exit 0
}

# 4. Deploy current folder via Dockerfile
Write-Host "`nStep 4: Uploading and building from local folder..." -ForegroundColor Yellow
npx railway up --detach

Write-Host @"

Deploy started. Monitor logs with:  npm run railway:logs
Generate public URL: Railway dashboard -> your service -> Settings -> Networking -> Generate Domain
Seed database (first time):       npm run railway:seed

"@ -ForegroundColor Green
