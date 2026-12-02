-- The existing test-bank policies allow the scholarship officer to read
-- submissions and documents. Include presidents and admins in that access.
DROP POLICY IF EXISTS "DSP test bank reviewers can view submissions" ON public.test_bank;
CREATE POLICY "DSP test bank reviewers can view submissions"
ON public.test_bank FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.users
    WHERE user_id = auth.uid()
      AND (
        role IN ('admin', 'president')
        OR officer_position IN ('vp_scholarship', 'scholarship', 'president')
      )
  )
);

DROP POLICY IF EXISTS "DSP test bank reviewers can view documents" ON storage.objects;
CREATE POLICY "DSP test bank reviewers can view documents"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'test-bank'
  AND EXISTS (
    SELECT 1 FROM public.users
    WHERE user_id = auth.uid()
      AND (
        role IN ('admin', 'president')
        OR officer_position IN ('vp_scholarship', 'scholarship', 'president')
      )
  )
);
