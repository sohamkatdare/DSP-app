'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { requireSupabase } from '@/lib/supabase';
import { formatDate } from '@/lib/types';

type Pledge = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone_number: string | null;
  uid: string | null;
  dob: string | null;
  created_at: string;
};

export function PledgesView({
  userId,
  onNotice,
}: {
  userId: string;
  onNotice: (message: string) => void;
}) {
  const [pledges, setPledges] = useState<Pledge[]>([]);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [uid, setUid] = useState('');
  const [dob, setDob] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [toDelete, setToDelete] = useState<Pledge | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const result = await requireSupabase()
      .from('pledges')
      .select('id,first_name,last_name,email,phone_number,uid,dob,created_at')
      .order('created_at', { ascending: false });
    if (result.error) setError(result.error.message);
    else setPledges((result.data || []) as Pledge[]);
    setLoading(false);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function addPledge(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const { error: insertError } = await requireSupabase()
        .from('pledges')
        .insert({
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          email: email.trim().toLowerCase(),
          phone_number: phone.trim() || null,
          uid: uid.trim() || null,
          dob: dob || null,
          created_by: userId,
        });
      if (insertError) throw insertError;
      setFirstName('');
      setLastName('');
      setEmail('');
      setPhone('');
      setUid('');
      setDob('');
      setShowForm(false);
      await load();
      onNotice('Pledge added.');
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not add pledge.');
    } finally {
      setBusy(false);
    }
  }

  async function deletePledge() {
    if (!toDelete) return;
    setBusy(true);
    try {
      const { error: deleteError } = await requireSupabase()
        .from('pledges')
        .delete()
        .eq('id', toDelete.id);
      if (deleteError) throw deleteError;
      setToDelete(null);
      await load();
      onNotice('Pledge deleted.');
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not delete pledge.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="content-stack">
      <Card>
        <CardContent className="panel-content">
          <div className="test-bank-heading">
            <div>
              <p className="eyebrow">PLEDGE EDUCATION</p>
              <h2>Prospective members</h2>
              <p className="muted">Track pledges before they create full accounts.</p>
            </div>
            <Button onClick={() => setShowForm((current) => !current)}>
              {showForm ? 'Cancel' : 'Add pledge'}
            </Button>
          </div>
          {showForm && (
            <form className="stack-form pledge-form" onSubmit={addPledge}>
              <label>
                First name
                <Input
                  required
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                />
              </label>
              <label>
                Last name
                <Input
                  required
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                />
              </label>
              <label>
                Email
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <label>
                Phone
                <Input
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                />
              </label>
              <label>
                University ID
                <Input value={uid} onChange={(event) => setUid(event.target.value)} />
              </label>
              <label>
                Date of birth
                <Input type="date" value={dob} onChange={(event) => setDob(event.target.value)} />
              </label>
              <Button disabled={busy}>{busy ? 'Saving…' : 'Save pledge'}</Button>
            </form>
          )}
          {error && (
            <p className="form-message" role="alert">
              {error}
            </p>
          )}
          {loading ? (
            <p className="muted">Loading pledges…</p>
          ) : pledges.length ? (
            pledges.map((pledge) => (
              <div className="review-row pledge-row" key={pledge.id}>
                <div>
                  <strong>
                    {pledge.first_name} {pledge.last_name}
                  </strong>
                  <p>
                    {pledge.email}
                    {pledge.phone_number ? ` · ${pledge.phone_number}` : ''}
                  </p>
                  <small>
                    Added {formatDate(pledge.created_at)}
                    {pledge.uid ? ` · ID ${pledge.uid}` : ''}
                  </small>
                </div>
                <Button variant="outline" size="sm" onClick={() => setToDelete(pledge)}>
                  Delete
                </Button>
              </div>
            ))
          ) : (
            <p className="muted">No pledges have been added yet.</p>
          )}
        </CardContent>
      </Card>
      <Dialog open={Boolean(toDelete)} onOpenChange={(open) => !open && !busy && setToDelete(null)}>
        <DialogContent>
          <DialogTitle>Delete pledge?</DialogTitle>
          <DialogDescription>
            This will remove {toDelete?.first_name} {toDelete?.last_name} from the prospective
            member list.
          </DialogDescription>
          <div className="form-actions mt-5">
            <Button variant="outline" disabled={busy} onClick={() => setToDelete(null)}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={() => void deletePledge()}>
              {busy ? 'Deleting…' : 'Delete pledge'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
