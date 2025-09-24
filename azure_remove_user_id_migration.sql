-- Azure Migration: Remove obsolete user_id column from assessments table
-- Run this on Azure PostgreSQL database

-- Step 1: Verify current state
SELECT 'Current assessments table structure:' as info;
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'assessments' 
ORDER BY ordinal_position;

-- Step 2: Check for any data in user_id column
SELECT 'Data in user_id column:' as info;
SELECT 
    CASE 
        WHEN user_id IS NULL THEN 'NULL values'
        WHEN user_id > 0 THEN 'Positive user IDs'
        WHEN user_id < 0 THEN 'Negative referral IDs'
        ELSE 'Other'
    END as user_id_type,
    COUNT(*) as count
FROM assessments 
GROUP BY 
    CASE 
        WHEN user_id IS NULL THEN 'NULL values'
        WHEN user_id > 0 THEN 'Positive user IDs'
        WHEN user_id < 0 THEN 'Negative referral IDs'
        ELSE 'Other'
    END;

-- Step 3: Verify referral_id is properly populated
SELECT 'Referral ID coverage:' as info;
SELECT 
    CASE 
        WHEN referral_id IS NULL THEN 'NULL referral_id'
        WHEN referral_id IS NOT NULL THEN 'Has referral_id'
    END as referral_id_status,
    COUNT(*) as count
FROM assessments 
GROUP BY 
    CASE 
        WHEN referral_id IS NULL THEN 'NULL referral_id'
        WHEN referral_id IS NOT NULL THEN 'Has referral_id'
    END;

-- Step 4: Remove the user_id column
ALTER TABLE assessments DROP COLUMN IF EXISTS user_id;

-- Step 5: Verify the column was removed
SELECT 'Updated assessments table structure:' as info;
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'assessments' 
ORDER BY ordinal_position;

-- Step 6: Test the usage count query
SELECT 'Testing usage count query:' as info;
SELECT r.company_id, COUNT(DISTINCT h.id) AS usage 
FROM referrals r 
LEFT JOIN assessments h ON h.referral_id = r.id 
WHERE r.is_archived IS NOT TRUE 
  AND h.submitted_date IS NOT NULL 
GROUP BY r.company_id;
