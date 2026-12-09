-- Remove a member from the active roster while retaining event and point history.
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS removed_from_roster_at timestamptz;

CREATE OR REPLACE FUNCTION public.dsp_remove_member_from_roster(p_user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_actor public.users%ROWTYPE; v_target public.users%ROWTYPE;
BEGIN
  SELECT * INTO v_actor FROM public.users WHERE user_id = auth.uid();
  IF NOT FOUND OR NOT (
    v_actor.role IN ('admin', 'president') OR
    (v_actor.role = 'officer' AND v_actor.officer_position = 'vp_operations')
  ) THEN RAISE EXCEPTION 'Member management access required'; END IF;
  IF p_user_id = auth.uid() THEN RAISE EXCEPTION 'You cannot remove yourself'; END IF;
  SELECT * INTO v_target FROM public.users WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND OR v_target.removed_from_roster_at IS NOT NULL THEN
    RAISE EXCEPTION 'Member not found on the roster';
  END IF;
  IF v_target.role = 'admin' AND v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Only an admin can remove another admin';
  END IF;
  UPDATE public.users SET
    removed_from_roster_at = now(),
    approved = false, status = 'inactive',
    role = 'brother', officer_position = NULL,
    push_token = NULL, push_enabled = false,
    last_profile_update = now()
  WHERE user_id = p_user_id;
END $$;
REVOKE ALL ON FUNCTION public.dsp_remove_member_from_roster(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dsp_remove_member_from_roster(uuid) TO authenticated;
