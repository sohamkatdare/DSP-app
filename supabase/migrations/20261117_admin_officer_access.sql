-- Apply to the existing DSP Supabase project. This app continues to use its current data.

CREATE OR REPLACE FUNCTION public.dsp_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE user_id = auth.uid() AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.dsp_is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dsp_is_admin() TO authenticated;

-- Admins can create events and review pending events even without an officer_position.
DROP POLICY IF EXISTS "DSP admins can view events" ON public.events;
CREATE POLICY "DSP admins can view events" ON public.events
  FOR SELECT TO authenticated USING (public.dsp_is_admin());

DROP POLICY IF EXISTS "DSP admins can create events" ON public.events;
CREATE POLICY "DSP admins can create events" ON public.events
  FOR INSERT TO authenticated
  WITH CHECK (public.dsp_is_admin() AND created_by = auth.uid());

DROP POLICY IF EXISTS "DSP admins can review events" ON public.events;
CREATE POLICY "DSP admins can review events" ON public.events
  FOR UPDATE TO authenticated
  USING (public.dsp_is_admin()) WITH CHECK (public.dsp_is_admin());

-- Approving an appeal records attendance for the member who submitted it.
DROP POLICY IF EXISTS "DSP admins can view attendance" ON public.event_attendance;
CREATE POLICY "DSP admins can view attendance" ON public.event_attendance
  FOR SELECT TO authenticated USING (public.dsp_is_admin());

DROP POLICY IF EXISTS "DSP admins can record attendance" ON public.event_attendance;
CREATE POLICY "DSP admins can record attendance" ON public.event_attendance
  FOR INSERT TO authenticated WITH CHECK (public.dsp_is_admin());

CREATE OR REPLACE FUNCTION public.reorder_point_categories(p_category_ids uuid[])
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id uuid;
  v_index integer := 1;
BEGIN
  IF NOT public.dsp_is_admin() AND NOT EXISTS (
    SELECT 1 FROM public.users
    WHERE user_id = auth.uid()
      AND role = 'officer'
      AND officer_position = 'vp_operations'
  ) THEN
    RAISE EXCEPTION 'Only admins and VP Operations can reorder point categories';
  END IF;

  FOREACH v_id IN ARRAY p_category_ids LOOP
    UPDATE public.point_categories
    SET sort_order = v_index, updated_at = now()
    WHERE id = v_id;
    v_index := v_index + 1;
  END LOOP;

  RETURN json_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.reorder_point_categories(uuid[]) TO authenticated;
