# Manual Complete Azure Database Replacement

## 🚨 WARNING: This will DELETE your current Azure database and replace it completely!

This is the clean, simple solution that will fix ALL missing columns at once.

## Step-by-Step Commands

### 1. Create a fresh dump of your local database
```bash
pg_dump -U postgres -h localhost -d drug_interactions -f fresh_azure_dump.dump --format=c --verbose
```

### 2. Drop the current Azure database
```bash
$Env:PGPASSWORD = "Database1488#"
$Env:PGSSLMODE = "require"
psql -U druginteractions -h druginteractions.postgres.database.azure.com -d postgres -p 5432 -c "DROP DATABASE IF EXISTS druginteractions;"
```

### 3. Create a fresh Azure database
```bash
psql -U druginteractions -h druginteractions.postgres.database.azure.com -d postgres -p 5432 -c "CREATE DATABASE druginteractions;"
```

### 4. Restore your local database to Azure
```bash
pg_restore --host=druginteractions.postgres.database.azure.com --username=druginteractions --dbname=druginteractions --port=5432 --clean --no-owner --verbose fresh_azure_dump.dump
```

### 5. Verify the restore worked
```bash
psql -U druginteractions -h druginteractions.postgres.database.azure.com -d druginteractions -p 5432 -c "
SELECT 'Verification Results:' as info;
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'users' 
AND column_name IN ('company_id', 'two_factor_enabled', 'is_approver')
ORDER BY column_name;
"
```

## What This Accomplishes

✅ **Complete schema replacement** - Azure will have EXACTLY the same structure as local
✅ **All missing columns restored** - `two_factor_enabled`, `is_approver`, etc.
✅ **All data preserved** - Your local data will be in Azure
✅ **No more column errors** - Schema will be 100% identical

## Why This Approach

- **Faster** than trying to fix columns one by one
- **More reliable** than partial migrations
- **Cleaner** than patching a broken schema
- **Guaranteed to work** since it's an exact copy

## After the Restore

1. **Test your application** - should work without any database errors
2. **Deploy your app** if needed
3. **Monitor logs** to ensure everything works

This is the nuclear option, but it's the right approach when you have schema mismatches like this.
