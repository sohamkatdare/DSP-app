'use client';
import { FormEvent, useEffect, useState } from 'react';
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
  const [checkingLink, setCheckingLink] = useState(true);
  const [linkReady, setLinkReady] = useState(false);
  const [linkError, setLinkError] = useState('');
  const router = useRouter();

  useEffect(() => {
    let active = true;
    async function checkLink() {
      try {
        const db = requireSupabase();
        const query = new URLSearchParams(window.location.search);
        const hash = new URLSearchParams(window.location.hash.slice(1));
        const error = query.get('error_description') || hash.get('error_description');
        if (error) throw new Error(error.replaceAll('+', ' '));

        // The browser client normally processes the recovery URL during initialization.
        let {
          data: { session },
        } = await db.auth.getSession();
        if (!session && query.get('token_hash')) {
          const result = await db.auth.verifyOtp({
            token_hash: query.get('token_hash')!,
            type: 'recovery',
          });
          if (result.error) throw result.error;
          session = result.data.session;
        } else if (!session && query.get('code')) {
          const result = await db.auth.exchangeCodeForSession(query.get('code')!);
          if (result.error) throw result.error;
          session = result.data.session;
        } else if (!session && hash.get('access_token') && hash.get('refresh_token')) {
          const result = await db.auth.setSession({
            access_token: hash.get('access_token')!,
            refresh_token: hash.get('refresh_token')!,
          });
          if (result.error) throw result.error;
          session = result.data.session;
        }
        if (!session)
          throw new Error(
            'This reset link is invalid or has expired. Request a new one from sign in.',
          );
        if (active) {
          setLinkReady(true);
          window.history.replaceState(null, '', window.location.pathname);
        }
      } catch (cause) {
        if (active)
          setLinkError(cause instanceof Error ? cause.message : 'Could not open reset link.');
      } finally {
        if (active) setCheckingLink(false);
      }
    }
    void checkLink();
    return () => {
      active = false;
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!linkReady) return;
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
        {checkingLink && <p className="muted">Checking your reset link…</p>}
        {linkError && (
          <p className="form-message" role="alert">
            {linkError}
          </p>
        )}
        {linkReady && (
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
        )}
        <Link href="/login" className="text-link">
          Back to sign in
        </Link>
      </div>
    </main>
  );
}
