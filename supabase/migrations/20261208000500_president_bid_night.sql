-- Restore the president's Bid Night administration access.
CREATE OR REPLACE FUNCTION public.dsp_can_manage_bid_night()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM public.users WHERE user_id = auth.uid()
    AND (role IN ('admin','president') OR officer_position IN ('chancellor','president')));
$$;
