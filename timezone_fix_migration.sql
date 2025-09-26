-- TIMEZONE FIX MIGRATION SCRIPT
-- This script converts all timestamp columns to timestamptz to properly handle UTC storage

-- Step 1: Convert assessments table
ALTER TABLE assessments ALTER COLUMN created_date TYPE timestamptz USING created_date AT TIME ZONE 'UTC';
ALTER TABLE assessments ALTER COLUMN submitted_date TYPE timestamptz USING submitted_date AT TIME ZONE 'UTC';

-- Step 2: Convert referrals table  
ALTER TABLE referrals ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';
ALTER TABLE referrals ALTER COLUMN used_at TYPE timestamptz USING used_at AT TIME ZONE 'UTC';

-- Step 3: Convert approvals table
ALTER TABLE approvals ALTER COLUMN created_date TYPE timestamptz USING created_date AT TIME ZONE 'UTC';
ALTER TABLE approvals ALTER COLUMN approval_date TYPE timestamptz USING approval_date AT TIME ZONE 'UTC';

-- Step 4: Convert other tables with timestamps
ALTER TABLE audit_trail ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';
ALTER TABLE invoice_details ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';
ALTER TABLE invoice_generation_history ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';
ALTER TABLE oauth_credentials ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';
ALTER TABLE password_resets ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';
ALTER TABLE provider_clients ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';
ALTER TABLE provider_logos ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';
ALTER TABLE smtp_settings ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';
ALTER TABLE two_factor_codes ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';
ALTER TABLE two_factor_codes ALTER COLUMN expires_at TYPE timestamptz USING expires_at AT TIME ZONE 'UTC';
ALTER TABLE users ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';
ALTER TABLE xero_config ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';
ALTER TABLE xero_contact_mapping ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';

-- Step 5: Update the convert_to_user_timezone function to handle timestamptz properly
CREATE OR REPLACE FUNCTION convert_to_user_timezone(utc_timestamp timestamptz, user_timezone text)
RETURNS timestamptz AS $$
BEGIN
    -- If timezone is UTC or invalid, return as-is
    IF user_timezone IS NULL OR user_timezone = 'UTC' OR user_timezone = '' THEN
        RETURN utc_timestamp;
    END IF;

    -- Convert to user timezone
    BEGIN
        RETURN utc_timestamp AT TIME ZONE user_timezone;
    EXCEPTION WHEN OTHERS THEN
        -- Log the error and return UTC
        RAISE WARNING 'Invalid timezone % for timestamp conversion, using UTC', user_timezone;
        RETURN utc_timestamp;
    END;
END;
$$ LANGUAGE plpgsql;

-- Step 6: Verify the changes
SELECT 
    table_name, 
    column_name, 
    data_type 
FROM information_schema.columns 
WHERE column_name IN ('created_at', 'created_date', 'submitted_date', 'used_at', 'approval_date')
ORDER BY table_name, column_name;
