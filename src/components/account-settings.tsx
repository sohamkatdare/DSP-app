'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Download, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { requireSupabase } from '@/lib/supabase';

type Consent = { analytics: boolean; demographics: boolean; academic: boolean; housing: boolean };
const initial: Consent = { analytics: false, demographics: false, academic: false, housing: false };
const choices: { key: keyof Consent; title: string; detail: string }[] = [
  {
    key: 'analytics',
    title: 'Chapter analytics',
    detail: 'Allow your information to be included in chapter-level reports.',
  },
  {
    key: 'demographics',
    title: 'Demographic details',
    detail: 'Allow optional demographic information to be used in chapter insights.',
  },
  {
    key: 'academic',
    title: 'Academic details',
    detail: 'Allow optional major, minor, and graduation details in reports.',
  },
  {
    key: 'housing',
    title: 'Housing details',
    detail: 'Allow optional living and house membership details in reports.',
  },
];

export function AccountSettings({
  userId,
  onNotice,
}: {
  userId: string;
  onNotice: (message: string) => void;
}) {
  const [consent, setConsent] = useState<Consent>(initial);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState('');
  const [deleting, setDeleting] = useState(false);
  async function deleteAccount() {
    if (confirmDelete !== 'DELETE MY ACCOUNT') return;
    setDeleting(true);
    setError('');
    try {
      const db = requireSupabase();
      const { data, error: deleteError } = await db.rpc('dsp_delete_my_account');
      if (deleteError) throw deleteError;
      if (data && typeof data === 'object' && 'success' in data && !data.success)
        throw new Error(String(data.error || 'Account deletion failed.'));
      await db.auth.signOut();
      window.location.assign('/login');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete account.');
    } finally {
      setDeleting(false);
    }
  }

  useEffect(() => {
    if (!userId) return;
    let live = true;
    requireSupabase()
      .from('users')
      .select('consent_analytics,consent_demographics,consent_academic,consent_housing')
      .eq('user_id', userId)
      .single()
      .then(({ data, error: queryError }) => {
        if (!live) return;
        if (queryError) setError(queryError.message);
        else if (data)
          setConsent({
            analytics: Boolean(data.consent_analytics),
            demographics: Boolean(data.consent_demographics),
            academic: Boolean(data.consent_academic),
            housing: Boolean(data.consent_housing),
          });
        setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [userId]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const { data, error: updateError } = await requireSupabase()
        .from('users')
        .update({
          consent_analytics: consent.analytics,
          consent_demographics: consent.demographics,
          consent_academic: consent.academic,
          consent_housing: consent.housing,
          consent_updated_at: new Date().toISOString(),
          privacy_policy_version: '1.0.0',
        })
        .eq('user_id', userId)
        .select('user_id')
        .single();
      if (updateError) throw updateError;
      if (!data) throw new Error('Your preferences were not saved.');
      onNotice('Your data preferences were saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save preferences.');
    } finally {
      setSaving(false);
    }
  }

  async function exportData() {
    setExporting(true);
    setError('');
    try {
      const db = requireSupabase();
      const [profile, attendance, registrations, appeals, feedback, testBank] = await Promise.all([
        db.from('users').select('*').eq('user_id', userId).single(),
        db.from('event_attendance').select('*').eq('user_id', userId),
        db.from('event_registration').select('*').eq('user_id', userId),
        db.from('point_appeal').select('*').eq('user_id', userId),
        db.from('event_feedback').select('*').eq('user_id', userId),
        db.from('test_bank').select('*').eq('submitted_by', userId),
      ]);
      const failed = [profile, attendance, registrations, appeals, feedback, testBank].find(
        (result) => result.error,
      );
      if (failed?.error) throw failed.error;
      const content = JSON.stringify(
        {
          exported_at: new Date().toISOString(),
          profile: profile.data,
          attendance: attendance.data,
          registrations: registrations.data,
          appeals: appeals.data,
          feedback: feedback.data,
          test_bank: testBank.data,
        },
        null,
        2,
      );
      const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `dsp-account-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      onNotice('Your account data download is ready.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not export your data.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="content-stack">
      <div className="two-col">
        <Card>
          <CardContent className="panel-content">
            <div className="settings-title">
              <div className="big-icon">
                <ShieldCheck size={24} />
              </div>
              <div>
                <p className="eyebrow">PRIVACY</p>
                <h2>Data preferences</h2>
              </div>
            </div>
            <p className="muted">
              Choose which optional information can be used in chapter reports. You can change these
              choices at any time.
            </p>
            <form onSubmit={save} className="settings-form">
              {choices.map((choice) => (
                <label className="consent-row" key={choice.key}>
                  <span>
                    <strong>{choice.title}</strong>
                    <small>{choice.detail}</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={consent[choice.key]}
                    onChange={(event) =>
                      setConsent((previous) => ({
                        ...previous,
                        [choice.key]: event.target.checked,
                      }))
                    }
                    disabled={loading || saving}
                  />
                </label>
              ))}
              {error && (
                <p role="alert" className="form-message">
                  {error}
                </p>
              )}
              <Button disabled={loading || saving}>
                {saving ? 'Saving…' : 'Save preferences'}
              </Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="panel-content">
            <p className="eyebrow">YOUR INFORMATION</p>
            <h2>Download your data</h2>
            <p className="muted">
              Get a JSON copy of your profile, event participation, registrations, appeals,
              feedback, and test bank submissions.
            </p>
            <Button variant="outline" disabled={exporting} onClick={() => void exportData()}>
              <Download size={16} />
              {exporting ? 'Preparing…' : 'Download data'}
            </Button>
            <p className="settings-policy">
              Read the{' '}
              <a
                href="https://sites.google.com/terpmail.umd.edu/dspapp/privacy-policy?authuser=0"
                target="_blank"
                rel="noopener noreferrer"
              >
                privacy policy
              </a>
              .
            </p>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardContent className="panel-content">
          <h2>Privacy and account</h2>
          <p>
            <a
              className="inline-link"
              href="https://sites.google.com/terpmail.umd.edu/dspapp/privacy-policy?authuser=0"
              target="_blank"
              rel="noopener noreferrer"
            >
              Privacy policy
            </a>{' '}
            ·{' '}
            <a
              className="inline-link"
              href="https://sites.google.com/terpmail.umd.edu/dspapp/terms-of-service?authuser=0"
              target="_blank"
              rel="noopener noreferrer"
            >
              Terms of service
            </a>
          </p>
          <details className="mt-4">
            <summary>Delete my account</summary>
            <p className="muted">
              Your profile will be removed according to the chapter deletion process. Download your
              data first if you need a copy.
            </p>
            <label>
              Type DELETE MY ACCOUNT to confirm
              <Input
                value={confirmDelete}
                onChange={(event) => setConfirmDelete(event.target.value)}
              />
            </label>
            <Button
              className="mt-3"
              variant="outline"
              disabled={deleting || confirmDelete !== 'DELETE MY ACCOUNT'}
              onClick={() => void deleteAccount()}
            >
              {deleting ? 'Deleting…' : 'Delete account'}
            </Button>
          </details>
        </CardContent>
      </Card>
    </div>
  );
}
