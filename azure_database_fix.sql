-- Azure Database Schema Fix Script
-- This script will update your Azure database to match your local development schema
-- Run this on your Azure database to fix the "column company_id does not exist" error

-- 1. First, let's check what columns currently exist
DO $$
BEGIN
    RAISE NOTICE 'Checking current database schema...';
END $$;

-- 2. Rename client_id to company_id in users table (if it exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'client_id') THEN
        ALTER TABLE users RENAME COLUMN client_id TO company_id;
        RAISE NOTICE 'Renamed client_id to company_id in users table';
    ELSIF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'company_id') THEN
        RAISE NOTICE 'users table already has company_id column';
    ELSE
        RAISE NOTICE 'users table has neither client_id nor company_id column - this needs investigation';
    END IF;
END $$;

-- 3. Rename client_id to company_id in provider_clients table (if it exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'provider_clients' AND column_name = 'client_id') THEN
        ALTER TABLE provider_clients RENAME COLUMN client_id TO company_id;
        RAISE NOTICE 'Renamed client_id to company_id in provider_clients table';
    ELSIF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'provider_clients' AND column_name = 'company_id') THEN
        RAISE NOTICE 'provider_clients table already has company_id column';
    ELSE
        RAISE NOTICE 'provider_clients table has neither client_id nor company_id column - this needs investigation';
    END IF;
END $$;

-- 4. Rename client_id to company_id in branding_settings table (if it exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'branding_settings' AND column_name = 'client_id') THEN
        ALTER TABLE branding_settings RENAME COLUMN client_id TO company_id;
        RAISE NOTICE 'Renamed client_id to company_id in branding_settings table';
    ELSIF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'branding_settings' AND column_name = 'company_id') THEN
        RAISE NOTICE 'branding_settings table already has company_id column';
    ELSE
        RAISE NOTICE 'branding_settings table has neither client_id nor company_id column - this needs investigation';
    END IF;
END $$;

-- 5. Rename client_id to company_id in provider_logos table (if it exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'provider_logos' AND column_name = 'client_id') THEN
        ALTER TABLE provider_logos RENAME COLUMN client_id TO company_id;
        RAISE NOTICE 'Renamed client_id to company_id in provider_logos table';
    ELSIF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'provider_logos' AND column_name = 'company_id') THEN
        RAISE NOTICE 'provider_logos table already has company_id column';
    ELSE
        RAISE NOTICE 'provider_logos table has neither client_id nor company_id column - this needs investigation';
    END IF;
END $$;

-- 6. Add company_id column to users table if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'company_id') THEN
        ALTER TABLE users ADD COLUMN company_id INTEGER;
        RAISE NOTICE 'Added company_id column to users table';
    ELSE
        RAISE NOTICE 'users table already has company_id column';
    END IF;
END $$;

-- 7. Add company_id column to provider_clients table if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'provider_clients' AND column_name = 'company_id') THEN
        ALTER TABLE provider_clients ADD COLUMN company_id INTEGER;
        RAISE NOTICE 'Added company_id column to provider_clients table';
    ELSE
        RAISE NOTICE 'provider_clients table already has company_id column';
    END IF;
END $$;

-- 8. Add company_id column to branding_settings table if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'branding_settings' AND column_name = 'company_id') THEN
        ALTER TABLE branding_settings ADD COLUMN company_id INTEGER;
        RAISE NOTICE 'Added company_id column to branding_settings table';
    ELSE
        RAISE NOTICE 'branding_settings table already has company_id column';
    END IF;
END $$;

-- 9. Add company_id column to provider_logos table if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'provider_logos' AND column_name = 'company_id') THEN
        ALTER TABLE provider_logos ADD COLUMN company_id INTEGER;
        RAISE NOTICE 'Added company_id column to provider_logos table';
    ELSE
        RAISE NOTICE 'provider_logos table already has company_id column';
    END IF;
END $$;

-- 10. Set default company_id = 1 for existing records where it's NULL
UPDATE users SET company_id = 1 WHERE company_id IS NULL;
UPDATE provider_clients SET company_id = 1 WHERE company_id IS NULL;
UPDATE branding_settings SET company_id = 1 WHERE company_id IS NULL;
UPDATE provider_logos SET company_id = 1 WHERE company_id IS NULL;

-- 11. Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_users_company_id ON users(company_id);
CREATE INDEX IF NOT EXISTS idx_provider_clients_company_id ON provider_clients(company_id);
CREATE INDEX IF NOT EXISTS idx_branding_settings_company_id ON branding_settings(company_id);
CREATE INDEX IF NOT EXISTS idx_provider_logos_company_id ON provider_logos(company_id);

-- 12. Insert default branding settings for ReadyMedGo (company_id = 1) if they don't exist
INSERT INTO branding_settings (
    company_id,
    primary_colour,
    primary_colour_hover,
    primary_colour_dark,
    primary_colour_light,
    primary_colour_rgb,
    brand_bg,
    secondary_bg,
    logo_primary_color,
    logo_secondary_color,
    logo_shadow_color
) VALUES (
    1,
    '#ff6f00',
    '#ffa040', 
    '#cc5600',
    '#e1e1e1',
    '255, 111, 0',
    '#ffffff',
    '#f8f8f8',
    '#777777',
    '#777777',
    '#000000'
) ON CONFLICT (company_id) DO NOTHING;

-- 13. Verify the changes
SELECT 'Schema verification complete' as status;

-- 14. Show current schema state
SELECT 
    table_name,
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_name IN ('users', 'provider_clients', 'branding_settings', 'provider_logos')
    AND column_name IN ('company_id', 'client_id')
ORDER BY table_name, column_name;

-- 15. Check if any client_id columns still exist (should return 0 rows)
SELECT 
    table_name,
    column_name
FROM information_schema.columns 
WHERE column_name = 'client_id';

-- 16. Final verification - check that company_id columns exist
SELECT 
    table_name,
    column_name
FROM information_schema.columns 
WHERE column_name = 'company_id'
ORDER BY table_name;

-- 17. Check and fix OAuth table constraints if needed
DO $$
BEGIN
    -- Check if oauth_app_config table exists and has company_id
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'oauth_app_config') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'oauth_app_config' AND column_name = 'company_id') THEN
            ALTER TABLE oauth_app_config ADD COLUMN company_id INTEGER;
            RAISE NOTICE 'Added company_id column to oauth_app_config table';
        END IF;
    END IF;
    
    -- Check if oauth_credentials table exists and has company_id
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'oauth_credentials') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'oauth_credentials' AND column_name = 'company_id') THEN
            ALTER TABLE oauth_credentials ADD COLUMN company_id INTEGER;
            RAISE NOTICE 'Added company_id column to oauth_credentials table';
        END IF;
    END IF;
END $$;

-- 18. Set default company_id for OAuth tables if they exist
UPDATE oauth_app_config SET company_id = 1 WHERE company_id IS NULL;
UPDATE oauth_credentials SET company_id = 1 WHERE company_id IS NULL;

-- 19. Create indexes for OAuth tables
CREATE INDEX IF NOT EXISTS idx_oauth_app_config_company_id ON oauth_app_config(company_id);
CREATE INDEX IF NOT EXISTS idx_oauth_credentials_company_id ON oauth_credentials(company_id);

-- 20. Create password_resets table if it doesn't exist
CREATE TABLE IF NOT EXISTS password_resets (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    token VARCHAR(255) NOT NULL UNIQUE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Create indexes for password_resets table
CREATE INDEX IF NOT EXISTS idx_password_resets_token ON password_resets(token);
CREATE INDEX IF NOT EXISTS idx_password_resets_user_id ON password_resets(user_id);
CREATE INDEX IF NOT EXISTS idx_password_resets_expires_at ON password_resets(expires_at);

-- 21. Final comprehensive verification
SELECT 'Final verification:' as info;
SELECT 
    table_name,
    COUNT(*) as column_count
FROM information_schema.columns 
WHERE table_name IN ('users', 'provider_clients', 'branding_settings', 'provider_logos', 'oauth_app_config', 'oauth_credentials', 'password_resets')
    AND column_name = 'company_id'
GROUP BY table_name
ORDER BY table_name;
