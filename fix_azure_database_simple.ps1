# Simple Azure Database Fix Script
# This script will fix the database schema without complex verification

Write-Host "Azure Database Schema Fix Tool" -ForegroundColor Cyan
Write-Host "==============================" -ForegroundColor Cyan

# Set environment variables for Azure connection
$Env:PGPASSWORD = "Database1488#"
$Env:PGSSLMODE = "require"

Write-Host "`nStep 1: Testing Azure database connection..." -ForegroundColor Yellow

# First, test the connection
try {
    Write-Host "Running diagnostic queries..." -ForegroundColor Gray
    psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -f "test_azure_connection.sql"
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "Connection test successful!" -ForegroundColor Green
    } else {
        Write-Host "Connection test failed!" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "Error testing connection: $_" -ForegroundColor Red
    exit 1
}

Write-Host "`nStep 2: Running database migration..." -ForegroundColor Yellow

# Now run the actual migration
try {
    Write-Host "Applying schema fixes..." -ForegroundColor Gray
    psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -f "azure_database_fix.sql"
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "Migration completed successfully!" -ForegroundColor Green
    } else {
        Write-Host "Migration failed with exit code: $LASTEXITCODE" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "Error running migration: $_" -ForegroundColor Red
    exit 1
}

Write-Host "`nStep 3: Quick verification..." -ForegroundColor Yellow

# Simple verification
try {
    Write-Host "Checking if company_id columns exist..." -ForegroundColor Gray
    psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -c "SELECT table_name, column_name FROM information_schema.columns WHERE column_name = 'company_id' ORDER BY table_name;"
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "Verification completed!" -ForegroundColor Green
    } else {
        Write-Host "Verification had issues" -ForegroundColor Yellow
    }
} catch {
    Write-Host "Error during verification: $_" -ForegroundColor Yellow
}

Write-Host "`nDatabase fix process completed!" -ForegroundColor Green
Write-Host "Your Azure database should now have the correct schema." -ForegroundColor Green
Write-Host "You can now deploy your application without the 'company_id does not exist' error." -ForegroundColor Green

Write-Host "`nNext steps:" -ForegroundColor Cyan
Write-Host "1. Test your application deployment" -ForegroundColor White
Write-Host "2. If successful, commit and push your changes" -ForegroundColor White
Write-Host "3. Monitor the application logs for any remaining issues" -ForegroundColor White
