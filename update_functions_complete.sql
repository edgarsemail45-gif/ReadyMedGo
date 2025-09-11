-- =====================================================
-- COMPLETE UPDATE OF ALL FUNCTIONS
-- =====================================================
-- This script drops and recreates all database functions
-- to use assessments instead of history
-- =====================================================

-- Start transaction for safety
BEGIN;

-- =====================================================
-- DROP FUNCTIONS THAT NEED SIGNATURE CHANGES
-- =====================================================
DROP FUNCTION IF EXISTS public.trigger_retest(integer, boolean);
DROP FUNCTION IF EXISTS public.trigger_clinical_exam(integer);

-- =====================================================
-- UPDATE auto_create_case_on_referral FUNCTION
-- =====================================================
CREATE OR REPLACE FUNCTION public.auto_create_case_on_referral()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  INSERT INTO assessments (referral_id, selected_drugs, stage, is_active, created_date)
  VALUES (NEW.id, '', 'awaiting-submission', true, NOW());
  RETURN NEW;
END;
$function$;

-- =====================================================
-- UPDATE create_new_case FUNCTION
-- =====================================================
CREATE OR REPLACE FUNCTION public.create_new_case(referral_id_param integer)
RETURNS integer
LANGUAGE plpgsql
AS $function$
DECLARE
    new_assessment_id INTEGER;
BEGIN
    -- Deactivate all existing cases for this referral
    UPDATE assessments
    SET is_active = false
    WHERE referral_id = referral_id_param;

    -- Create new case record
    INSERT INTO assessments (referral_id, selected_drugs, stage, is_active, created_date)
    VALUES (referral_id_param, '', 'awaiting-submission', true, NOW())
    RETURNING id INTO new_assessment_id;

    -- Update referral status
    UPDATE referrals
    SET status = 'awaiting-submission', can_submit = true
    WHERE id = referral_id_param;

    RETURN new_assessment_id;
END;
$function$;

-- =====================================================
-- UPDATE reset_case FUNCTION (maintains integer return type)
-- =====================================================
CREATE OR REPLACE FUNCTION public.reset_case(referral_id_param integer)
RETURNS integer
LANGUAGE plpgsql
AS $function$
DECLARE
    new_assessment_id INTEGER;
    current_assessment_id INTEGER;
BEGIN
    -- Get the current active assessment record
    SELECT id INTO current_assessment_id
    FROM assessments
    WHERE referral_id = referral_id_param AND is_active = true;

    -- If there's a current case, link the new one to it
    IF current_assessment_id IS NOT NULL THEN
        -- Create new case linked to the previous one
        INSERT INTO assessments (referral_id, selected_drugs, stage, is_active, created_date, previous_assessment_id, case_type)
        VALUES (referral_id_param, '', 'awaiting-submission', true, NOW(), current_assessment_id, 'initial')
        RETURNING id INTO new_assessment_id;
    ELSE
        -- No current case, create new one without previous link
        INSERT INTO assessments (referral_id, selected_drugs, stage, is_active, created_date, case_type)
        VALUES (referral_id_param, '', 'awaiting-submission', true, NOW(), 'initial')
        RETURNING id INTO new_assessment_id;
    END IF;

    -- Update referral status
    UPDATE referrals
    SET status = 'awaiting-submission', can_submit = true
    WHERE id = referral_id_param;

    RETURN new_assessment_id;
END;
$function$;

-- =====================================================
-- RECREATE trigger_retest FUNCTION (with integer return type)
-- =====================================================
CREATE OR REPLACE FUNCTION public.trigger_retest(referral_id_param integer, approved_param boolean)
RETURNS integer
LANGUAGE plpgsql
AS $function$
DECLARE
    new_assessment_id INTEGER;
BEGIN
    IF approved_param THEN
        -- Create new assessment record for retest
        INSERT INTO assessments (referral_id, selected_drugs, stage, is_active, created_date, case_type, retest_date)
        VALUES (referral_id_param, '', 'awaiting-submission', true, NOW(), 'retest', CURRENT_DATE + INTERVAL '14 days')
        RETURNING id INTO new_assessment_id;

        -- Update referral status
        UPDATE referrals
        SET status = 'awaiting-submission', can_submit = true
        WHERE id = referral_id_param;
        
        RETURN new_assessment_id;
    ELSE
        -- Rejection - close the case
        UPDATE assessments
        SET is_active = false, stage = 'rejected'
        WHERE referral_id = referral_id_param AND is_active = true;

        UPDATE referrals
        SET status = 'assessment-complete', can_submit = false
        WHERE id = referral_id_param;
        
        RETURN 0; -- Return 0 for rejection
    END IF;
END;
$function$;

-- =====================================================
-- RECREATE trigger_clinical_exam FUNCTION (with integer return type)
-- =====================================================
CREATE OR REPLACE FUNCTION public.trigger_clinical_exam(referral_id_param integer)
RETURNS integer
LANGUAGE plpgsql
AS $function$
DECLARE
    updated_assessment_id INTEGER;
BEGIN
    -- Update the current assessment record
    UPDATE assessments
    SET
        stage = 'clinical-exam-required',
        case_type = 'clinical_case'
    WHERE referral_id = referral_id_param AND is_active = true
    RETURNING id INTO updated_assessment_id;

    -- Update referral status
    UPDATE referrals
    SET status = 'clinical-exam-required', can_submit = false
    WHERE id = referral_id_param;
    
    RETURN updated_assessment_id;
END;
$function$;

-- =====================================================
-- UPDATE approve_retest FUNCTION (maintains void return type)
-- =====================================================
CREATE OR REPLACE FUNCTION public.approve_retest(referral_id_param integer)
RETURNS void
LANGUAGE plpgsql
AS $function$
BEGIN
    -- Create new assessment record for retest
    INSERT INTO assessments (referral_id, selected_drugs, stage, is_active, created_date, case_type, retest_date)
    VALUES (referral_id_param, '', 'awaiting-submission', true, NOW(), 'retest', CURRENT_DATE + INTERVAL '14 days');

    -- Update referral status
    UPDATE referrals
    SET status = 'awaiting-submission', can_submit = true
    WHERE id = referral_id_param;
END;
$function$;

-- =====================================================
-- UPDATE create_approval FUNCTION (maintains existing signature)
-- =====================================================
CREATE OR REPLACE FUNCTION public.create_approval(referral_id_param integer, approval_type_param text, metadata_param jsonb DEFAULT '{}'::jsonb)
RETURNS integer
LANGUAGE plpgsql
AS $function$
DECLARE
    new_approval_id INTEGER;
    assessment_id_val INTEGER;
BEGIN
    -- Extract assessment_id from metadata if present
    assessment_id_val := (metadata_param->>'assessment_id')::integer;
    
    -- Create the approval record with created_date
    INSERT INTO approvals (referral_id, assessment_id, approval_type, metadata, created_date, status)
    VALUES (referral_id_param, assessment_id_val, approval_type_param, metadata_param, NOW(), 'open')
    RETURNING id INTO new_approval_id;

    -- Trigger email notifications (this will be handled by the Node.js server)
    -- The notification logic is implemented in server.js and will be called
    -- after this function returns the approval ID

    RETURN new_approval_id;
END;
$function$;

-- =====================================================
-- VERIFICATION
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE 'All functions updated successfully!';
    RAISE NOTICE 'Updated functions:';
    RAISE NOTICE '  - auto_create_case_on_referral (now uses assessments table)';
    RAISE NOTICE '  - create_new_case (now uses assessments table)';
    RAISE NOTICE '  - reset_case (now uses assessments table and previous_assessment_id)';
    RAISE NOTICE '  - trigger_retest (now uses assessments table, returns integer)';
    RAISE NOTICE '  - trigger_clinical_exam (now uses assessments table, returns integer)';
    RAISE NOTICE '  - approve_retest (now uses assessments table, returns void)';
    RAISE NOTICE '  - create_approval (now uses assessment_id column)';
END $$;

-- Commit the transaction
COMMIT;
