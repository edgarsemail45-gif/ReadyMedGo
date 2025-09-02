-- Reset Case Function
-- This function resets a referral case to allow new submissions
-- Updated to remove references to referrals.status field (which was removed)

CREATE OR REPLACE FUNCTION reset_case(referral_id_param INTEGER)
RETURNS VOID AS $$
BEGIN
    -- Reset the referral to allow new submissions
    UPDATE referrals 
    SET can_submit = true, used_at = NULL, submission_count = 0 
    WHERE id = referral_id_param;
    
    -- Mark all existing history records as inactive
    UPDATE history 
    SET is_active = false 
    WHERE referral_id = referral_id_param;
    
    -- Create a new history record for the reset case
    INSERT INTO history (
        referral_id, 
        selected_drugs,
        stage, 
        status, 
        is_active, 
        case_type, 
        created_date
    ) VALUES (
        referral_id_param, 
        '', -- Empty string for selected_drugs (required field)
        'awaiting-submission', 
        NULL, 
        true, 
        'initial', 
        NOW()
    );
END;
$$ LANGUAGE plpgsql;
