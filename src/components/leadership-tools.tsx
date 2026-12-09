'use client';
import { useEffect, useState } from 'react';
import { requireSupabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ChevronDown } from 'lucide-react';
type Feedback = {
  id: string;
  user_id: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
};
type Member = {
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  pledge_class: string | null;
};
type Category = { name: string; display_name: string; threshold: number };
type Event = {
  id: string;
  title: string;
  point_type: string;
  point_value: number;
  start_time: string;
  status: string;
};
type RecordRow = { user_id: string; event_id: string };
export function FeedbackInbox({
  onNotice,
  canManage,
}: {
  onNotice: (message: string) => void;
  canManage: boolean;
}) {
  const [items, setItems] = useState<Feedback[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState('pending');
  const [busy, setBusy] = useState('');
  async function load() {
    const db = requireSupabase();
    const { data, error } = await db
      .from('admin_feedback')
      .select('id,user_id,subject,message,status,created_at')
      .order('created_at', { ascending: false });
    if (error) {
      onNotice(error.message);
      return;
    }
    const rows = (data as Feedback[]) || [];
    setItems(rows);
    const ids = [...new Set(rows.map((row) => row.user_id))];
    if (ids.length) {
      const users = await db
        .from('users')
        .select('user_id,first_name,last_name')
        .in('user_id', ids);
      if (!users.error)
        setNames(
          Object.fromEntries(
            (users.data || []).map((user) => [
              user.user_id,
              `${user.first_name || ''} ${user.last_name || ''}`.trim(),
            ]),
          ),
        );
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function update(item: Feedback, status?: string) {
    setBusy(item.id);
    try {
      const query = requireSupabase().from('admin_feedback');
      const result = status
        ? await query.update({ status }).eq('id', item.id)
        : await query.delete().eq('id', item.id);
      if (result.error) throw result.error;
      await load();
      onNotice(status ? 'Feedback updated.' : 'Feedback deleted.');
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not update feedback.');
    } finally {
      setBusy('');
    }
  }
  return (
    <Card>
      <CardContent className="panel-content">
        <h2>Member feedback</h2>
        <div className="flex gap-2 mt-4">
          {['pending', 'resolved', 'all'].map((value) => (
            <Button
              key={value}
              variant={filter === value ? 'default' : 'outline'}
              onClick={() => setFilter(value)}
            >
              {value[0].toUpperCase() + value.slice(1)} (
              {items.filter((item) => value === 'all' || item.status === value).length})
            </Button>
          ))}
        </div>
        <div className="appeal-list mt-4">
          {items
            .filter((item) => filter === 'all' || item.status === filter)
            .map((item) => (
              <div className="review-row" key={item.id}>
                <div>
                  <strong>{item.subject}</strong>
                  <p>
                    {names[item.user_id] || 'Member'} ·{' '}
                    {new Date(item.created_at).toLocaleDateString()}
                  </p>
                  <p>{item.message}</p>
                </div>
                {canManage ? (
                  <div className="flex gap-2">
                    {item.status === 'pending' ? (
                      <Button
                        disabled={busy === item.id}
                        onClick={() => void update(item, 'resolved')}
                      >
                        Resolve
                      </Button>
                    ) : (
                      <Button
                        disabled={busy === item.id}
                        onClick={() => void update(item, 'pending')}
                      >
                        Reopen
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      disabled={busy === item.id}
                      onClick={() => {
                        if (window.confirm('Delete this feedback?')) void update(item);
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                ) : (
                  <span className="muted">{item.status}</span>
                )}
              </div>
            ))}
        </div>
      </CardContent>
    </Card>
  );
}
export function MemberProgress({ onNotice }: { onNotice: (message: string) => void }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [scores, setScores] = useState<
    Record<string, Record<string, { points: number; events: string[] }>>
  >({});
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [progressFilter, setProgressFilter] = useState<'all' | 'needs-attention' | 'complete'>(
    'all',
  );
  async function load() {
    setLoading(true);
    try {
      const db = requireSupabase();
      const semester = await db.rpc('get_current_semester_start');
      if (semester.error) throw semester.error;
      const [users, cats, events] = await Promise.all([
        db
          .from('users')
          .select('user_id,first_name,last_name,pledge_class')
          .eq('approved', true)
          .in('role', ['brother', 'officer', 'president', 'pledge']),
        db
          .from('point_categories')
          .select('name,display_name,threshold')
          .eq('is_active', true)
          .order('sort_order'),
        db
          .from('events')
          .select('id,title,point_type,point_value,start_time,status')
          .eq('status', 'approved')
          .gte('start_time', semester.data),
      ]);
      if (users.error || cats.error || events.error)
        throw users.error || cats.error || events.error;
      const eventRows = (events.data as Event[]) || [];
      const ids = eventRows.map((row) => row.id);
      const [attendance, appeals] = ids.length
        ? await Promise.all([
            db.from('event_attendance').select('user_id,event_id').in('event_id', ids),
            db
              .from('point_appeal')
              .select('user_id,event_id')
              .eq('status', 'approved')
              .in('event_id', ids),
          ])
        : [
            { data: [], error: null },
            { data: [], error: null },
          ];
      if (attendance.error || appeals.error) throw attendance.error || appeals.error;
      const byId = new Map(eventRows.map((row) => [row.id, row]));
      const result: Record<string, Record<string, { points: number; events: string[] }>> = {};
      const seen = new Set<string>();
      [
        ...((attendance.data || []) as RecordRow[]),
        ...((appeals.data || []) as RecordRow[]),
      ].forEach((row) => {
        const key = `${row.user_id}:${row.event_id}`;
        if (seen.has(key)) return;
        seen.add(key);
        const event = byId.get(row.event_id);
        if (!event) return;
        const category = event.point_type || 'No Point';
        result[row.user_id] ||= {};
        result[row.user_id][category] ||= { points: 0, events: [] };
        result[row.user_id][category].points += Number(event.point_value || 0);
        result[row.user_id][category].events.push(event.title);
      });
      setMembers((users.data as Member[]) || []);
      setCategories((cats.data as Category[]) || []);
      setScores(result);
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not load progress.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const progressRows = members.map((member) => {
    const memberScores = scores[member.user_id] || {};
    const met = categories.filter(
      (category) => (memberScores[category.name]?.points || 0) >= category.threshold,
    ).length;
    const total = Object.values(memberScores).reduce((sum, cell) => sum + cell.points, 0);
    return { member, memberScores, met, total };
  });
  const completeCount = categories.length
    ? progressRows.filter((row) => row.met === categories.length).length
    : 0;
  const filteredRows = progressRows.filter((row) => {
    const { member, met } = row;
    const matchesSearch =
      `${member.first_name || ''} ${member.last_name || ''} ${member.pledge_class || ''}`
        .toLowerCase()
        .includes(query.trim().toLowerCase());
    if (!matchesSearch) return false;
    if (progressFilter === 'complete') return categories.length > 0 && met === categories.length;
    if (progressFilter === 'needs-attention') return met < categories.length;
    return true;
  });
  return (
    <Card className="member-progress-card">
      <CardContent className="panel-content">
        <div className="member-progress-heading">
          <div>
            <p className="eyebrow">CURRENT SEMESTER</p>
            <h2>Member progress</h2>
            <p className="muted">Select a member to see their progress by category.</p>
          </div>
          <Button variant="outline" onClick={() => void load()}>
            Refresh
          </Button>
        </div>
        {loading ? (
          <p className="muted">Loading progress…</p>
        ) : (
          <>
            <div className="member-progress-overview">
              <div>
                <strong>{members.length}</strong>
                <span>Members</span>
              </div>
              <div>
                <strong>{completeCount}</strong>
                <span>All targets met</span>
              </div>
              <div>
                <strong>{members.length - completeCount}</strong>
                <span>Need attention</span>
              </div>
            </div>
            <div className="member-progress-toolbar">
              <Input
                aria-label="Search member progress"
                placeholder="Search member or pledge class"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <div className="member-progress-filters" aria-label="Filter member progress">
                {(
                  [
                    ['all', 'All'],
                    ['needs-attention', 'Need attention'],
                    ['complete', 'Complete'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={progressFilter === value ? 'active' : ''}
                    aria-pressed={progressFilter === value}
                    onClick={() => setProgressFilter(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <p className="member-progress-count">
              Showing {filteredRows.length} of {members.length} members
            </p>
            <div className="member-progress-list">
              {filteredRows.map(({ member, memberScores, met, total }) => (
                <details className="member-progress-row" key={member.user_id}>
                  <summary>
                    <span className="member-progress-identity">
                      <strong>
                        {member.first_name} {member.last_name}
                      </strong>
                      <small>{member.pledge_class || 'No class'}</small>
                    </span>
                    <span className="member-progress-status">
                      <span className="member-progress-bar">
                        <span
                          style={{
                            width: `${categories.length ? (met / categories.length) * 100 : 0}%`,
                          }}
                        />
                      </span>
                      <small>
                        {met} of {categories.length} targets met
                      </small>
                    </span>
                    <span className="member-progress-total">
                      <strong>{total}</strong>
                      <small>points</small>
                    </span>
                    <ChevronDown className="member-progress-chevron" size={18} aria-hidden="true" />
                  </summary>
                  <div className="member-progress-details">
                    {categories.map((category) => {
                      const cell = memberScores[category.name];
                      const points = cell?.points || 0;
                      const metTarget = points >= category.threshold;
                      return (
                        <div
                          className={`member-progress-category ${metTarget ? 'met' : 'unmet'}`}
                          key={category.name}
                          title={cell?.events.join(', ') || 'No counted events'}
                        >
                          <span>{category.display_name}</span>
                          <strong>
                            {points} <small>/ {category.threshold}</small>
                          </strong>
                        </div>
                      );
                    })}
                  </div>
                </details>
              ))}
              {!filteredRows.length && (
                <p className="member-progress-empty">No members match this search and filter.</p>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
