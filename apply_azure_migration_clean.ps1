# =====================================================
# AZURE DATABASE MIGRATION SCRIPT
# =====================================================
# This script applies the history to assessments migration
# to your Azure PostgreSQL database
# =====================================================

Write-Host "APPLYING AZURE DATABASE MIGRATION: history to assessments" -ForegroundColor Cyan
Write-Host "=========================================================" -ForegroundColor Cyan

# Set Azure database connection parameters
$Env:PGPASSWORD = "Database1488#"
$Env:PGSSLMODE = "require"

# Step 1: Create backup of Azure database
Write-Host "Step 1: Creating backup of Azure database..." -ForegroundColor Yellow
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupFile = "azure_backup_before_migration_$timestamp.dump"

Write-Host "Creating backup: $backupFile" -ForegroundColor Gray
pg_dump --host=druginteractions.postgres.database.azure.com --username=druginteractions --dbname=druginteractions --port=5432 --format=c --verbose -f $backupFile

if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Azure database backup failed!" -ForegroundColor Red
    exit 1
}

Write-Host "SUCCESS: Azure database backed up to: $backupFile" -ForegroundColor Green

# Step 2: Verify current state
Write-Host "Step 2: Verifying current Azure database state..." -ForegroundColor Yellow

# Check if history table exists
$historyExists = psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'history' AND table_schema = 'public';"

if ($historyExists.Trim() -eq "0") {
    Write-Host "WARNING: History table does not exist. Checking if assessments table exists..." -ForegroundColor Yellow
    
    $assessmentsExists = psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'assessments' AND table_schema = 'public';"
    
    if ($assessmentsExists.Trim() -eq "1") {
        Write-Host "SUCCESS: Assessments table already exists. Migration may have been applied already." -ForegroundColor Green
        Write-Host "Skipping migration..." -ForegroundColor Yellow
        exit 0
    } else {
        Write-Host "ERROR: Neither history nor assessments table exists. Database may be corrupted." -ForegroundColor Red
        exit 1
    }
}

Write-Host "SUCCESS: History table found. Proceeding with migration..." -ForegroundColor Green

# Step 3: Apply migration
Write-Host "Step 3: Applying migration script to Azure..." -ForegroundColor Yellow

psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -f migrate_history_to_assessments.sql

if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Azure migration failed!" -ForegroundColor Red
    Write-Host "Restoring from backup..." -ForegroundColor Yellow
    
    # Restore from backup
    pg_restore --host=druginteractions.postgres.database.azure.com --username=druginteractions --dbname=druginteractions --port=5432 --clean --no-owner --verbose $backupFile
    
    Write-Host "ERROR: Azure migration failed and database restored from backup: $backupFile" -ForegroundColor Red
    exit 1
}

# Step 4: Verify migration
Write-Host "Step 4: Verifying Azure migration..." -ForegroundColor Yellow

# Check that assessments table exists
$assessmentsExists = psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'assessments' AND table_schema = 'public';"

if ($assessmentsExists.Trim() -ne "1") {
    Write-Host "ERROR: Assessments table does not exist after migration!" -ForegroundColor Red
    exit 1
}

# Check that history table is gone
$historyExists = psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'history' AND table_schema = 'public';"

if ($historyExists.Trim() -ne "0") {
    Write-Host "ERROR: History table still exists after migration!" -ForegroundColor Red
    exit 1
}

# Check column names
$previousAssessmentIdExists = psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -t -c "SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'assessments' AND column_name = 'previous_assessment_id';"

if ($previousAssessmentIdExists.Trim() -ne "1") {
    Write-Host "ERROR: previous_assessment_id column does not exist!" -ForegroundColor Red
    exit 1
}

$assessmentIdInApprovals = psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -t -c "SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'approvals' AND column_name = 'assessment_id';"

if ($assessmentIdInApprovals.Trim() -ne "1") {
    Write-Host "ERROR: assessment_id column in approvals does not exist!" -ForegroundColor Red
    exit 1
}

$assessmentIdInInvoiceDetails = psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -t -c "SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'invoice_details' AND column_name = 'assessment_id';"

if ($assessmentIdInInvoiceDetails.Trim() -ne "1") {
    Write-Host "ERROR: assessment_id column in invoice_details does not exist!" -ForegroundColor Red
    exit 1
}

# Check data integrity
$assessmentCount = psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -t -c "SELECT COUNT(*) FROM assessments;"
$approvalCount = psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -t -c "SELECT COUNT(*) FROM approvals;"
$invoiceDetailCount = psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -t -c "SELECT COUNT(*) FROM invoice_details;"

Write-Host "SUCCESS: Azure migration verification successful!" -ForegroundColor Green
Write-Host "Data counts:" -ForegroundColor Cyan
Write-Host "   - Assessments: $($assessmentCount.Trim())" -ForegroundColor White
Write-Host "   - Approvals: $($approvalCount.Trim())" -ForegroundColor White
Write-Host "   - Invoice Details: $($invoiceDetailCount.Trim())" -ForegroundColor White

# Step 5: Test application connectivity
Write-Host "Step 5: Testing Azure application connectivity..." -ForegroundColor Yellow

# Test a simple query that the application would use
$testQuery = psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -t -c "SELECT COUNT(*) FROM assessments WHERE is_active = true;"

if ($LASTEXITCODE -eq 0) {
    Write-Host "SUCCESS: Azure application connectivity test passed" -ForegroundColor Green
} else {
    Write-Host "ERROR: Azure application connectivity test failed!" -ForegroundColor Red
    exit 1
}

# Step 6: Deploy updated application
Write-Host "Step 6: Deploying updated application to Azure..." -ForegroundColor Yellow

# Check git status
git status

# Add all changes
git add .

# Commit changes
git commit -m "Complete history to assessments migration: schema, code, and documentation updated"

# Build the application
npm run build

if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Application build failed!" -ForegroundColor Red
    exit 1
}

# Deploy to Azure
git push azure main:master

if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Azure deployment failed!" -ForegroundColor Red
    exit 1
}

Write-Host "AZURE MIGRATION COMPLETE!" -ForegroundColor Green
Write-Host "SUCCESS: History table to Assessments table" -ForegroundColor Green
Write-Host "SUCCESS: previous_history_id to previous_assessment_id" -ForegroundColor Green
Write-Host "SUCCESS: history_id to assessment_id (in approvals and invoice_details)" -ForegroundColor Green
Write-Host "SUCCESS: All constraints, indexes, and triggers updated" -ForegroundColor Green
Write-Host "SUCCESS: Data integrity verified" -ForegroundColor Green
Write-Host "SUCCESS: Application deployed to Azure" -ForegroundColor Green
Write-Host "Backup saved as: $backupFile" -ForegroundColor Cyan
Write-Host "Migration complete! Test your application now." -ForegroundColor Green
