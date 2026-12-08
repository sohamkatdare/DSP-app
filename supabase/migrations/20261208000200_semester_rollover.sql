-- Advances the current semester boundary. Past records remain available for reports.
-- The existing get_points_dashboard/get_account_dashboard functions read this setting.
CREATE OR REPLACE FUNCTION public.dsp_start_new_semester(p_start timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_current timestamptz;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE user_id = auth.uid()
    AND (role IN ('admin', 'president') OR officer_position = 'president')) THEN
    RAISE EXCEPTION 'President access required';
  END IF;
  IF p_start IS NULL OR p_start > now() + interval '5 minutes' THEN
    RAISE EXCEPTION 'Invalid semester start';
  END IF;
  SELECT public.get_current_semester_start() INTO v_current;
  IF p_start <= v_current THEN RAISE EXCEPTION 'New semester must start after the current one'; END IF;
  INSERT INTO public.app_settings(key, value, description, created_by, updated_by)
  VALUES ('current_semester_started_at', p_start::text,
    'Timestamp boundary for current-semester dashboards; historical records are retained.',
    auth.uid(), auth.uid())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value,
      description = EXCLUDED.description, updated_by = auth.uid(), updated_at = now();
END $$;
REVOKE ALL ON FUNCTION public.dsp_start_new_semester(timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dsp_start_new_semester(timestamptz) TO authenticated;
