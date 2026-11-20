-- Apply to the shared DSP Supabase project before using the admin Delete event action.
-- The calendar event ID is not stored in the current schema, so Google Calendar
-- entries must be removed separately.

CREATE OR REPLACE FUNCTION public.admin_delete_event(p_event_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.users
    WHERE user_id = auth.uid() AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.events WHERE id = p_event_id) THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  DELETE FROM public.event_feedback WHERE event_id = p_event_id;
  DELETE FROM public.point_appeal WHERE event_id = p_event_id;
  DELETE FROM public.event_attendance WHERE event_id = p_event_id;
  DELETE FROM public.event_registration WHERE event_id = p_event_id;
  DELETE FROM public.events WHERE id = p_event_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_event(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_delete_event(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
