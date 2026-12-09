-- Merge the legacy misspelling into the canonical house name.
UPDATE public.users
SET house_membership = 'Tienken'
WHERE lower(trim(house_membership)) = 'teinken';

-- President-level leaders can review and moderate chapter feedback.
CREATE OR REPLACE FUNCTION public.dsp_can_manage_feedback()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE user_id = auth.uid()
      AND (role IN ('admin', 'president') OR officer_position = 'president')
  );
$$;
REVOKE ALL ON FUNCTION public.dsp_can_manage_feedback() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dsp_can_manage_feedback() TO authenticated;

CREATE POLICY "DSP leaders can view member feedback" ON public.admin_feedback
  FOR SELECT TO authenticated USING (public.dsp_can_manage_feedback());
CREATE POLICY "DSP leaders can update member feedback" ON public.admin_feedback
  FOR UPDATE TO authenticated USING (public.dsp_can_manage_feedback())
  WITH CHECK (public.dsp_can_manage_feedback());
CREATE POLICY "DSP leaders can delete member feedback" ON public.admin_feedback
  FOR DELETE TO authenticated USING (public.dsp_can_manage_feedback());
