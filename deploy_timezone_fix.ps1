# TIMEZONE FIX DEPLOYMENT SCRIPT
# This script deploys the complete timezone fix to Azure

Write-Host "🚨 DEPLOYING TIMEZONE FIX TO AZURE" -ForegroundColor Red
Write-Host "====================================" -ForegroundColor Red
Write-Host "This will fix the timezone display issue where dates show 10 hours ahead" -ForegroundColor Yellow

# Step 1: Create Azure database backup
Write-Host "Step 1: Creating Azure database backup..." -ForegroundColor Yellow
$Env:PGPASSWORD = "Database1488#"
$Env:PGSSLMODE = "require"

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupFile = "azure_backup_before_timezone_fix_$timestamp.dump"

Write-Host "Creating backup: $backupFile" -ForegroundColor Gray
pg_dump --host=druginteractions.postgres.database.azure.com --username=druginteractions --dbname=druginteractions --port=5432 --format=c --verbose -f $backupFile

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Backup failed! Aborting deployment for safety." -ForegroundColor Red
    exit 1
}

Write-Host "✅ Azure database backed up to: $backupFile" -ForegroundColor Green

# Step 2: Apply database schema migration
Write-Host "Step 2: Applying database schema migration..." -ForegroundColor Yellow
Write-Host "Converting timestamp columns to timestamptz..." -ForegroundColor Gray

psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -f timezone_fix_migration.sql

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Database migration failed!" -ForegroundColor Red
    Write-Host "💡 You can restore from backup: $backupFile" -ForegroundColor Yellow
    exit 1
}

Write-Host "✅ Database schema migration completed" -ForegroundColor Green

# Step 3: Verify database changes
Write-Host "Step 3: Verifying database changes..." -ForegroundColor Yellow
psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -c "
SELECT 
    table_name, 
    column_name, 
    data_type 
FROM information_schema.columns 
WHERE column_name IN ('created_at', 'created_date', 'submitted_date', 'used_at', 'approval_date')
ORDER BY table_name, column_name;
"

# Step 4: Test timezone conversion
Write-Host "Step 4: Testing timezone conversion..." -ForegroundColor Yellow
psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -c "
SELECT 
    NOW() AT TIME ZONE 'UTC' as utc_time,
    NOW() AT TIME ZONE 'Australia/Sydney' as sydney_time,
    convert_to_user_timezone(NOW() AT TIME ZONE 'UTC', 'Australia/Sydney') as converted_time;
"

# Step 5: Deploy application
Write-Host "Step 5: Deploying application..." -ForegroundColor Yellow
git add .
git commit -m "Fix timezone issue: convert to timestamptz, store UTC, fix frontend double conversion"
npm run build
git push azure main:master

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Application deployment failed!" -ForegroundColor Red
    exit 1
}

Write-Host "🎉 TIMEZONE FIX DEPLOYMENT COMPLETE!" -ForegroundColor Green
Write-Host "📁 Backup saved as: $backupFile" -ForegroundColor Cyan
Write-Host "✅ Database schema updated to use timestamptz" -ForegroundColor Green
Write-Host "✅ Backend updated to store UTC timestamps" -ForegroundColor Green
Write-Host "✅ Frontend updated to prevent double timezone conversion" -ForegroundColor Green
Write-Host ""
Write-Host "🧪 TESTING RECOMMENDATIONS:" -ForegroundColor Yellow
Write-Host "1. Create a new referral at 11am AEST" -ForegroundColor White
Write-Host "2. Check that it shows as 11am on the dashboard (not 9pm)" -ForegroundColor White
Write-Host "3. Verify timezone conversion works for other timezones" -ForegroundColor White
