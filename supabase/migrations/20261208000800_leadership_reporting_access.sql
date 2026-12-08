CREATE OR REPLACE FUNCTION public.dsp_can_view_chapter_activity()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM public.users WHERE user_id = auth.uid()
    AND (role IN ('admin','president') OR officer_position IN ('president','vp_operations')));
$$;
REVOKE ALL ON FUNCTION public.dsp_can_view_chapter_activity() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dsp_can_view_chapter_activity() TO authenticated;
DROP POLICY IF EXISTS "DSP leaders can view attendance" ON public.event_attendance;
CREATE POLICY "DSP leaders can view attendance" ON public.event_attendance
  FOR SELECT TO authenticated USING (public.dsp_can_view_chapter_activity());
DROP POLICY IF EXISTS "DSP leaders can view event feedback" ON public.event_feedback;
CREATE POLICY "DSP leaders can view event feedback" ON public.event_feedback
  FOR SELECT TO authenticated USING (public.dsp_can_view_chapter_activity());
DROP POLICY IF EXISTS "DSP leaders can view event registration" ON public.event_registration;
CREATE POLICY "DSP leaders can view event registration" ON public.event_registration
  FOR SELECT TO authenticated USING (public.dsp_can_view_chapter_activity());
DROP POLICY IF EXISTS "DSP leaders can view point appeals" ON public.point_appeal;
CREATE POLICY "DSP leaders can view point appeals" ON public.point_appeal
  FOR SELECT TO authenticated USING (public.dsp_can_view_chapter_activity());
