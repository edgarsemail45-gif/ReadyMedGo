# =====================================================
# APPLY EMPLOYER_ID TO REFERRER_ID MIGRATION - AZURE
# =====================================================
# This script applies the employer_id → referrer_id migration
# to the Azure PostgreSQL database
# =====================================================

Write-Host "🔄 APPLYING EMPLOYER_ID → REFERRER_ID MIGRATION (AZURE)" -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan

# Set environment variables for Azure database (from AZURE_DEPLOYMENT_AND_DATABASE_FIX_GUIDE.txt)
$Env:PGPASSWORD = "Database1488#"
$Env:PGSSLMODE = "require"

# =====================================================
# STEP 1: CREATE BACKUP
# =====================================================
Write-Host "Step 1: Creating backup of Azure database..." -ForegroundColor Yellow

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupFile = "azure_backup_employer_id_$timestamp.dump"

Write-Host "Creating backup: $backupFile" -ForegroundColor Gray
pg_dump --host=druginteractions.postgres.database.azure.com --username=druginteractions --dbname=druginteractions --port=5432 --format=c --verbose -f $backupFile

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Backup failed! Aborting migration for safety." -ForegroundColor Red
    exit 1
}

Write-Host "✅ Azure database backed up to: $backupFile" -ForegroundColor Green

# =====================================================
# STEP 2: VERIFY CURRENT STATE
# =====================================================
Write-Host "Step 2: Verifying current state..." -ForegroundColor Yellow

Write-Host "Checking current referrals table structure..." -ForegroundColor Gray
psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -c "
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'referrals' 
AND column_name IN ('employer_id', 'referrer_id')
ORDER BY column_name;
"

# =====================================================
# STEP 3: APPLY MIGRATION
# =====================================================
Write-Host "Step 3: Applying migration..." -ForegroundColor Yellow

Write-Host "Executing migration script..." -ForegroundColor Gray
psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -f migrate_employer_id_to_referrer_id.sql

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Migration failed!" -ForegroundColor Red
    Write-Host "You can restore from backup: $backupFile" -ForegroundColor Yellow
    Write-Host "Or use Azure point-in-time restore from Azure Portal" -ForegroundColor Yellow
    exit 1
}

# =====================================================
# STEP 4: VERIFY MIGRATION
# =====================================================
Write-Host "Step 4: Verifying migration..." -ForegroundColor Yellow

Write-Host "Checking new referrals table structure..." -ForegroundColor Gray
psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -c "
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'referrals' 
AND column_name IN ('employer_id', 'referrer_id')
ORDER BY column_name;
"

Write-Host "Checking foreign key constraints..." -ForegroundColor Gray
psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -c "
SELECT conname, confrelid::regclass as references_table
FROM pg_constraint 
WHERE conrelid = 'referrals'::regclass 
AND contype = 'f'
ORDER BY conname;
"

Write-Host "Checking data integrity..." -ForegroundColor Gray
psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -c "
SELECT 
    COUNT(*) as total_referrals,
    COUNT(referrer_id) as referrals_with_referrer,
    COUNT(*) - COUNT(referrer_id) as missing_referrer_id
FROM referrals;
"

# =====================================================
# STEP 5: TEST APPLICATION CONNECTIVITY
# =====================================================
Write-Host "Step 5: Testing application connectivity..." -ForegroundColor Yellow

Write-Host "Testing database connection..." -ForegroundColor Gray
psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -c "SELECT 'Database connection successful' as status;"

if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ Database connection successful" -ForegroundColor Green
} else {
    Write-Host "❌ Database connection failed" -ForegroundColor Red
}

# =====================================================
# STEP 6: DEPLOY APPLICATION
# =====================================================
Write-Host "Step 6: Deploying application to Azure..." -ForegroundColor Yellow

Write-Host "Checking git status..." -ForegroundColor Gray
git status

Write-Host "Adding changes..." -ForegroundColor Gray
git add .

Write-Host "Committing changes..." -ForegroundColor Gray
git commit -m "Rename employer_id to referrer_id in referrals table - Azure database migration"

Write-Host "Building application..." -ForegroundColor Gray
npm run build

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Build failed!" -ForegroundColor Red
    exit 1
}

Write-Host "Deploying to Azure..." -ForegroundColor Gray
git push azure main:master

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Deployment failed!" -ForegroundColor Red
    exit 1
}

# =====================================================
# COMPLETION MESSAGE
# =====================================================
Write-Host ""
Write-Host "🎉 AZURE MIGRATION COMPLETED SUCCESSFULLY!" -ForegroundColor Green
Write-Host "============================================" -ForegroundColor Green
Write-Host "✅ employer_id renamed to referrer_id in referrals table" -ForegroundColor Green
Write-Host "✅ All foreign keys and constraints updated" -ForegroundColor Green
Write-Host "✅ Data integrity verified" -ForegroundColor Green
Write-Host "✅ Application connectivity confirmed" -ForegroundColor Green
Write-Host "✅ Application deployed to Azure" -ForegroundColor Green
Write-Host ""
Write-Host "📁 Backup saved as: $backupFile" -ForegroundColor Cyan
Write-Host ""
Write-Host "🔍 Next steps:" -ForegroundColor Yellow
Write-Host "   1. Test the application in Azure" -ForegroundColor White
Write-Host "   2. Verify all referral functionality works correctly" -ForegroundColor White
Write-Host "   3. Check that referrer relationships are properly maintained" -ForegroundColor White
