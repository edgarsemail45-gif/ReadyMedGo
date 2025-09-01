# Azure Database Migration Script
# This script will run the database schema fix on your Azure database

Write-Host "🚀 Starting Azure Database Migration..." -ForegroundColor Green

# Set environment variables for Azure connection
$Env:PGPASSWORD = "Database1488#"
$Env:PGSSLMODE = "require"

Write-Host "📡 Connecting to Azure database..." -ForegroundColor Yellow

# Run the migration script on Azure
try {
    psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -f "azure_database_fix.sql"
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✅ Migration completed successfully!" -ForegroundColor Green
        Write-Host "🔍 Your Azure database should now have the correct schema" -ForegroundColor Green
    } else {
        Write-Host "❌ Migration failed with exit code: $LASTEXITCODE" -ForegroundColor Red
    }
} catch {
    Write-Host "❌ Error running migration: $_" -ForegroundColor Red
}

Write-Host "🏁 Migration process completed" -ForegroundColor Green
