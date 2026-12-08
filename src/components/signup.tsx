'use client';
import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { requireSupabase } from '@/lib/supabase';
import { BrandMark } from '@/components/brand-mark';

type Intake = {
  id?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  pledge_class?: string;
  uid?: string;
};
export function Signup() {
  const [step, setStep] = useState(1);
  const [role, setRole] = useState<'brother' | 'pledge'>('brother');
  const [phone, setPhone] = useState('');
  const [uid, setUid] = useState('');
  const [intake, setIntake] = useState<Intake | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [graduation, setGraduation] = useState('');
  const [majors, setMajors] = useState('');
  const [race, setRace] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const router = useRouter();
  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const digits = phone.replace(/\D/g, '');
      const memberId = uid.trim();
      if (digits.length < 10 || digits.length > 15 || !/^\d+$/.test(memberId))
        throw new Error('Enter a valid phone number and numeric UID.');
      const db = requireSupabase();
      const { data, error } = await db.rpc('verify_member_intake', {
        p_role: role,
        p_phone_number: digits,
        p_uid: memberId,
      });
      if (error) throw error;
      if (!data)
        throw new Error(
          'We could not verify your details. Ask chapter leadership to check your intake record.',
        );
      const record = data as Intake;
      setIntake(record);
      setEmail(record.email || '');
      setStep(2);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  }
  async function create(e: FormEvent) {
    e.preventDefault();
    if (!intake) return;
    setBusy(true);
    setMessage('');
    try {
      const db = requireSupabase();
      const result = await db.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: { emailRedirectTo: `${window.location.origin}/home` },
      });
      if (result.error) throw result.error;
      if (!result.data.user) throw new Error('Account creation did not complete.');
      if (!result.data.session) {
        setMessage(
          'Check your email to confirm your account, then sign in. If your profile is incomplete, contact chapter leadership.',
        );
        return;
      }
      const fullName = {
        first: intake.first_name?.trim() || '',
        last: intake.last_name?.trim() || '',
      };
      const { error } = await db.rpc('complete_member_signup', {
        p_first_name: fullName.first,
        p_last_name: fullName.last,
        p_email: email.trim().toLowerCase(),
        p_role: role,
        p_phone_number: phone.replace(/\D/g, ''),
        p_uid: uid.trim(),
        p_pledge_class: intake.pledge_class || null,
        p_auth_user_id: result.data.user.id,
      });
      if (error) throw error;
      if (graduation || majors.trim() || race.trim()) {
        const profile = await db
          .from('users')
          .update({
            expected_graduation: graduation ? Number(graduation) : null,
            majors: majors.trim() || null,
            race: race.trim() || null,
          })
          .eq('user_id', result.data.user.id);
        if (profile.error) throw profile.error;
      }
      router.replace('/home');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not finish account setup.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="signup-page">
      <div className="signup-header">
        <Link href="/login" className="sidebar-brand">
          <BrandMark />
          <span>
            <strong>Chapter Hub</strong>
            <small>DELTA SIGMA PI</small>
          </span>
        </Link>
      </div>
      <div className="signup-card">
        <p className="eyebrow">JOIN YOUR CHAPTER</p>
        <h1>Create your account</h1>
        <div className="signup-steps">
          <span className={step >= 1 ? 'active' : ''}>
            <Check size={13} /> Verify membership
          </span>
          <span className={step >= 2 ? 'active' : ''}>
            <Check size={13} /> Set up sign in
          </span>
        </div>
        {step === 1 ? (
          <form className="stack-form" onSubmit={verify}>
            <label>
              Member type
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'brother' | 'pledge')}
              >
                <option value="brother">Brother</option>
                <option value="pledge">Pledge</option>
              </select>
            </label>
            <label>
              Phone number
              <Input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone on your chapter record"
              />
            </label>
            <label>
              UID
              <Input
                inputMode="numeric"
                required
                value={uid}
                onChange={(e) => setUid(e.target.value)}
                placeholder="Your university ID"
              />
            </label>
            {message && (
              <p className="form-message" role="alert">
                {message}
              </p>
            )}
            <Button disabled={busy}>
              {busy ? 'Verifying…' : 'Verify membership'} <ArrowRight size={16} />
            </Button>
          </form>
        ) : (
          <form className="stack-form" onSubmit={create}>
            <div className="verified-record">
              <Check size={18} />
              <div>
                <strong>
                  {intake?.first_name} {intake?.last_name}
                </strong>
                <p>{intake?.pledge_class || titleCase(role)}</p>
              </div>
            </div>
            <label>
              Email
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              Password
              <Input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <label>
              Expected graduation year (optional)
              <Input
                type="number"
                min="1900"
                max="2200"
                value={graduation}
                onChange={(event) => setGraduation(event.target.value)}
              />
            </label>
            <label>
              Majors or intended majors (optional)
              <Input value={majors} onChange={(event) => setMajors(event.target.value)} />
            </label>
            <label>
              Race or ethnicity (optional)
              <Input value={race} onChange={(event) => setRace(event.target.value)} />
            </label>
            {message && (
              <p className="form-message" role="status">
                {message}
              </p>
            )}
            <div className="form-actions">
              <Button variant="outline" type="button" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button disabled={busy}>{busy ? 'Creating…' : 'Create account'}</Button>
            </div>
          </form>
        )}
        <p className="auth-signup">
          Already have an account? <Link href="/login">Sign in</Link>
        </p>
      </div>
    </main>
  );
}
function titleCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
