'use client';
import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { requireSupabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BrandMark } from '@/components/brand-mark';
export function ResetPassword() {
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const { error } = await requireSupabase().auth.updateUser({ password });
      if (error) throw error;
      router.replace('/home');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not update password.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-side reset-screen">
      <div className="auth-card">
        <div className="mobile-brand">
          <BrandMark />
          <span>Chapter Hub</span>
        </div>
        <p className="eyebrow">ACCOUNT ACCESS</p>
        <h1>Choose a new password</h1>
        <p className="muted">Open this page from the link in your reset email.</p>
        <form onSubmit={submit}>
          <label>
            New password
            <Input
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {message && (
            <p role="alert" className="form-message">
              {message}
            </p>
          )}
          <Button className="full" disabled={busy}>
            Update password
          </Button>
        </form>
        <Link href="/login" className="text-link">
          Back to sign in
        </Link>
      </div>
    </main>
  );
}
