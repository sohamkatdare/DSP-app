'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { requireSupabase } from '@/lib/supabase';
import { titleCase } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { houseOptions, officerPositions } from '@/lib/member-options';
import { PledgeClassPicker } from '@/components/pledge-class-picker';

type Member = {
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  role: string;
  approved: boolean;
  status: string | null;
  officer_position: string | null;
  house_membership: string | null;
  pledge_class: string | null;
  expected_graduation: number | string | null;
  majors: string | null;
  minors: string | null;
  phone_number: string | null;
};
const roles = ['brother', 'pledge', 'officer', 'president', 'admin', 'abroad', 'alumni'];
export function MemberManagement({
  currentUserId,
  onNotice,
}: {
  currentUserId: string;
  onNotice: (message: string) => void;
}) {
  const [members, setMembers] = useState<Member[]>([]);
  const [selected, setSelected] = useState<Member | null>(null);
  const [draft, setDraft] = useState<Member | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [creating, setCreating] = useState(false);
  const [intake, setIntake] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone_number: '',
    uid: '',
    role: 'brother',
    pledge_class: '',
    expected_graduation: '',
    majors: '',
  });
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const rows: Member[] = [];
      for (let offset = 0; ; offset += 1000) {
        const result = await requireSupabase()
          .from('users')
          .select(
            'user_id,first_name,last_name,email,role,approved,status,officer_position,house_membership,pledge_class,expected_graduation,majors,minors,phone_number',
          )
          .is('removed_from_roster_at', null)
          .order('last_name')
          .range(offset, offset + 999);
        if (result.error) throw result.error;
        rows.push(...((result.data as Member[]) || []));
        if (!result.data || result.data.length < 1000) break;
      }
      setMembers(rows);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load members.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  function open(member: Member) {
    setSaveError('');
    setSelected(member);
    setDraft({
      ...member,
      house_membership:
        member.house_membership?.toLowerCase() === 'teinken' ? 'Tienken' : member.house_membership,
    });
  }
  function change<K extends keyof Member>(key: K, value: Member[K]) {
    setDraft((old) => (old ? { ...old, [key]: value } : old));
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setSaveError('');
    const graduation = String(draft.expected_graduation ?? '').trim();
    if (
      graduation &&
      (!/^\d{4}$/.test(graduation) || Number(graduation) < 1900 || Number(graduation) > 2200)
    ) {
      setSaveError('Enter a graduation year between 1900 and 2200, or leave it blank.');
      return;
    }
    setBusy(true);
    try {
      const { error: saveError } = await requireSupabase().rpc('dsp_update_member', {
        p_user_id: draft.user_id,
        p_role: draft.role,
        p_approved: draft.approved,
        p_status: draft.status || 'active',
        p_house_membership: draft.house_membership || '',
        p_pledge_class: draft.pledge_class || '',
        p_expected_graduation: graduation ? Number(graduation) : null,
        p_majors: draft.majors || '',
        p_minors: draft.minors || '',
        p_officer_position: draft.officer_position || null,
      });
      if (saveError) throw saveError;
      const { data: saved, error: readError } = await requireSupabase()
        .from('users')
        .select(
          'user_id,first_name,last_name,email,role,approved,status,officer_position,house_membership,pledge_class,expected_graduation,majors,minors,phone_number',
        )
        .eq('user_id', draft.user_id)
        .single();
      if (readError) throw readError;
      if (!saved)
        throw new Error(
          'The saved member could not be reloaded. Please refresh and check their details.',
        );
      const textValue = (value: string | number | null | undefined) => String(value ?? '').trim();
      if (
        saved.role !== draft.role ||
        saved.approved !== draft.approved ||
        saved.status !== (draft.status || 'active') ||
        textValue(saved.house_membership) !== textValue(draft.house_membership) ||
        textValue(saved.pledge_class) !== textValue(draft.pledge_class) ||
        textValue(saved.expected_graduation) !== graduation ||
        textValue(saved.majors) !== textValue(draft.majors) ||
        textValue(saved.minors) !== textValue(draft.minors) ||
        textValue(saved.officer_position) !==
          (draft.role === 'officer' ? textValue(draft.officer_position) : '')
      ) {
        throw new Error(
          'The update was not reflected in the member record. Please refresh and try again.',
        );
      }
      setMembers((current) =>
        current.map((member) => (member.user_id === saved.user_id ? (saved as Member) : member)),
      );
      setSelected(null);
      setDraft(null);
      onNotice('Member details saved.');
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : 'Could not save member.');
    } finally {
      setBusy(false);
    }
  }
  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const { error: createError } = await requireSupabase().rpc('create_managed_user_profile', {
        p_first_name: intake.first_name.trim(),
        p_last_name: intake.last_name.trim(),
        p_email: intake.email.trim(),
        p_phone_number: intake.phone_number.trim(),
        p_uid: intake.uid.trim(),
        p_role: intake.role,
        p_pledge_class: intake.pledge_class.trim() || null,
        p_activated_at: new Date().toISOString().slice(0, 10),
        p_expected_graduation: intake.expected_graduation || null,
        p_majors: intake.majors.trim() || null,
      });
      if (createError) throw createError;
      setCreating(false);
      setIntake({
        first_name: '',
        last_name: '',
        email: '',
        phone_number: '',
        uid: '',
        role: 'brother',
        pledge_class: '',
        expected_graduation: '',
        majors: '',
      });
      await load();
      onNotice('Member added to intake. They can now sign up.');
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not add member.');
    } finally {
      setBusy(false);
    }
  }
  async function deleteMember() {
    if (
      !draft ||
      draft.user_id === currentUserId ||
      !window.confirm(
        `Remove ${draft.first_name} ${draft.last_name} from the active roster? Their event and point history will be kept.`,
      )
    )
      return;
    setBusy(true);
    try {
      const { error: deleteError } = await requireSupabase().rpc('dsp_remove_member_from_roster', {
        p_user_id: draft.user_id,
      });
      if (deleteError) throw deleteError;
      setSelected(null);
      setDraft(null);
      await load();
      onNotice('Member removed from roster.');
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not remove member.');
    } finally {
      setBusy(false);
    }
  }
  const visible = members.filter(
    (member) =>
      (filter === 'all' ||
        (filter === 'officer'
          ? member.role === 'officer' || Boolean(member.officer_position)
          : member.role === filter)) &&
      `${member.first_name || ''} ${member.last_name || ''} ${member.email || ''} ${member.pledge_class || ''}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <>
      <Card>
        <CardContent className="panel-content">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2>Member directory</h2>
            <div className="flex gap-2">
              <Button onClick={() => setCreating(true)}>Add member</Button>
              <Button variant="outline" onClick={() => void load()}>
                Refresh
              </Button>
            </div>
          </div>
          <div className="form-grid mt-4">
            <Input
              aria-label="Search members"
              placeholder="Search name, email, or pledge class"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <select
              aria-label="Member standing"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            >
              <option value="all">All standings</option>
              {roles.map((role) => (
                <option key={role} value={role}>
                  {titleCase(role)}
                </option>
              ))}
            </select>
          </div>
          {error && (
            <p role="alert" className="form-message">
              {error}
            </p>
          )}
          {loading ? (
            <p>Loading members…</p>
          ) : (
            <div className="member-list mt-4">
              {visible.map((member) => (
                <button
                  type="button"
                  key={member.user_id}
                  className="member-row w-full text-left"
                  onClick={() => open(member)}
                >
                  <span className="avatar">{(member.first_name || 'M')[0]}</span>
                  <span className="flex-1">
                    <strong>
                      {member.first_name} {member.last_name}
                    </strong>
                    <p>
                      {member.email} · {member.pledge_class || 'No class'}
                    </p>
                  </span>
                  <span>{titleCase(member.role)}</span>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setSelected(null);
            setDraft(null);
            setSaveError('');
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          {draft && (
            <>
              <DialogTitle>
                {draft.first_name} {draft.last_name}
              </DialogTitle>
              <DialogDescription>
                {draft.email} · {draft.phone_number || 'No phone'}
              </DialogDescription>
              <form className="stack-form" onSubmit={save}>
                <div className="form-grid">
                  <label>
                    Brother standing
                    <select
                      value={draft.role}
                      onChange={(event) => change('role', event.target.value)}
                    >
                      {roles.map((role) => (
                        <option key={role} value={role}>
                          {titleCase(role)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Account status
                    <select
                      value={draft.status || 'active'}
                      onChange={(event) => change('status', event.target.value)}
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </label>
                </div>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={draft.approved}
                    disabled={draft.user_id === currentUserId}
                    onChange={(event) => change('approved', event.target.checked)}
                  />{' '}
                  Approved account
                </label>
                {draft.role === 'officer' && (
                  <label>
                    Officer position
                    <select
                      value={draft.officer_position || ''}
                      onChange={(event) => change('officer_position', event.target.value)}
                    >
                      <option value="">Choose a position</option>
                      {draft.officer_position &&
                        !officerPositions.some((item) => item.value === draft.officer_position) && (
                          <option value={draft.officer_position}>
                            {draft.officer_position} (existing)
                          </option>
                        )}
                      {officerPositions.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="form-grid">
                  <label>
                    House membership
                    <select
                      value={draft.house_membership || ''}
                      onChange={(event) => change('house_membership', event.target.value)}
                    >
                      <option value="">No house</option>
                      {draft.house_membership &&
                        !houseOptions.some((name) => name === draft.house_membership) && (
                          <option value={draft.house_membership}>
                            {draft.house_membership} (existing)
                          </option>
                        )}
                      {houseOptions.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="member-picker-field">
                    <span>Pledge class</span>
                    <PledgeClassPicker
                      value={draft.pledge_class || ''}
                      onChange={(value) => change('pledge_class', value)}
                    />
                  </div>
                </div>
                <label>
                  Graduation year
                  <Input
                    type="text"
                    inputMode="numeric"
                    value={draft.expected_graduation ?? ''}
                    onChange={(event) => change('expected_graduation', event.target.value)}
                  />
                </label>
                <label>
                  Majors
                  <Input
                    value={draft.majors || ''}
                    onChange={(event) => change('majors', event.target.value)}
                  />
                </label>
                <label>
                  Minors
                  <Input
                    value={draft.minors || ''}
                    onChange={(event) => change('minors', event.target.value)}
                  />
                </label>
                {saveError && (
                  <p role="alert" className="form-message">
                    {saveError}
                  </p>
                )}
                <div className="form-actions">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setSelected(null);
                      setDraft(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={busy}>
                    {busy ? 'Saving…' : 'Save member'}
                  </Button>
                </div>
              </form>
              <Button
                className="mt-3"
                type="button"
                variant="outline"
                disabled={busy || draft.user_id === currentUserId}
                onClick={() => void deleteMember()}
              >
                Remove from roster
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={creating}
        onOpenChange={(open) => {
          if (!busy) setCreating(open);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogTitle>Add member to intake</DialogTitle>
          <DialogDescription>
            They can create their account after their chapter record is added.
          </DialogDescription>
          <form className="stack-form" onSubmit={create}>
            {(
              [
                'first_name',
                'last_name',
                'email',
                'phone_number',
                'uid',
                'expected_graduation',
                'majors',
              ] as const
            ).map((field) => (
              <label key={field}>
                {field.replaceAll('_', ' ')}
                <Input
                  required={['first_name', 'last_name', 'email', 'phone_number', 'uid'].includes(
                    field,
                  )}
                  type={
                    field === 'email'
                      ? 'email'
                      : field === 'expected_graduation'
                        ? 'number'
                        : 'text'
                  }
                  value={intake[field]}
                  onChange={(event) =>
                    setIntake((old) => ({ ...old, [field]: event.target.value }))
                  }
                />
              </label>
            ))}
            <div className="member-picker-field">
              <span>Pledge class</span>
              <PledgeClassPicker
                value={intake.pledge_class}
                onChange={(value) => setIntake((old) => ({ ...old, pledge_class: value }))}
              />
            </div>
            <label>
              Standing
              <select
                value={intake.role}
                onChange={(event) => setIntake((old) => ({ ...old, role: event.target.value }))}
              >
                <option value="brother">Brother</option>
                <option value="pledge">Pledge</option>
              </select>
            </label>
            <Button disabled={busy}>{busy ? 'Adding…' : 'Add member'}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
