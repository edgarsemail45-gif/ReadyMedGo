-- Timezone Support Migration
-- This script adds timezone functionality for users to display dates in their local timezone

-- Step 1: Add timezone column to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS timezone TEXT DEFAULT 'UTC';

-- Step 2: Add timezone column to clients table (for company-wide timezone settings)
ALTER TABLE clients ADD COLUMN IF NOT EXISTS timezone TEXT DEFAULT 'UTC';

-- Step 3: Create a function to convert UTC timestamps to user timezone
CREATE OR REPLACE FUNCTION convert_to_user_timezone(
    utc_timestamp TIMESTAMP WITH TIME ZONE,
    user_timezone TEXT DEFAULT 'UTC'
) RETURNS TIMESTAMP WITH TIME ZONE AS $$
BEGIN
    -- If timezone is UTC or invalid, return as-is
    IF user_timezone IS NULL OR user_timezone = 'UTC' OR user_timezone = '' THEN
        RETURN utc_timestamp;
    END IF;
    
    -- Try to convert to user timezone, fallback to UTC if invalid
    BEGIN
        RETURN utc_timestamp AT TIME ZONE user_timezone;
    EXCEPTION WHEN OTHERS THEN
        -- Log the error and return UTC
        RAISE WARNING 'Invalid timezone % for timestamp conversion, using UTC', user_timezone;
        RETURN utc_timestamp;
    END;
END;
$$ LANGUAGE plpgsql;

-- Step 4: Create a function to get user's timezone
CREATE OR REPLACE FUNCTION get_user_timezone(user_id INTEGER) RETURNS TEXT AS $$
DECLARE
    user_tz TEXT;
    company_tz TEXT;
BEGIN
    -- First try to get user's personal timezone
    SELECT timezone INTO user_tz FROM users WHERE id = user_id;
    
    -- If user has no timezone set, get company timezone
    IF user_tz IS NULL OR user_tz = 'UTC' OR user_tz = '' THEN
        SELECT c.timezone INTO company_tz 
        FROM users u 
        JOIN clients c ON u.client_id = c.id 
        WHERE u.id = user_id;
        
        -- Return company timezone or UTC as fallback
        RETURN COALESCE(company_tz, 'UTC');
    END IF;
    
    RETURN user_tz;
END;
$$ LANGUAGE plpgsql;

-- Step 5: Create indexes for timezone columns
CREATE INDEX IF NOT EXISTS idx_users_timezone ON users(timezone);
CREATE INDEX IF NOT EXISTS idx_clients_timezone ON clients(timezone);

-- Step 6: Add comments for documentation
COMMENT ON COLUMN users.timezone IS 'User''s preferred timezone (e.g., America/New_York, Europe/London, Australia/Sydney)';
COMMENT ON COLUMN clients.timezone IS 'Company-wide default timezone setting';
COMMENT ON FUNCTION convert_to_user_timezone IS 'Converts UTC timestamp to user timezone with fallback to UTC';
COMMENT ON FUNCTION get_user_timezone IS 'Gets user timezone, falling back to company timezone if not set';

-- Step 7: Update existing users to have a default timezone if they don't have one
UPDATE users SET timezone = 'UTC' WHERE timezone IS NULL OR timezone = '';

-- Step 8: Update existing clients to have a default timezone if they don't have one
UPDATE clients SET timezone = 'UTC' WHERE timezone IS NULL OR timezone = '';

-- Display the new structure
SELECT 'Timezone migration completed successfully!' as status;
