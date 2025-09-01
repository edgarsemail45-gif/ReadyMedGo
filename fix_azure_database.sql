-- Fix Azure Database Schema
-- This script adds missing columns and sets up proper branding structure

-- 1. Add company_id column to branding_settings table
ALTER TABLE branding_settings ADD COLUMN IF NOT EXISTS company_id INTEGER DEFAULT 1;

-- 2. Add company_id column to provider_clients table  
ALTER TABLE provider_clients ADD COLUMN IF NOT EXISTS company_id INTEGER DEFAULT 1;

-- 3. Add company_id column to provider_logos table
ALTER TABLE provider_logos ADD COLUMN IF NOT EXISTS company_id INTEGER DEFAULT 1;

-- 4. Insert default branding settings for ReadyMedGo (company_id = 1)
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

-- 5. Update existing records to have company_id = 1 if they don't have it
UPDATE branding_settings SET company_id = 1 WHERE company_id IS NULL;
UPDATE provider_clients SET company_id = 1 WHERE company_id IS NULL;
UPDATE provider_logos SET company_id = 1 WHERE company_id IS NULL;

-- 6. Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_branding_settings_company_id ON branding_settings(company_id);
CREATE INDEX IF NOT EXISTS idx_provider_clients_company_id ON provider_clients(company_id);
CREATE INDEX IF NOT EXISTS idx_provider_logos_company_id ON provider_logos(company_id);

-- 7. Verify the referrals are there
SELECT 'Referrals count:' as info, COUNT(*) as count FROM referrals;
SELECT 'Referrals details:' as info, id, first_name, last_name FROM referrals;
