'use client';
import { useEffect, useState } from 'react';
import { requireSupabase } from '@/lib/supabase';
export function AppealEvidenceLink({ value }: { value: string }) {
  const [url, setUrl] = useState(value.startsWith('https://') ? value : '');
  useEffect(() => {
    if (value.startsWith('https://')) {
      setUrl(value);
      return;
    }
    let active = true;
    void requireSupabase()
      .storage.from('appeal-evidence')
      .createSignedUrl(value, 600)
      .then(({ data }) => {
        if (active && data?.signedUrl) setUrl(data.signedUrl);
      });
    return () => {
      active = false;
    };
  }, [value]);
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-link">
      View evidence
    </a>
  ) : (
    <span>Evidence unavailable</span>
  );
}
