CREATE OR REPLACE FUNCTION public.dsp_cancel_own_event(p_event_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.events e JOIN public.users u ON u.user_id = auth.uid()
    WHERE e.id = p_event_id AND (e.created_by = auth.uid() OR u.role = 'admin')) THEN
    RAISE EXCEPTION 'Only the creator or admin can cancel this event';
  END IF;
  DELETE FROM public.event_feedback WHERE event_id = p_event_id;
  DELETE FROM public.point_appeal WHERE event_id = p_event_id;
  DELETE FROM public.event_attendance WHERE event_id = p_event_id;
  DELETE FROM public.event_registration WHERE event_id = p_event_id;
  DELETE FROM public.events WHERE id = p_event_id;
END $$;
REVOKE ALL ON FUNCTION public.dsp_cancel_own_event(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dsp_cancel_own_event(uuid) TO authenticated;
