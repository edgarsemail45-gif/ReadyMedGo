# Azure Database Schema Fix

## Problem
Your Azure application is failing with the error:
```
error: column "company_id" does not exist
hint: 'Perhaps you meant to reference the column "users.company".'
```

## Root Cause
Your local development database has been updated to use `company_id` columns, but your Azure production database still has the old `client_id` columns. This creates a schema mismatch that breaks your application.

## Solution
I've created a comprehensive migration script that will:
1. Rename all `client_id` columns to `company_id`
2. Add missing `company_id` columns where needed
3. Set appropriate default values
4. Create necessary indexes
5. Insert default branding settings

## Files Created

### 1. `azure_database_fix.sql`
The main migration script that fixes all schema issues.

### 2. `test_azure_connection.sql`
A diagnostic script to check the current state of your Azure database.

### 3. `fix_azure_database.ps1`
A comprehensive PowerShell script that runs the entire fix process.

### 4. `run_azure_migration.ps1`
A simple PowerShell script for just running the migration.

## How to Fix Your Azure Database

### Option 1: Use the Comprehensive Script (Recommended)
```powershell
# Run this in PowerShell
.\fix_azure_database.ps1
```

This script will:
- Test the connection to Azure
- Show you the current database state
- Run the migration
- Verify the fix worked

### Option 2: Manual Step-by-Step
```powershell
# Set environment variables
$Env:PGPASSWORD = "Database1488#"
$Env:PGSSLMODE = "require"

# 1. First, check current state
psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -f "test_azure_connection.sql"

# 2. Run the migration
psql -U druginteractions -h druginteractions.postgres.database.azure.com -d drug_interactions -p 5432 -f "azure_database_fix.sql"
```

### Option 3: Quick Fix (if you just want to rename the column)
```powershell
$Env:PGPASSWORD = "Database1488#"
$Env:PGSSLMODE = "require"

psql -U druginteractions -h druginteractions.postgres.database.azure.com -d drug_interactions -p 5432 -c "
ALTER TABLE users RENAME COLUMN client_id TO company_id;
ALTER TABLE provider_clients RENAME COLUMN client_id TO company_id;
ALTER TABLE branding_settings RENAME COLUMN client_id TO company_id;
ALTER TABLE provider_logos RENAME COLUMN client_id TO company_id;
"
```

## What the Migration Does

1. **Column Renaming**: Converts all `client_id` columns to `company_id`
2. **Missing Columns**: Adds `company_id` columns where they don't exist
3. **Data Population**: Sets default `company_id = 1` for existing records
4. **Index Creation**: Creates performance indexes on `company_id` columns
5. **Branding Setup**: Inserts default ReadyMedGo branding settings
6. **OAuth Tables**: Fixes OAuth-related tables if they exist

## Verification

After running the migration, you should see:
- All tables have `company_id` columns
- No `client_id` columns remain
- Appropriate indexes are created
- Default branding settings are in place

## After the Fix

Once the database is fixed:

1. **Test your application** - it should no longer show the "company_id does not exist" error
2. **Deploy your changes**:
   ```bash
   git add .
   git commit -m "Fix Azure database schema - rename client_id to company_id"
   npm run build
   git push azure main:master
   ```
3. **Monitor the logs** to ensure no more database errors

## Troubleshooting

### If the migration fails:
1. Check your Azure database connection
2. Ensure you have the correct credentials
3. Verify the database exists and is accessible
4. Check if there are any permission issues

### If you still get errors after migration:
1. Run the verification queries manually
2. Check if all tables were updated
3. Ensure the application is using the correct column names

## Database Schema Comparison

| Table | Local (Correct) | Azure (Before Fix) | Azure (After Fix) |
|-------|----------------|-------------------|-------------------|
| users | `company_id` | `client_id` | `company_id` |
| provider_clients | `company_id` | `client_id` | `company_id` |
| branding_settings | `company_id` | `client_id` | `company_id` |
| provider_logos | `company_id` | `client_id` | `company_id` |
| oauth_app_config | `company_id` | `client_id` | `company_id` |
| oauth_credentials | `company_id` | `client_id` | `company_id` |

## Support

If you encounter any issues:
1. Check the PowerShell script output for error messages
2. Verify your Azure database connection details
3. Ensure you have the necessary permissions on the Azure database

The migration script is designed to be safe and will not delete any data - it only renames columns and adds missing ones.
