-- Restore the role-specific tools from the original app on the shared project.
CREATE OR REPLACE FUNCTION public.dsp_can_manage_marketing()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users WHERE user_id = auth.uid()
      AND (role IN ('admin', 'president') OR officer_position IN ('historian', 'vp_marketing'))
  );
$$;

CREATE OR REPLACE FUNCTION public.dsp_can_manage_bid_night()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users WHERE user_id = auth.uid()
      AND (role = 'admin' OR officer_position = 'chancellor')
  );
$$;

REVOKE ALL ON FUNCTION public.dsp_can_manage_marketing() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.dsp_can_manage_bid_night() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dsp_can_manage_marketing() TO authenticated;
GRANT EXECUTE ON FUNCTION public.dsp_can_manage_bid_night() TO authenticated;

CREATE TABLE IF NOT EXISTS public.marketing_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL,
  target_audience text NOT NULL DEFAULT 'General',
  status text NOT NULL DEFAULT 'draft',
  created_by uuid NOT NULL REFERENCES public.users(user_id),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.marketing_campaigns
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.marketing_campaigns ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.marketing_campaigns TO authenticated;

DROP POLICY IF EXISTS "DSP marketing officers can view campaigns" ON public.marketing_campaigns;
CREATE POLICY "DSP marketing officers can view campaigns" ON public.marketing_campaigns
  FOR SELECT TO authenticated USING (public.dsp_can_manage_marketing());
DROP POLICY IF EXISTS "DSP marketing officers can create campaigns" ON public.marketing_campaigns;
CREATE POLICY "DSP marketing officers can create campaigns" ON public.marketing_campaigns
  FOR INSERT TO authenticated
  WITH CHECK (public.dsp_can_manage_marketing() AND created_by = auth.uid());

DROP POLICY IF EXISTS "DSP marketing officers can add settings" ON public.app_settings;
CREATE POLICY "DSP marketing officers can add settings" ON public.app_settings
  FOR INSERT TO authenticated WITH CHECK (public.dsp_can_manage_marketing());
DROP POLICY IF EXISTS "DSP marketing officers can update settings" ON public.app_settings;
CREATE POLICY "DSP marketing officers can update settings" ON public.app_settings
  FOR UPDATE TO authenticated
  USING (public.dsp_can_manage_marketing()) WITH CHECK (public.dsp_can_manage_marketing());
GRANT SELECT, INSERT, UPDATE ON public.app_settings TO authenticated;

-- The original Bid Night policies only allowed admins to write, even though
-- its navigation also gave the Chancellor a management page.
DROP POLICY IF EXISTS "DSP chancellor can create sessions" ON public.bid_night_sessions;
CREATE POLICY "DSP chancellor can create sessions" ON public.bid_night_sessions
  FOR INSERT TO authenticated
  WITH CHECK (public.dsp_can_manage_bid_night() AND created_by = auth.uid());
DROP POLICY IF EXISTS "DSP chancellor can update sessions" ON public.bid_night_sessions;
CREATE POLICY "DSP chancellor can update sessions" ON public.bid_night_sessions
  FOR UPDATE TO authenticated
  USING (public.dsp_can_manage_bid_night()) WITH CHECK (public.dsp_can_manage_bid_night());
DROP POLICY IF EXISTS "DSP chancellor can create candidates" ON public.bid_night_candidates;
CREATE POLICY "DSP chancellor can create candidates" ON public.bid_night_candidates
  FOR INSERT TO authenticated WITH CHECK (public.dsp_can_manage_bid_night());
DROP POLICY IF EXISTS "DSP chancellor can update candidates" ON public.bid_night_candidates;
CREATE POLICY "DSP chancellor can update candidates" ON public.bid_night_candidates
  FOR UPDATE TO authenticated
  USING (public.dsp_can_manage_bid_night()) WITH CHECK (public.dsp_can_manage_bid_night());
DROP POLICY IF EXISTS "DSP chancellor can view votes" ON public.bid_night_votes;
CREATE POLICY "DSP chancellor can view votes" ON public.bid_night_votes
  FOR SELECT TO authenticated USING (public.dsp_can_manage_bid_night());
DROP POLICY IF EXISTS "DSP chancellor can view eligible voters" ON public.bid_night_eligible_voters;
CREATE POLICY "DSP chancellor can view eligible voters" ON public.bid_night_eligible_voters
  FOR SELECT TO authenticated USING (public.dsp_can_manage_bid_night());

-- A closed candidate must not accept additional votes, including from a
-- client that still has an old screen open.
DROP POLICY IF EXISTS "Eligible voters can cast votes" ON public.bid_night_votes;
CREATE POLICY "Eligible voters can cast votes" ON public.bid_night_votes
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.bid_night_eligible_voters voter
      WHERE voter.user_id = auth.uid() AND voter.session_id = bid_night_votes.session_id
    )
    AND EXISTS (
      SELECT 1 FROM public.bid_night_sessions session
      JOIN public.bid_night_candidates candidate
        ON candidate.id = session.active_candidate_id
      WHERE session.id = bid_night_votes.session_id
        AND session.status = 'voting'
        AND candidate.id = bid_night_votes.candidate_id
        AND candidate.round = bid_night_votes.round
        AND candidate.voted_at IS NULL
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.users
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );
