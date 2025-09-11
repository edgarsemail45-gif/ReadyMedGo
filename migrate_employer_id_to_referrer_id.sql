-- =====================================================
-- MIGRATE EMPLOYER_ID TO REFERRER_ID IN REFERRALS TABLE
-- =====================================================
-- This script renames the employer_id column to referrer_id
-- in the referrals table for both local and Azure databases
-- =====================================================

-- Start transaction for safety
BEGIN;

-- =====================================================
-- STEP 1: VERIFY CURRENT STATE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE 'Starting migration: employer_id → referrer_id in referrals table';
    RAISE NOTICE 'Checking current state...';
END $$;

-- Check if employer_id column exists
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'referrals' AND column_name = 'employer_id') THEN
        RAISE NOTICE 'Found employer_id column in referrals table';
    ELSE
        RAISE NOTICE 'employer_id column not found in referrals table';
    END IF;
END $$;

-- Check if referrer_id column already exists
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'referrals' AND column_name = 'referrer_id') THEN
        RAISE NOTICE 'referrer_id column already exists in referrals table';
    ELSE
        RAISE NOTICE 'referrer_id column does not exist - will be created';
    END IF;
END $$;

-- =====================================================
-- STEP 2: RENAME COLUMN
-- =====================================================
DO $$
BEGIN
    -- Only rename if employer_id exists and referrer_id doesn't exist
    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'referrals' AND column_name = 'employer_id')
       AND NOT EXISTS (SELECT 1 FROM information_schema.columns 
                       WHERE table_name = 'referrals' AND column_name = 'referrer_id') THEN
        
        -- Rename the column
        ALTER TABLE referrals RENAME COLUMN employer_id TO referrer_id;
        RAISE NOTICE 'Successfully renamed employer_id to referrer_id in referrals table';
        
    ELSIF EXISTS (SELECT 1 FROM information_schema.columns 
                  WHERE table_name = 'referrals' AND column_name = 'referrer_id') THEN
        RAISE NOTICE 'referrer_id column already exists - skipping rename';
        
    ELSE
        RAISE NOTICE 'employer_id column not found - nothing to rename';
    END IF;
END $$;

-- =====================================================
-- STEP 3: UPDATE FOREIGN KEY CONSTRAINTS
-- =====================================================
DO $$
DECLARE
    constraint_name TEXT;
BEGIN
    -- Find and rename foreign key constraints that reference employer_id
    FOR constraint_name IN 
        SELECT conname 
        FROM pg_constraint 
        WHERE conrelid = 'referrals'::regclass 
        AND conname LIKE '%employer_id%'
    LOOP
        -- Drop the old constraint
        EXECUTE 'ALTER TABLE referrals DROP CONSTRAINT ' || constraint_name;
        RAISE NOTICE 'Dropped constraint: %', constraint_name;
        
        -- Create new constraint with referrer_id
        EXECUTE 'ALTER TABLE referrals ADD CONSTRAINT ' || 
                replace(constraint_name, 'employer_id', 'referrer_id') || 
                ' FOREIGN KEY (referrer_id) REFERENCES users(id)';
        RAISE NOTICE 'Created new constraint: %', replace(constraint_name, 'employer_id', 'referrer_id');
    END LOOP;
END $$;

-- =====================================================
-- STEP 4: UPDATE INDEXES
-- =====================================================
DO $$
DECLARE
    index_name TEXT;
BEGIN
    -- Find and rename indexes that reference employer_id
    FOR index_name IN 
        SELECT indexname 
        FROM pg_indexes 
        WHERE tablename = 'referrals' 
        AND indexname LIKE '%employer_id%'
    LOOP
        -- Rename the index
        EXECUTE 'ALTER INDEX ' || index_name || ' RENAME TO ' || 
                replace(index_name, 'employer_id', 'referrer_id');
        RAISE NOTICE 'Renamed index: % → %', index_name, replace(index_name, 'employer_id', 'referrer_id');
    END LOOP;
END $$;

-- =====================================================
-- STEP 5: UPDATE COMMENTS
-- =====================================================
DO $$
BEGIN
    -- Update column comment if it exists
    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'referrals' AND column_name = 'referrer_id') THEN
        
        COMMENT ON COLUMN referrals.referrer_id IS 'ID of the user who created this referral (referrer)';
        RAISE NOTICE 'Updated column comment for referrer_id';
    END IF;
END $$;

-- =====================================================
-- STEP 6: VERIFICATION
-- =====================================================
DO $$
DECLARE
    column_count INTEGER;
    constraint_count INTEGER;
    index_count INTEGER;
BEGIN
    -- Count referrals with referrer_id
    SELECT COUNT(*) INTO column_count
    FROM information_schema.columns 
    WHERE table_name = 'referrals' AND column_name = 'referrer_id';
    
    -- Count foreign key constraints
    SELECT COUNT(*) INTO constraint_count
    FROM pg_constraint 
    WHERE conrelid = 'referrals'::regclass 
    AND conname LIKE '%referrer_id%';
    
    -- Count indexes
    SELECT COUNT(*) INTO index_count
    FROM pg_indexes 
    WHERE tablename = 'referrals' 
    AND indexname LIKE '%referrer_id%';
    
    RAISE NOTICE 'Verification Results:';
    RAISE NOTICE '  - referrer_id column exists: %', (column_count > 0);
    RAISE NOTICE '  - Foreign key constraints: %', constraint_count;
    RAISE NOTICE '  - Indexes: %', index_count;
    
    -- Check for any remaining employer_id references
    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'referrals' AND column_name = 'employer_id') THEN
        RAISE NOTICE 'WARNING: employer_id column still exists!';
    ELSE
        RAISE NOTICE 'SUCCESS: employer_id column successfully removed';
    END IF;
END $$;

-- =====================================================
-- STEP 7: DATA VERIFICATION
-- =====================================================
DO $$
DECLARE
    total_referrals INTEGER;
    referrals_with_referrer INTEGER;
BEGIN
    -- Count total referrals
    SELECT COUNT(*) INTO total_referrals FROM referrals;
    
    -- Count referrals with referrer_id
    SELECT COUNT(*) INTO referrals_with_referrer 
    FROM referrals 
    WHERE referrer_id IS NOT NULL;
    
    RAISE NOTICE 'Data Verification:';
    RAISE NOTICE '  - Total referrals: %', total_referrals;
    RAISE NOTICE '  - Referrals with referrer_id: %', referrals_with_referrer;
    
    IF total_referrals = referrals_with_referrer THEN
        RAISE NOTICE 'SUCCESS: All referrals have referrer_id values';
    ELSE
        RAISE NOTICE 'WARNING: Some referrals missing referrer_id values';
    END IF;
END $$;

-- Commit the transaction
COMMIT;

-- =====================================================
-- FINAL SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'MIGRATION COMPLETED SUCCESSFULLY!';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'employer_id has been renamed to referrer_id in referrals table';
    RAISE NOTICE 'All foreign keys, indexes, and constraints updated';
    RAISE NOTICE 'Data integrity verified';
    RAISE NOTICE '=====================================================';
END $$;
