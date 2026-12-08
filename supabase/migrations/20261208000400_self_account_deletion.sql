-- The legacy function accepts any UUID and references tables absent from this
-- project. Revoke it and implement a current-user-only soft deletion here.
REVOKE ALL ON FUNCTION public.delete_user_account(uuid) FROM PUBLIC, authenticated;
CREATE OR REPLACE FUNCTION public.dsp_delete_my_account()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  UPDATE public.users SET
    deleted_at = now(), status = 'deleted', approved = false,
    role = 'brother', officer_position = NULL,
    email = 'deleted_' || v_user_id::text || '@deleted.local',
    first_name = 'Deleted', last_name = 'User',
    phone_number = NULL, uid = NULL, date_of_birth = NULL,
    pronouns = NULL, gender = NULL, sexual_orientation = NULL, race = NULL,
    living_type = NULL, house_membership = NULL, pledge_class = NULL,
    expected_graduation = NULL, majors = NULL, minors = NULL, gpa = NULL,
    push_token = NULL, push_enabled = false, last_profile_update = now()
  WHERE user_id = v_user_id AND deleted_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found or already deleted'; END IF;
  UPDATE public.point_appeal SET appeal_reason = '[REDACTED - User deleted]',
    picture_url = NULL WHERE user_id = v_user_id;
  UPDATE public.event_feedback SET comments = '[REDACTED - User deleted]'
    WHERE user_id = v_user_id;
  UPDATE public.admin_feedback SET subject = '[REDACTED]',
    message = '[REDACTED - User deleted]' WHERE user_id = v_user_id;
  RETURN jsonb_build_object('success', true);
END $$;
REVOKE ALL ON FUNCTION public.dsp_delete_my_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dsp_delete_my_account() TO authenticated;
