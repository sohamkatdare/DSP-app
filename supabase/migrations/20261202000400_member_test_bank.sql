-- Members browse approved materials, track their own submissions, and upload
-- into a private folder. Review permissions remain with scholarship officers.
INSERT INTO storage.buckets (id, name, public)
VALUES ('test-bank', 'test-bank', false)
ON CONFLICT (id) DO NOTHING;

GRANT SELECT, INSERT ON public.test_bank TO authenticated;

DROP POLICY IF EXISTS "DSP members can browse approved test bank" ON public.test_bank;
CREATE POLICY "DSP members can browse approved test bank"
ON public.test_bank FOR SELECT TO authenticated
USING (status = 'approved');

DROP POLICY IF EXISTS "DSP members can view own test bank submissions" ON public.test_bank;
CREATE POLICY "DSP members can view own test bank submissions"
ON public.test_bank FOR SELECT TO authenticated
USING (submitted_by = auth.uid());

DROP POLICY IF EXISTS "DSP members can submit test bank materials" ON public.test_bank;
CREATE POLICY "DSP members can submit test bank materials"
ON public.test_bank FOR INSERT TO authenticated
WITH CHECK (submitted_by = auth.uid() AND COALESCE(status, 'pending') = 'pending');

-- Older insert policies only checked submitted_by. Force authenticated uploads
-- into review even when those policies remain on the shared database.
CREATE OR REPLACE FUNCTION public.dsp_test_bank_start_pending()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN NEW.status := 'pending'; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS dsp_test_bank_start_pending ON public.test_bank;
CREATE TRIGGER dsp_test_bank_start_pending
BEFORE INSERT ON public.test_bank
FOR EACH ROW EXECUTE FUNCTION public.dsp_test_bank_start_pending();

DROP POLICY IF EXISTS "DSP members can upload test bank files" ON storage.objects;
CREATE POLICY "DSP members can upload test bank files"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'test-bank'
  AND (storage.foldername(name))[1] = 'submissions'
  AND (storage.foldername(name))[2] = auth.uid()::text
);

DROP POLICY IF EXISTS "DSP members can view approved test bank files" ON storage.objects;
CREATE POLICY "DSP members can view approved test bank files"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'test-bank'
  AND EXISTS (
    SELECT 1 FROM public.test_bank submission
    WHERE submission.stored_file_name = storage.objects.name
      AND submission.status = 'approved'
  )
);

DROP POLICY IF EXISTS "DSP members can remove unused test bank uploads" ON storage.objects;
CREATE POLICY "DSP members can remove unused test bank uploads"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'test-bank'
  AND (storage.foldername(name))[1] = 'submissions'
  AND (storage.foldername(name))[2] = auth.uid()::text
  AND NOT EXISTS (
    SELECT 1 FROM public.test_bank submission
    WHERE submission.stored_file_name = storage.objects.name
  )
);
