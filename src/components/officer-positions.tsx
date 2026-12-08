'use client';
import { useEffect, useState } from 'react';
import { requireSupabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { titleCase } from '@/lib/types';
type Member = {
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  role: string;
  officer_position: string | null;
  approved: boolean;
  status: string | null;
  house_membership: string | null;
  pledge_class: string | null;
  expected_graduation: number | null;
  majors: string | null;
  minors: string | null;
};
const positions = [
  'president',
  'chancellor',
  'vp_operations',
  'vp_scholarship',
  'vp_marketing',
  'historian',
  'vp_dei',
  'vp_pledge_ed',
  'vp_finance',
  'vp_professional_activities',
  'vp_community_service',
  'vp_brotherhood',
];
export function OfficerPositions({ onNotice }: { onNotice: (message: string) => void }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  async function load() {
    const { data, error } = await requireSupabase()
      .from('users')
      .select(
        'user_id,first_name,last_name,role,officer_position,approved,status,house_membership,pledge_class,expected_graduation,majors,minors',
      )
      .order('last_name');
    if (error) onNotice(error.message);
    else setMembers((data || []) as Member[]);
  }
  useEffect(() => {
    void load();
  }, []);
  async function assign(member: Member, position: string) {
    setBusy(true);
    try {
      const { error } = await requireSupabase().rpc('dsp_update_member', {
        p_user_id: member.user_id,
        p_role: position ? 'officer' : 'brother',
        p_approved: member.approved,
        p_status: member.status || 'active',
        p_house_membership: member.house_membership || '',
        p_pledge_class: member.pledge_class || '',
        p_expected_graduation: member.expected_graduation,
        p_majors: member.majors || '',
        p_minors: member.minors || '',
        p_officer_position: position || null,
      });
      if (error) throw error;
      await load();
      onNotice('Officer position saved.');
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not assign position.');
    } finally {
      setBusy(false);
    }
  }
  async function clear() {
    if (!window.confirm('Clear all officer positions after elections?')) return;
    setBusy(true);
    try {
      const { data, error } = await requireSupabase().rpc('dsp_clear_officer_positions');
      if (error) throw error;
      await load();
      onNotice(`${data || 0} officer positions cleared.`);
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not clear positions.');
    } finally {
      setBusy(false);
    }
  }
  const officers = members.filter((member) => member.role === 'officer' && member.officer_position);
  const available = members.filter(
    (member) =>
      member.role === 'brother' &&
      `${member.first_name} ${member.last_name}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <Card className="officer-positions-card">
      <CardContent className="panel-content">
        <div className="flex flex-wrap justify-between gap-2">
          <h2>Officer positions</h2>
          <Button
            variant="outline"
            disabled={busy || !officers.length}
            onClick={() => void clear()}
          >
            Clear all positions
          </Button>
        </div>
        <p className="muted">
          Assign positions after elections, or remove a position individually.
        </p>
        <div className="appeal-list officer-current-list">
          {officers.map((member) => (
            <div className="appeal-row" key={member.user_id}>
              <strong>
                {member.first_name} {member.last_name} · {titleCase(member.officer_position)}
              </strong>
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void assign(member, '')}
              >
                Remove
              </Button>
            </div>
          ))}
        </div>
        <h3 className="mt-6">Assign a position</h3>
        <Input
          className="mt-3"
          aria-label="Find a brother"
          placeholder="Search brothers"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="appeal-list officer-assignment-list mt-3">
          {available.slice(0, 20).map((member) => (
            <div className="appeal-row" key={member.user_id}>
              <strong>
                {member.first_name} {member.last_name}
              </strong>
              <select
                className="officer-position-select"
                aria-label={`Position for ${member.first_name} ${member.last_name}`}
                disabled={busy}
                defaultValue=""
                onChange={(event) => {
                  if (event.target.value) void assign(member, event.target.value);
                }}
              >
                <option value="">Choose position</option>
                {positions.map((position) => (
                  <option key={position} value={position}>
                    {titleCase(position)}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
