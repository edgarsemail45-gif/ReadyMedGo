-- SMS Integration Migration Script
-- This script adds SMS functionality to the ReadyMedGo application

-- 1. Create SMS settings table (similar to smtp_settings)
CREATE TABLE IF NOT EXISTS sms_settings (
    id SERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL DEFAULT 'azure', -- 'azure', 'twilio', etc.
    account_sid VARCHAR(255), -- For Twilio
    auth_token TEXT, -- Encrypted
    phone_number VARCHAR(20), -- Sender phone number
    api_key TEXT, -- For Azure Communication Services
    endpoint_url VARCHAR(255), -- For Azure Communication Services
    is_active BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    company_name VARCHAR(255) -- Denormalized for easier querying
);

-- 2. Add phone number field to referrals table if it doesn't exist
ALTER TABLE referrals ADD COLUMN IF NOT EXISTS phone_number VARCHAR(20);
ALTER TABLE referrals ADD COLUMN IF NOT EXISTS communication_method VARCHAR(20) DEFAULT 'email'; -- 'email', 'sms', 'both'

-- 3. Add phone number field to users table if it doesn't exist
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_number VARCHAR(20);

-- 4. Create index for better performance
CREATE INDEX IF NOT EXISTS idx_sms_settings_company_id ON sms_settings(company_id);
CREATE INDEX IF NOT EXISTS idx_sms_settings_active ON sms_settings(is_active);
CREATE INDEX IF NOT EXISTS idx_referrals_phone ON referrals(phone_number);
CREATE INDEX IF NOT EXISTS idx_referrals_communication_method ON referrals(communication_method);

-- 5. Add phone number validation constraint
ALTER TABLE referrals ADD CONSTRAINT IF NOT EXISTS check_phone_format 
    CHECK (phone_number IS NULL OR phone_number ~ '^\+?[1-9]\d{1,14}$');

-- 6. Add communication method constraint
ALTER TABLE referrals ADD CONSTRAINT IF NOT EXISTS check_communication_method 
    CHECK (communication_method IN ('email', 'sms', 'both'));

-- 7. Update VALID_TABLES in server.js to include sms_settings
-- (This will be done in the server.js file)

COMMENT ON TABLE sms_settings IS 'SMS provider configuration for each company';
COMMENT ON COLUMN sms_settings.provider IS 'SMS provider: azure, twilio, etc.';
COMMENT ON COLUMN sms_settings.account_sid IS 'Twilio Account SID (encrypted)';
COMMENT ON COLUMN sms_settings.auth_token IS 'Twilio Auth Token (encrypted)';
COMMENT ON COLUMN sms_settings.phone_number IS 'Sender phone number in E.164 format';
COMMENT ON COLUMN sms_settings.api_key IS 'Azure Communication Services API key (encrypted)';
COMMENT ON COLUMN sms_settings.endpoint_url IS 'Azure Communication Services endpoint URL';
COMMENT ON COLUMN referrals.phone_number IS 'Recipient phone number in E.164 format';
COMMENT ON COLUMN referrals.communication_method IS 'How to send referral: email, sms, or both';
