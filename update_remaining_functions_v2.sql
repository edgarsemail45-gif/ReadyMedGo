-- =====================================================
-- UPDATE REMAINING FUNCTIONS AND PROCEDURES
-- =====================================================
-- This script updates all remaining database functions
-- that still reference the old "history" terminology
-- =====================================================

-- Start transaction for safety
BEGIN;

-- =====================================================
-- DROP AND RECREATE FUNCTIONS WITH NEW PARAMETER NAMES
-- =====================================================

-- Drop complete_case function first
DROP FUNCTION IF EXISTS public.complete_case(integer, text, jsonb);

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
-- RECREATE complete_case FUNCTION WITH NEW PARAMETER NAME
-- =====================================================
CREATE OR REPLACE FUNCTION public.complete_case(assessment_id_param integer, severity_param text, extra_json_param jsonb)
RETURNS void
LANGUAGE plpgsql
AS $function$
DECLARE
    referral_id_val INTEGER;
    client_id_val INTEGER;
    approval_required_for_retest BOOLEAN;
    require_approval_for_clinical_cases BOOLEAN;
    report_type_val INTEGER;
    needs_retest BOOLEAN;
    needs_clinical_case BOOLEAN;
BEGIN
    -- Get referral and client info
    SELECT h.referral_id, r.employer_id INTO referral_id_val, client_id_val
    FROM assessments h
    JOIN referrals r ON r.id = h.referral_id
    WHERE h.id = assessment_id_param;

    -- Get client approval settings
    SELECT
        c.approval_required_for_retest,
        c.require_approval_for_clinical_cases
    INTO approval_required_for_retest, require_approval_for_clinical_cases
    FROM companies c
    JOIN users u ON u.id = client_id_val
    WHERE u.company_id = c.id;

    -- Extract report type from extra_json
    report_type_val := (extra_json_param->>'reportType')::integer;

    -- Determine if retest or clinical case is needed
    needs_retest := report_type_val IN (3, 6, 9, 11, 12);
    needs_clinical_case := report_type_val IN (1, 4, 7, 10, 13);

    -- Handle different outcomes
    IF needs_retest THEN
        -- Retest required
        IF approval_required_for_retest THEN
            -- Approval required for retest
            -- Update the assessment record but keep it active
            UPDATE assessments
            SET
                stage = 'awaiting-employer-ok',
                status = severity_param,
                extra_json = extra_json_param,
                submitted_date = NOW()
                -- DO NOT set is_active = false here
            WHERE id = assessment_id_param;

            -- Create approval for retest
            PERFORM create_approval(referral_id_val, 'retest', jsonb_build_object('assessment_id', assessment_id_param, 'retest_date', CURRENT_DATE + INTERVAL '14 days'));

            -- Update referral status
            UPDATE referrals
            SET
                status = 'awaiting-employer-ok',
                can_submit = false
            WHERE id = referral_id_val;
        ELSE
            -- No approval required, create new case immediately
            -- First, set current assessment record to inactive
            UPDATE assessments
            SET
                stage = 'report-sent',
                status = severity_param,
                extra_json = extra_json_param,
                submitted_date = NOW(),
                is_active = false
            WHERE id = assessment_id_param;

            -- Create new case for retest
            PERFORM reset_case(referral_id_val);

            -- Set retest date on new case
            UPDATE assessments
            SET
                case_type = 'retest',
                retest_date = CURRENT_DATE + INTERVAL '14 days'
            WHERE referral_id = referral_id_val AND is_active = true;
        END IF;

    ELSIF needs_clinical_case THEN
        -- Clinical case required
        IF require_approval_for_clinical_cases THEN
            -- Approval required for clinical case
            -- Update the assessment record but keep it active
            UPDATE assessments
            SET
                stage = 'awaiting-employer-ok',
                status = severity_param,
                extra_json = extra_json_param,
                submitted_date = NOW()
                -- DO NOT set is_active = false here
            WHERE id = assessment_id_param;

            -- Create approval for clinical case
            PERFORM create_approval(referral_id_val, 'clinical_case', jsonb_build_object('assessment_id', assessment_id_param));

            -- Update referral status
            UPDATE referrals
            SET
                status = 'awaiting-employer-ok',
                can_submit = false
            WHERE id = referral_id_val;
        ELSE
            -- No approval required, just close the case
            UPDATE assessments
            SET
                stage = 'report-sent',
                status = severity_param,
                extra_json = extra_json_param,
                submitted_date = NOW(),
                is_active = false
            WHERE id = assessment_id_param;

            UPDATE referrals
            SET
                status = 'assessment-complete',
                can_submit = false
            WHERE id = referral_id_val;
        END IF;

    ELSE
        -- No retest or clinical case needed (report types 0, 2, 5, 8)
        -- Just close the case
        UPDATE assessments
        SET
            stage = 'report-sent',
            status = severity_param,
            extra_json = extra_json_param,
            submitted_date = NOW(),
            is_active = false
        WHERE id = assessment_id_param;

        UPDATE referrals
        SET
            status = 'assessment-complete',
            can_submit = false
        WHERE id = referral_id_val;
    END IF;

    -- Increment submission count
    UPDATE referrals
    SET submission_count = submission_count + 1
    WHERE id = referral_id_val;
END;
$function$;

-- =====================================================
-- UPDATE create_approval FUNCTION
-- =====================================================
CREATE OR REPLACE FUNCTION public.create_approval(referral_id_param integer, approval_type_param text, extra_data_param jsonb)
RETURNS integer
LANGUAGE plpgsql
AS $function$
DECLARE
    new_approval_id INTEGER;
    assessment_id_val INTEGER;
BEGIN
    -- Extract assessment_id from extra_data if present
    assessment_id_val := (extra_data_param->>'assessment_id')::integer;
    
    -- Create approval record
    INSERT INTO approvals (
        referral_id, assessment_id, approval_type, status, created_date, extra_data
    ) VALUES (
        referral_id_param, assessment_id_val, approval_type_param, 'open', NOW(), extra_data_param
    )
    RETURNING id INTO new_approval_id;
    
    RETURN new_approval_id;
END;
$function$;

-- =====================================================
-- UPDATE reset_case FUNCTION
-- =====================================================
CREATE OR REPLACE FUNCTION public.reset_case(referral_id_param integer)
RETURNS void
LANGUAGE plpgsql
AS $function$
BEGIN
    -- Deactivate all existing assessment records for this referral
    UPDATE assessments
    SET is_active = false
    WHERE referral_id = referral_id_param;

    -- Create new assessment record
    INSERT INTO assessments (referral_id, selected_drugs, stage, is_active, created_date)
    VALUES (referral_id_param, '', 'awaiting-submission', true, NOW());

    -- Update referral status
    UPDATE referrals
    SET status = 'awaiting-submission', can_submit = true
    WHERE id = referral_id_param;
END;
$function$;

-- =====================================================
-- UPDATE trigger_retest FUNCTION
-- =====================================================
CREATE OR REPLACE FUNCTION public.trigger_retest(referral_id_param integer, approved_param boolean)
RETURNS void
LANGUAGE plpgsql
AS $function$
BEGIN
    IF approved_param THEN
        -- Create new assessment record for retest
        INSERT INTO assessments (referral_id, selected_drugs, stage, is_active, created_date, case_type, retest_date)
        VALUES (referral_id_param, '', 'awaiting-submission', true, NOW(), 'retest', CURRENT_DATE + INTERVAL '14 days');

        -- Update referral status
        UPDATE referrals
        SET status = 'awaiting-submission', can_submit = true
        WHERE id = referral_id_param;
    ELSE
        -- Rejection - close the case
        UPDATE assessments
        SET is_active = false, stage = 'rejected'
        WHERE referral_id = referral_id_param AND is_active = true;

        UPDATE referrals
        SET status = 'assessment-complete', can_submit = false
        WHERE id = referral_id_param;
    END IF;
END;
$function$;

-- =====================================================
-- UPDATE trigger_clinical_exam FUNCTION
-- =====================================================
CREATE OR REPLACE FUNCTION public.trigger_clinical_exam(referral_id_param integer)
RETURNS void
LANGUAGE plpgsql
AS $function$
BEGIN
    -- Update the current assessment record
    UPDATE assessments
    SET
        stage = 'clinical-exam-required',
        case_type = 'clinical_case'
    WHERE referral_id = referral_id_param AND is_active = true;

    -- Update referral status
    UPDATE referrals
    SET status = 'clinical-exam-required', can_submit = false
    WHERE id = referral_id_param;
END;
$function$;

-- =====================================================
-- UPDATE approve_retest FUNCTION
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
-- VERIFICATION
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE 'All functions updated successfully!';
    RAISE NOTICE 'Functions updated:';
    RAISE NOTICE '  - auto_create_case_on_referral';
    RAISE NOTICE '  - create_new_case';
    RAISE NOTICE '  - complete_case (parameter renamed from history_id_param to assessment_id_param)';
    RAISE NOTICE '  - create_approval';
    RAISE NOTICE '  - reset_case';
    RAISE NOTICE '  - trigger_retest';
    RAISE NOTICE '  - trigger_clinical_exam';
    RAISE NOTICE '  - approve_retest';
END $$;

-- Commit the transaction
COMMIT;
