-- Cleanup Migration: Remove Old Site Columns
-- Since there's no live data, we can clean up the structure completely

-- Step 1: Remove old site columns from users table
ALTER TABLE users DROP COLUMN IF EXISTS site;

-- Step 2: Remove old site columns from referrals table  
ALTER TABLE referrals DROP COLUMN IF EXISTS site;

-- Step 3: Verify the new structure
SELECT 'Old site columns removed successfully!' as status;
SELECT 'Users table structure:' as info;
\d users;
SELECT 'Referrals table structure:' as info;
\d referrals;
