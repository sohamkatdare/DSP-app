INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES ('appeal-evidence','appeal-evidence',false,10485760,ARRAY['image/jpeg','image/png','image/webp','application/pdf'])
ON CONFLICT (id) DO NOTHING;
CREATE POLICY "DSP members upload own appeal evidence" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'appeal-evidence' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "DSP appeal evidence is readable by owner and officers" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'appeal-evidence' AND (
    (storage.foldername(name))[1] = auth.uid()::text OR EXISTS (
      SELECT 1 FROM public.users WHERE user_id = auth.uid() AND role IN ('admin','president','officer')
    )
  ));
