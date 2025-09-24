-- Migration script to remove obsolete user_id column from assessments table
-- This script should be run on both local and Azure databases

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

-- Step 4: Check if any assessments have user_id but no referral_id
SELECT 'Assessments with user_id but no referral_id:' as info;
SELECT COUNT(*) as count
FROM assessments 
WHERE user_id IS NOT NULL AND referral_id IS NULL;

-- Step 5: Remove the user_id column
-- Only proceed if the above checks show that referral_id is properly populated
-- and user_id is not needed

-- Uncomment the following lines after verifying the above checks:
-- ALTER TABLE assessments DROP COLUMN IF EXISTS user_id;

-- Step 6: Verify the column was removed
-- SELECT 'Updated assessments table structure:' as info;
-- SELECT column_name, data_type, is_nullable 
-- FROM information_schema.columns 
-- WHERE table_name = 'assessments' 
-- ORDER BY ordinal_position;
