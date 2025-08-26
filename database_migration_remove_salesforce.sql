-- Remove Salesforce Integration Migration
-- Remove Salesforce tracking fields from referrals table

-- Drop indexes first
DROP INDEX IF EXISTS idx_referrals_salesforce_sync_status;
DROP INDEX IF EXISTS idx_referrals_salesforce_id;

-- Remove Salesforce-related columns
ALTER TABLE referrals DROP COLUMN IF EXISTS salesforce_id;
ALTER TABLE referrals DROP COLUMN IF EXISTS salesforce_sync_status;
ALTER TABLE referrals DROP COLUMN IF EXISTS salesforce_sync_error;
ALTER TABLE referrals DROP COLUMN IF EXISTS last_sync_attempt;

-- Verify the columns are removed
-- This query should return 0 if the columns were successfully removed
SELECT COUNT(*) as remaining_salesforce_columns
FROM information_schema.columns 
WHERE table_name = 'referrals' 
  AND column_name IN ('salesforce_id', 'salesforce_sync_status', 'salesforce_sync_error', 'last_sync_attempt'); 