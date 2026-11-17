'use client';
import { FormEvent, useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { requireSupabase, supabase } from '@/lib/supabase';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [reset, setReset] = useState(false);
  const router = useRouter();
  useEffect(() => {
    let active = true;
    void supabase?.auth
      .getSession()
      .then(({ data }) => {
        if (active && data.session) router.replace('/home');
      })
      .catch(() => {
        // The form can still report a sign-in error if checking a saved session fails.
      });
    return () => {
      active = false;
    };
  }, [router]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const db = requireSupabase();
      if (reset) {
        const { error } = await db.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setMessage('If the address has an account, a reset email is on its way.');
      } else {
        const { data, error } = await db.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        const { data: sessionData, error: sessionError } = await db.auth.getSession();
        if (sessionError || !sessionData.session || sessionData.session.user.id !== data.user?.id) {
          throw new Error(
            'Sign-in succeeded, but your session could not be saved. Please try again.',
          );
        }
        router.replace('/home');
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Sign in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page">
      <div className="auth-art">
        <div className="auth-art-main">
          <div className="login-illustration">
            <Image
              className="login-brand-image"
              src="/panda-logo.png"
              alt="Panda mascot"
              width={240}
              height={240}
              priority
            />
          </div>
          <div className="auth-art-copy">
            <h1>The DSP App.</h1>
            <p>Track your progress and standing as a brother of the Gamma Sigma chapter.</p>
          </div>
        </div>
      </div>
      <div className="auth-side">
        <div className="auth-card">
          <div className="mobile-brand">
            <Image
              className="login-mobile-brand-image"
              src="/panda-logo.png"
              alt=""
              width={56}
              height={56}
              priority
            />
            <span>Chapter Hub</span>
          </div>
          <p className="eyebrow">WELCOME BACK</p>
          <h2>{reset ? 'Reset your password' : 'Sign in to your chapter'}</h2>
          <p className="muted">
            {reset ? 'Enter your email and we’ll send you a reset link.' : ''}
          </p>
          <form onSubmit={submit}>
            <label>
              Email address
              <div className="input-icon">
                <Mail size={18} />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </div>
            </label>
            {!reset && (
              <label>
                Password
                <div className="input-icon">
                  <LockKeyhole size={18} />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                  />
                </div>
              </label>
            )}
            {message && (
              <p className="form-message" role="status">
                {message}
              </p>
            )}
            <Button className="full" disabled={busy}>
              {busy ? 'Please wait…' : reset ? 'Send reset link' : 'Sign in'}{' '}
              <ArrowRight size={18} />
            </Button>
          </form>
          <button
            className="text-button"
            onClick={() => {
              setReset(!reset);
              setMessage('');
            }}
          >
            {reset ? 'Back to sign in' : 'Forgot your password?'}
          </button>
          {!reset && (
            <p className="auth-signup">
              New to the chapter? <Link href="/signup">Create an account</Link>
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
