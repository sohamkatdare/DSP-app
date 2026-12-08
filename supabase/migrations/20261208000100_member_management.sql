-- Apply to the shared Supabase project before using the new member editor.
-- Only the president, an admin, or VP Operations may change member standing.
CREATE OR REPLACE FUNCTION public.dsp_update_member(
  p_user_id uuid, p_role text, p_approved boolean, p_status text,
  p_house_membership text, p_pledge_class text, p_expected_graduation integer,
  p_majors text, p_minors text, p_officer_position text DEFAULT NULL
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_actor public.users%ROWTYPE; v_target public.users%ROWTYPE;
BEGIN
  SELECT * INTO v_actor FROM public.users WHERE user_id = auth.uid();
  IF NOT FOUND OR NOT (
    v_actor.role IN ('admin', 'president') OR
    (v_actor.role = 'officer' AND v_actor.officer_position = 'vp_operations')
  ) THEN RAISE EXCEPTION 'Member management access required'; END IF;
  IF p_role IS NULL OR p_status IS NULL
    OR p_role NOT IN ('brother', 'pledge', 'officer', 'president', 'admin', 'abroad', 'alumni')
    OR p_status NOT IN ('active', 'inactive') THEN
    RAISE EXCEPTION 'Invalid standing or account status';
  END IF;
  SELECT * INTO v_target FROM public.users WHERE user_id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Member not found'; END IF;
  IF v_target.role = 'admin' AND v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Only an admin can edit another admin';
  END IF;
  IF (p_role = 'admin' AND v_actor.role <> 'admin') OR
     (p_role = 'president' AND v_actor.role NOT IN ('admin', 'president')) THEN
    RAISE EXCEPTION 'Only leadership can assign this standing';
  END IF;
  IF p_user_id = auth.uid() AND (NOT p_approved OR p_status <> 'active' OR p_role <> v_actor.role) THEN
    RAISE EXCEPTION 'You cannot remove your own access';
  END IF;
  IF p_expected_graduation IS NOT NULL AND
     (p_expected_graduation < 1900 OR p_expected_graduation > 2200) THEN
    RAISE EXCEPTION 'Invalid graduation year';
  END IF;
  UPDATE public.users SET
    role = p_role, approved = p_approved, status = p_status,
    house_membership = NULLIF(trim(p_house_membership), ''),
    pledge_class = NULLIF(trim(p_pledge_class), ''),
    expected_graduation = p_expected_graduation,
    majors = NULLIF(trim(p_majors), ''), minors = NULLIF(trim(p_minors), ''),
    officer_position = CASE WHEN p_role = 'officer' THEN NULLIF(trim(p_officer_position), '') ELSE NULL END,
    last_profile_update = now()
  WHERE user_id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Member not found'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.dsp_update_member(uuid,text,boolean,text,text,text,integer,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dsp_update_member(uuid,text,boolean,text,text,text,integer,text,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.dsp_clear_officer_positions()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_count integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE user_id = auth.uid()
    AND (role = 'admin' OR (role = 'officer' AND officer_position = 'vp_operations'))) THEN
    RAISE EXCEPTION 'Operations access required';
  END IF;
  UPDATE public.users SET role = 'brother', officer_position = NULL, last_profile_update = now()
    WHERE role = 'officer' AND officer_position IS NOT NULL;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END $$;
REVOKE ALL ON FUNCTION public.dsp_clear_officer_positions() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dsp_clear_officer_positions() TO authenticated;
