-- Process a test-bank review atomically. The client cannot safely award a point
-- by inserting attendance for another user because event_attendance RLS only
-- permits members to insert their own rows.
CREATE OR REPLACE FUNCTION public.process_test_bank_submission(
  p_submission_id UUID,
  p_new_status TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET timezone = 'America/New_York'
AS $$
DECLARE
  v_submission public.test_bank%ROWTYPE;
  v_event_id UUID;
  v_event_title TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_new_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid test-bank status: %', p_new_status;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.users
    WHERE user_id = auth.uid()
      AND approved = TRUE
      AND (
        role IN ('admin', 'president')
        OR lower(COALESCE(officer_position, '')) IN ('vp_scholarship', 'scholarship', 'president')
      )
  ) THEN
    RAISE EXCEPTION 'Only scholarship officers, presidents, or admins can review test-bank submissions';
  END IF;

  SELECT *
  INTO v_submission
  FROM public.test_bank
  WHERE id = p_submission_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Test-bank submission not found';
  END IF;

  UPDATE public.test_bank
  SET status = p_new_status,
      updated_at = NOW()
  WHERE id = p_submission_id;

  IF p_new_status = 'rejected' THEN
    RETURN jsonb_build_object('status', 'rejected', 'event_id', NULL);
  END IF;

  -- The submission id makes the award idempotent while still allowing one
  -- member to earn points for distinct submissions in the same class.
  v_event_title := format(
    'Test Bank Submission - %s - %s',
    v_submission.class_code,
    left(v_submission.id::TEXT, 8)
  );

  SELECT id
  INTO v_event_id
  FROM public.events
  WHERE title = v_event_title
  LIMIT 1;

  IF v_event_id IS NULL THEN
    INSERT INTO public.events (
      title,
      description,
      start_time,
      end_time,
      location,
      point_value,
      point_type,
      created_by,
      is_non_event,
      status
    )
    VALUES (
      v_event_title,
      format('Approved %s submission for %s', v_submission.file_type, v_submission.class_code),
      NOW(),
      NOW(),
      'Test Bank',
      1,
      'scholarship',
      auth.uid(),
      TRUE,
      'approved'
    )
    RETURNING id INTO v_event_id;
  END IF;

  INSERT INTO public.event_attendance (user_id, event_id, attended_at)
  VALUES (v_submission.submitted_by, v_event_id, NOW())
  ON CONFLICT (user_id, event_id) DO NOTHING;

  RETURN jsonb_build_object('status', 'approved', 'event_id', v_event_id);
END;
$$;

REVOKE ALL ON FUNCTION public.process_test_bank_submission(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.process_test_bank_submission(UUID, TEXT) TO authenticated;

COMMENT ON FUNCTION public.process_test_bank_submission(UUID, TEXT) IS
  'Atomically reviews a test-bank submission and awards one scholarship point when approved.';
