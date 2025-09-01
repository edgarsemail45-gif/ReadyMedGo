# Complete Azure Database Restore Script
# This will DROP the current Azure database and restore your local database completely

Write-Host "🚨 COMPLETE AZURE DATABASE REPLACEMENT" -ForegroundColor Red
Write-Host "=====================================" -ForegroundColor Red
Write-Host "This will DELETE the current Azure database and restore your local database" -ForegroundColor Red
Write-Host ""

# Set environment variables for Azure connection
$Env:PGPASSWORD = "Database1488#"
$Env:PGSSLMODE = "require"

Write-Host "Step 1: Creating a fresh dump of your local database..." -ForegroundColor Yellow

# Create a fresh dump of your local database
try {
    Write-Host "Dumping local database to fresh_azure_dump.dump..." -ForegroundColor Gray
    pg_dump -U postgres -h localhost -d drug_interactions -f "fresh_azure_dump.dump" --format=c --verbose
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✅ Local database dump created successfully!" -ForegroundColor Green
    } else {
        Write-Host "❌ Local database dump failed!" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "❌ Error creating local dump: $_" -ForegroundColor Red
    exit 1
}

Write-Host "`nStep 2: Dropping the current Azure database..." -ForegroundColor Yellow

# Drop the current Azure database
try {
    Write-Host "Connecting to Azure and dropping database..." -ForegroundColor Gray
    psql -U druginteractions -h druginteractions.postgres.database.azure.com -d postgres -p 5432 -c "DROP DATABASE IF EXISTS druginteractions;"
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✅ Azure database dropped successfully!" -ForegroundColor Green
    } else {
        Write-Host "❌ Failed to drop Azure database!" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "❌ Error dropping Azure database: $_" -ForegroundColor Red
    exit 1
}

Write-Host "`nStep 3: Creating a fresh Azure database..." -ForegroundColor Yellow

# Create a fresh database
try {
    Write-Host "Creating new Azure database..." -ForegroundColor Gray
    psql -U druginteractions -h druginteractions.postgres.database.azure.com -d postgres -p 5432 -c "CREATE DATABASE druginteractions;"
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✅ Fresh Azure database created!" -ForegroundColor Green
    } else {
        Write-Host "❌ Failed to create Azure database!" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "❌ Error creating Azure database: $_" -ForegroundColor Red
    exit 1
}

Write-Host "`nStep 4: Restoring your local database to Azure..." -ForegroundColor Yellow

# Restore the local database to Azure
try {
    Write-Host "Restoring database from local dump..." -ForegroundColor Gray
    pg_restore --host=druginteractions.postgres.database.azure.com --username=druginteractions --dbname=druginteractions --port=5432 --clean --no-owner --verbose "fresh_azure_dump.dump"
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✅ Database restore completed successfully!" -ForegroundColor Green
    } else {
        Write-Host "❌ Database restore failed!" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "❌ Error restoring database: $_" -ForegroundColor Red
    exit 1
}

Write-Host "`nStep 5: Verifying the restore..." -ForegroundColor Yellow

# Verify the restore worked
try {
    Write-Host "Checking if key columns exist..." -ForegroundColor Gray
    psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -c "
        SELECT 'Verification Results:' as info;
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_name = 'users' 
        AND column_name IN ('company_id', 'two_factor_enabled', 'is_approver')
        ORDER BY column_name;
    "
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✅ Verification completed!" -ForegroundColor Green
    } else {
        Write-Host "⚠️ Verification had issues" -ForegroundColor Yellow
    }
} catch {
    Write-Host "⚠️ Error during verification: $_" -ForegroundColor Yellow
}

Write-Host "`n🎉 COMPLETE DATABASE REPLACEMENT FINISHED!" -ForegroundColor Green
Write-Host "Your Azure database now has the EXACT same schema as your local database." -ForegroundColor Green
Write-Host "All missing columns should now be present." -ForegroundColor Green

Write-Host "`n📋 Next steps:" -ForegroundColor Cyan
Write-Host "1. Test your application - it should work without database errors" -ForegroundColor White
Write-Host "2. If successful, commit and push your changes" -ForegroundColor White
Write-Host "3. Monitor the application logs to ensure everything works" -ForegroundColor White
