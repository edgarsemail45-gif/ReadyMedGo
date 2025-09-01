-- Migration Script: Rename all client_id columns to company_id
-- This aligns the database schema with the updated code

-- 1. Rename column in provider_clients table
ALTER TABLE provider_clients RENAME COLUMN client_id TO company_id;

-- 2. Rename column in users table  
ALTER TABLE users RENAME COLUMN client_id TO company_id;

-- 3. Rename column in branding_settings table (if it exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'branding_settings' AND column_name = 'client_id') THEN
        ALTER TABLE branding_settings RENAME COLUMN client_id TO company_id;
    END IF;
END $$;

-- 4. Rename column in provider_logos table (if it exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'provider_logos' AND column_name = 'client_id') THEN
        ALTER TABLE provider_logos RENAME COLUMN client_id TO company_id;
    END IF;
END $$;

-- 5. Update any foreign key constraints that reference the old column names
-- (PostgreSQL will handle this automatically when renaming columns)

-- 6. Verify the changes
SELECT 
    table_name,
    column_name,
    data_type
FROM information_schema.columns 
WHERE column_name IN ('company_id', 'client_id')
ORDER BY table_name, column_name;

-- 7. Check if any client_id columns still exist
SELECT 
    table_name,
    column_name
FROM information_schema.columns 
WHERE column_name = 'client_id';
