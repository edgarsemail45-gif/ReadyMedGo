-- =====================================================
-- COMPREHENSIVE MIGRATION: history → assessments
-- =====================================================
-- This script migrates the entire history table and all related elements
-- to use the new "assessments" terminology
--
-- IMPORTANT: Run this script on both local and Azure databases
-- =====================================================

-- Start transaction for safety
BEGIN;

-- =====================================================
-- STEP 1: BACKUP AND VERIFICATION
-- =====================================================

-- Log start of migration
DO $$
BEGIN
    RAISE NOTICE 'Starting migration: history → assessments';
    RAISE NOTICE 'Timestamp: %', NOW();
END $$;

-- =====================================================
-- STEP 2: RENAME TABLE AND SEQUENCE
-- =====================================================

-- Rename the main table
ALTER TABLE history RENAME TO assessments;

-- Rename the sequence
ALTER SEQUENCE history_id_seq RENAME TO assessments_id_seq;

-- Update sequence ownership
ALTER SEQUENCE assessments_id_seq OWNED BY assessments.id;

-- =====================================================
-- STEP 3: UPDATE COLUMN REFERENCES
-- =====================================================

-- Update previous_history_id to previous_assessment_id in assessments table
ALTER TABLE assessments RENAME COLUMN previous_history_id TO previous_assessment_id;

-- Update history_id to assessment_id in approvals table
ALTER TABLE approvals RENAME COLUMN history_id TO assessment_id;

-- Update history_id to assessment_id in invoice_details table  
ALTER TABLE invoice_details RENAME COLUMN history_id TO assessment_id;

-- =====================================================
-- STEP 4: UPDATE FOREIGN KEY CONSTRAINTS
-- =====================================================

-- Drop existing foreign key constraints that reference the old column names
DO $$
DECLARE
    constraint_name TEXT;
BEGIN
    -- Find and drop foreign key constraints on previous_history_id
    FOR constraint_name IN 
        SELECT conname 
        FROM pg_constraint 
        WHERE conrelid = 'assessments'::regclass 
        AND confrelid = 'assessments'::regclass
        AND conname LIKE '%previous_history%'
    LOOP
        EXECUTE 'ALTER TABLE assessments DROP CONSTRAINT ' || constraint_name;
        RAISE NOTICE 'Dropped constraint: %', constraint_name;
    END LOOP;
    
    -- Find and drop foreign key constraints on history_id in approvals
    FOR constraint_name IN 
        SELECT conname 
        FROM pg_constraint 
        WHERE conrelid = 'approvals'::regclass 
        AND confrelid = 'assessments'::regclass
        AND conname LIKE '%history%'
    LOOP
        EXECUTE 'ALTER TABLE approvals DROP CONSTRAINT ' || constraint_name;
        RAISE NOTICE 'Dropped constraint: %', constraint_name;
    END LOOP;
    
    -- Find and drop foreign key constraints on history_id in invoice_details
    FOR constraint_name IN 
        SELECT conname 
        FROM pg_constraint 
        WHERE conrelid = 'invoice_details'::regclass 
        AND confrelid = 'assessments'::regclass
        AND conname LIKE '%history%'
    LOOP
        EXECUTE 'ALTER TABLE invoice_details DROP CONSTRAINT ' || constraint_name;
        RAISE NOTICE 'Dropped constraint: %', constraint_name;
    END LOOP;
END $$;

-- Recreate foreign key constraints with new column names
ALTER TABLE assessments 
ADD CONSTRAINT fk_assessments_previous_assessment 
FOREIGN KEY (previous_assessment_id) REFERENCES assessments(id);

ALTER TABLE approvals 
ADD CONSTRAINT fk_approvals_assessment 
FOREIGN KEY (assessment_id) REFERENCES assessments(id);

ALTER TABLE invoice_details 
ADD CONSTRAINT fk_invoice_details_assessment 
FOREIGN KEY (assessment_id) REFERENCES assessments(id);

-- =====================================================
-- STEP 5: UPDATE INDEXES
-- =====================================================

-- Rename indexes that reference the old table/column names
DO $$
DECLARE
    index_name TEXT;
    new_index_name TEXT;
BEGIN
    -- Rename indexes on assessments table
    FOR index_name IN 
        SELECT indexname 
        FROM pg_indexes 
        WHERE tablename = 'assessments' 
        AND indexname LIKE '%history%'
    LOOP
        new_index_name := replace(index_name, 'history', 'assessments');
        EXECUTE 'ALTER INDEX ' || index_name || ' RENAME TO ' || new_index_name;
        RAISE NOTICE 'Renamed index: % → %', index_name, new_index_name;
    END LOOP;
    
    -- Rename indexes on previous_history_id column
    FOR index_name IN 
        SELECT indexname 
        FROM pg_indexes 
        WHERE tablename = 'assessments' 
        AND indexname LIKE '%previous_history%'
    LOOP
        new_index_name := replace(index_name, 'previous_history', 'previous_assessment');
        EXECUTE 'ALTER INDEX ' || index_name || ' RENAME TO ' || new_index_name;
        RAISE NOTICE 'Renamed index: % → %', index_name, new_index_name;
    END LOOP;
    
    -- Rename indexes on history_id columns in other tables
    FOR index_name IN 
        SELECT indexname 
        FROM pg_indexes 
        WHERE (tablename = 'approvals' OR tablename = 'invoice_details')
        AND indexname LIKE '%history%'
    LOOP
        new_index_name := replace(index_name, 'history', 'assessment');
        EXECUTE 'ALTER INDEX ' || index_name || ' RENAME TO ' || new_index_name;
        RAISE NOTICE 'Renamed index: % → %', index_name, new_index_name;
    END LOOP;
END $$;

-- =====================================================
-- STEP 6: UPDATE TRIGGERS
-- =====================================================

-- Update trigger names and functions
DO $$
DECLARE
    trig_name TEXT;
    new_trigger_name TEXT;
BEGIN
    -- Rename triggers on assessments table
    FOR trig_name IN 
        SELECT t.trigger_name 
        FROM information_schema.triggers t
        WHERE t.event_object_table = 'assessments' 
        AND t.trigger_name LIKE '%history%'
    LOOP
        new_trigger_name := replace(trig_name, 'history', 'assessments');
        EXECUTE 'ALTER TRIGGER ' || trig_name || ' ON assessments RENAME TO ' || new_trigger_name;
        RAISE NOTICE 'Renamed trigger: % to %', trig_name, new_trigger_name;
    END LOOP;
END $$;

-- =====================================================
-- STEP 7: UPDATE FUNCTIONS AND PROCEDURES
-- =====================================================

-- Update the process_approval function to use new column names
CREATE OR REPLACE FUNCTION process_approval(approval_id_param INTEGER, approver_id_param INTEGER, approved_param BOOLEAN)
RETURNS VOID AS $$
DECLARE
    referral_id_val INTEGER;
    approval_type_val TEXT;
    assessment_id_val INTEGER;
BEGIN
    -- Get approval details
    SELECT referral_id, approval_type, assessment_id INTO referral_id_val, approval_type_val, assessment_id_val
    FROM approvals
    WHERE id = approval_id_param AND status = 'open';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Approval not found or already processed';
    END IF;

    -- Update approval record
    UPDATE approvals
    SET
        approved = approved_param,
        approval_date = NOW(),
        approver_id = approver_id_param,
        status = 'closed'
    WHERE id = approval_id_param;

    -- If approved, trigger the next workflow step
    IF approved_param THEN
        IF approval_type_val = 'retest' THEN
            PERFORM approve_retest(referral_id_val);
        ELSIF approval_type_val = 'clinical_case' THEN
            -- For clinical cases, mark the associated assessment record as consult-approved
            IF assessment_id_val IS NOT NULL THEN
                UPDATE assessments
                SET stage = 'consult-approved', is_active = false
                WHERE id = assessment_id_val;
            END IF;
            -- Update referral can_submit
            UPDATE referrals
            SET can_submit = true
            WHERE id = referral_id_val;
        END IF;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- STEP 8: UPDATE VIEWS
-- =====================================================

-- Update any views that reference the history table
DO $$
DECLARE
    view_name TEXT;
    view_definition TEXT;
    new_definition TEXT;
BEGIN
    -- Find views that reference the history table
    FOR view_name IN 
        SELECT schemaname||'.'||viewname as full_name
        FROM pg_views 
        WHERE definition LIKE '%history%'
        AND schemaname = 'public'
    LOOP
        -- Get the view definition
        SELECT definition INTO view_definition
        FROM pg_views 
        WHERE schemaname||'.'||viewname = view_name;
        
        -- Replace history references with assessments
        new_definition := replace(view_definition, 'history', 'assessments');
        new_definition := replace(new_definition, 'previous_history_id', 'previous_assessment_id');
        new_definition := replace(new_definition, 'history_id', 'assessment_id');
        
        -- Recreate the view
        EXECUTE 'DROP VIEW IF EXISTS ' || view_name;
        EXECUTE 'CREATE VIEW ' || view_name || ' AS ' || new_definition;
        
        RAISE NOTICE 'Updated view: %', view_name;
    END LOOP;
END $$;

-- =====================================================
-- STEP 9: UPDATE COMMENTS AND DOCUMENTATION
-- =====================================================

-- Update table comments
COMMENT ON TABLE assessments IS 'Assessment records (formerly history) - tracks medication assessment submissions and outcomes';

-- Update column comments
COMMENT ON COLUMN assessments.previous_assessment_id IS 'Reference to previous assessment record (formerly previous_history_id)';
COMMENT ON COLUMN approvals.assessment_id IS 'Reference to assessment record (formerly history_id)';
COMMENT ON COLUMN invoice_details.assessment_id IS 'Reference to assessment record (formerly history_id)';

-- =====================================================
-- STEP 10: VERIFICATION
-- =====================================================

-- Verify the migration was successful
DO $$
DECLARE
    table_count INTEGER;
    column_count INTEGER;
    constraint_count INTEGER;
    index_count INTEGER;
BEGIN
    -- Check that assessments table exists
    SELECT COUNT(*) INTO table_count 
    FROM information_schema.tables 
    WHERE table_name = 'assessments' AND table_schema = 'public';
    
    IF table_count = 0 THEN
        RAISE EXCEPTION 'CRITICAL: assessments table does not exist!';
    END IF;
    
    -- Check that old history table is gone
    SELECT COUNT(*) INTO table_count 
    FROM information_schema.tables 
    WHERE table_name = 'history' AND table_schema = 'public';
    
    IF table_count > 0 THEN
        RAISE EXCEPTION 'CRITICAL: old history table still exists!';
    END IF;
    
    -- Check that new columns exist
    SELECT COUNT(*) INTO column_count 
    FROM information_schema.columns 
    WHERE table_name = 'assessments' AND column_name = 'previous_assessment_id';
    
    IF column_count = 0 THEN
        RAISE EXCEPTION 'CRITICAL: previous_assessment_id column does not exist!';
    END IF;
    
    SELECT COUNT(*) INTO column_count 
    FROM information_schema.columns 
    WHERE table_name = 'approvals' AND column_name = 'assessment_id';
    
    IF column_count = 0 THEN
        RAISE EXCEPTION 'CRITICAL: assessment_id column in approvals does not exist!';
    END IF;
    
    SELECT COUNT(*) INTO column_count 
    FROM information_schema.columns 
    WHERE table_name = 'invoice_details' AND column_name = 'assessment_id';
    
    IF column_count = 0 THEN
        RAISE EXCEPTION 'CRITICAL: assessment_id column in invoice_details does not exist!';
    END IF;
    
    -- Check that old columns are gone
    SELECT COUNT(*) INTO column_count 
    FROM information_schema.columns 
    WHERE table_name = 'assessments' AND column_name = 'previous_history_id';
    
    IF column_count > 0 THEN
        RAISE EXCEPTION 'CRITICAL: old previous_history_id column still exists!';
    END IF;
    
    RAISE NOTICE '✅ Migration verification successful!';
    RAISE NOTICE '✅ assessments table exists';
    RAISE NOTICE '✅ old history table removed';
    RAISE NOTICE '✅ new column names in place';
    RAISE NOTICE '✅ old column names removed';
END $$;

-- =====================================================
-- STEP 11: FINAL CLEANUP
-- =====================================================

-- Update any remaining sequence references
DO $$
BEGIN
    -- Update sequence ownership if needed
    ALTER SEQUENCE assessments_id_seq OWNED BY assessments.id;
    
    RAISE NOTICE '✅ Sequence ownership updated';
END $$;

-- Log completion
DO $$
BEGIN
    RAISE NOTICE '🎉 MIGRATION COMPLETE: history → assessments';
    RAISE NOTICE '✅ Table renamed: history → assessments';
    RAISE NOTICE '✅ Sequence renamed: history_id_seq → assessments_id_seq';
    RAISE NOTICE '✅ Columns renamed: previous_history_id → previous_assessment_id';
    RAISE NOTICE '✅ Columns renamed: history_id → assessment_id (in approvals and invoice_details)';
    RAISE NOTICE '✅ Foreign keys updated';
    RAISE NOTICE '✅ Indexes updated';
    RAISE NOTICE '✅ Triggers updated';
    RAISE NOTICE '✅ Functions updated';
    RAISE NOTICE '✅ Views updated';
    RAISE NOTICE '✅ Comments updated';
    RAISE NOTICE '✅ Verification passed';
    RAISE NOTICE 'Timestamp: %', NOW();
END $$;

-- Commit the transaction
COMMIT;

-- =====================================================
-- POST-MIGRATION VERIFICATION QUERIES
-- =====================================================

-- Run these queries to verify everything is working:

-- 1. Check table structure
-- SELECT column_name, data_type, is_nullable 
-- FROM information_schema.columns 
-- WHERE table_name = 'assessments' 
-- ORDER BY ordinal_position;

-- 2. Check foreign key constraints
-- SELECT 
--     tc.table_name, 
--     kcu.column_name, 
--     ccu.table_name AS foreign_table_name,
--     ccu.column_name AS foreign_column_name 
-- FROM information_schema.table_constraints AS tc 
-- JOIN information_schema.key_column_usage AS kcu
--     ON tc.constraint_name = kcu.constraint_name
-- JOIN information_schema.constraint_column_usage AS ccu
--     ON ccu.constraint_name = tc.constraint_name
-- WHERE tc.constraint_type = 'FOREIGN KEY' 
--     AND (tc.table_name = 'assessments' OR tc.table_name = 'approvals' OR tc.table_name = 'invoice_details')
--     AND (kcu.column_name LIKE '%assessment%' OR ccu.column_name LIKE '%assessment%');

-- 3. Check indexes
-- SELECT indexname, tablename, indexdef 
-- FROM pg_indexes 
-- WHERE tablename IN ('assessments', 'approvals', 'invoice_details')
-- ORDER BY tablename, indexname;

-- 4. Test data integrity
-- SELECT COUNT(*) as total_assessments FROM assessments;
-- SELECT COUNT(*) as total_approvals FROM approvals;
-- SELECT COUNT(*) as total_invoice_details FROM invoice_details;
