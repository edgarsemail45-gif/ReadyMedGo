-- Process approval function for handling consult and retest approvals
-- This function should be run in the database to ensure proper approval workflow

CREATE OR REPLACE FUNCTION process_approval(approval_id_param INTEGER, approver_id_param INTEGER, approved_param BOOLEAN)
RETURNS VOID AS $$
DECLARE
    referral_id_val INTEGER;
    approval_type_val TEXT;
    history_id_val INTEGER;
BEGIN
    -- Get approval details
    SELECT referral_id, approval_type, history_id INTO referral_id_val, approval_type_val, history_id_val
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
            -- For clinical cases, mark the associated history record as consult-approved
            IF history_id_val IS NOT NULL THEN
                UPDATE history
                SET stage = 'consult-approved', is_active = false
                WHERE id = history_id_val;
            END IF;
            -- Update referral status and can_submit
            UPDATE referrals
            SET status = 'assessment-complete', can_submit = true
            WHERE id = referral_id_val;
        END IF;
    END IF;
END;
$$ LANGUAGE plpgsql;
