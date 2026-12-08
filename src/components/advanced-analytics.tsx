'use client';
import { useEffect, useState } from 'react';
import { requireSupabase } from '@/lib/supabase';
import { Card, CardContent } from '@/components/ui/card';
type Event = {
  id: string;
  title: string;
  start_time: string;
  point_type: string | null;
  point_value: number | null;
  created_by_position: string | null;
  status: string | null;
};
type Feedback = {
  event_id: string;
  rating: number;
  comments: string | null;
  would_attend_again: boolean | null;
  well_organized: boolean | null;
};
type Attendance = { event_id: string; user_id: string };
type User = {
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  role: string | null;
  pledge_class: string | null;
  house_membership: string | null;
};
export function AdvancedAnalytics({
  position,
  leader,
}: {
  position: string | null;
  leader: boolean;
}) {
  const [events, setEvents] = useState<Event[]>([]);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [pointRecords, setPointRecords] = useState<Attendance[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const db = requireSupabase();
        const semester = await db.rpc('get_current_semester_start');
        if (semester.error) throw semester.error;
        const [eventRows, userRows] = await Promise.all([
          db
            .from('events')
            .select('id,title,start_time,point_type,point_value,created_by_position,status')
            .eq('status', 'approved')
            .gte('start_time', semester.data),
          db
            .from('users')
            .select('user_id,first_name,last_name,role,pledge_class,house_membership')
            .eq('approved', true),
        ]);
        if (eventRows.error || userRows.error) throw eventRows.error || userRows.error;
        const ids = (eventRows.data || []).map((row) => row.id);
        const [att, fb, appeals] = ids.length
          ? await Promise.all([
              db.from('event_attendance').select('event_id,user_id').in('event_id', ids),
              db
                .from('event_feedback')
                .select('event_id,rating,comments,would_attend_again,well_organized')
                .in('event_id', ids),
              db
                .from('point_appeal')
                .select('event_id,user_id')
                .eq('status', 'approved')
                .in('event_id', ids),
            ])
          : [
              { data: [], error: null },
              { data: [], error: null },
              { data: [], error: null },
            ];
        if (att.error || fb.error || appeals.error) throw att.error || fb.error || appeals.error;
        if (live) {
          setEvents((eventRows.data as Event[]) || []);
          setUsers((userRows.data as User[]) || []);
          setAttendance((att.data as Attendance[]) || []);
          setPointRecords([
            ...new Map(
              [...(att.data || []), ...(appeals.data || [])].map((row) => [
                `${row.user_id}:${row.event_id}`,
                row,
              ]),
            ).values(),
          ]);
          setFeedback((fb.data as Feedback[]) || []);
        }
      } catch (cause) {
        if (live) setError(cause instanceof Error ? cause.message : 'Could not load analytics.');
      }
    }
    void load();
    return () => {
      live = false;
    };
  }, []);
  const own = events.filter((event) => event.created_by_position === position);
  const ownIds = new Set(own.map((event) => event.id));
  const ownAttendance = attendance.filter((row) => ownIds.has(row.event_id));
  const ownFeedback = feedback.filter((row) => ownIds.has(row.event_id));
  const average = (values: number[]) =>
    values.length ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1) : '—';
  const eventAttendance = (event: Event) =>
    attendance.filter((row) => row.event_id === event.id).length;
  const ownAverage = own.length ? ownAttendance.length / own.length : 0;
  const chapterAverage = events.length ? attendance.length / events.length : 0;
  const now = new Date();
  const month = (event: Event) => {
    const date = new Date(event.start_time);
    return date.getFullYear() * 12 + date.getMonth();
  };
  const thisMonth = now.getFullYear() * 12 + now.getMonth();
  const currentMonthEvents = own.filter((event) => month(event) === thisMonth).length;
  const previousMonthEvents = own.filter((event) => month(event) === thisMonth - 1).length;
  const growth = previousMonthEvents
    ? Math.round(((currentMonthEvents - previousMonthEvents) / previousMonthEvents) * 100)
    : null;
  const engagement = users.length
    ? Math.round((new Set(ownAttendance.map((row) => row.user_id)).size / users.length) * 100)
    : 0;
  const points = new Map<string, number>();
  const categories = new Map<string, { events: number; attendance: number; points: number }>();
  events.forEach((event) => {
    const key = event.point_type || 'No point';
    const row = categories.get(key) || { events: 0, attendance: 0, points: 0 };
    row.events++;
    categories.set(key, row);
  });
  pointRecords.forEach((row) => {
    const event = events.find((item) => item.id === row.event_id);
    if (!event) return;
    const value = Number(event.point_value || 0);
    points.set(row.user_id, (points.get(row.user_id) || 0) + value);
    const category = categories.get(event.point_type || 'No point')!;
    category.attendance++;
    category.points += value;
  });
  const names = new Map(
    users.map((user) => [user.user_id, `${user.first_name || ''} ${user.last_name || ''}`.trim()]),
  );
  const group = (field: 'pledge_class' | 'house_membership') => {
    const totals = new Map<string, number>();
    users.forEach((user) => {
      const rawName = user[field]?.trim();
      if (!rawName) return;
      const name =
        field === 'house_membership' && ['teinken', 'tienken'].includes(rawName.toLowerCase())
          ? 'Tienken'
          : rawName;
      totals.set(name, (totals.get(name) || 0) + (points.get(user.user_id) || 0));
    });
    return [...totals].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);
  };
  const categoryRows = [...categories].sort((a, b) => b[1].attendance - a[1].attendance);
  const maxCategoryAttendance = Math.max(1, ...categoryRows.map(([, row]) => row.attendance));
  const topPerformers = [...points].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const ownComments = ownFeedback
    .filter((row) => row.comments)
    .slice(-8)
    .reverse();
  return (
    <div className="content-stack advanced-analytics">
      {error && (
        <p role="alert" className="form-message">
          {error}
        </p>
      )}
      {position && (
        <Card className="analytics-panel">
          <CardContent className="panel-content">
            <div className="analytics-panel-heading">
              <div>
                <p className="eyebrow">POSITION INSIGHTS</p>
                <h2>Your position’s event performance</h2>
              </div>
              <span className="analytics-period">Current semester</span>
            </div>
            <div className="analytics-metrics">
              <Metric value={own.length} label="Events" primary />
              <Metric
                value={ownAverage.toFixed(1)}
                label="Avg. check-ins"
                note={`${chapterAverage.toFixed(1)} chapter average`}
              />
              <Metric
                value={average(ownFeedback.map((row) => row.rating))}
                label="Avg. rating"
                note={`${average(feedback.map((row) => row.rating))} chapter average`}
              />
              <Metric value={`${engagement}%`} label="Member engagement" />
              <Metric value={growth === null ? '—' : `${growth}%`} label="Monthly event growth" />
              <Metric
                value={
                  ownFeedback.length
                    ? `${Math.round((ownFeedback.filter((row) => row.would_attend_again).length / ownFeedback.length) * 100)}%`
                    : '—'
                }
                label="Would attend again"
              />
            </div>
            <div className="analytics-subsections">
              <section>
                <h3>Recent comments</h3>
                {ownComments.length ? (
                  ownComments.map((row, index) => (
                    <blockquote className="analytics-comment" key={index}>
                      {row.comments}
                    </blockquote>
                  ))
                ) : (
                  <p className="analytics-empty">No comments for this position yet.</p>
                )}
              </section>
              <section>
                <h3>Events</h3>
                {own.length ? (
                  own.map((event) => (
                    <div className="analytics-list-row" key={event.id}>
                      <span>{event.title}</span>
                      <small>
                        {eventAttendance(event)} check-ins ·{' '}
                        {average(
                          feedback
                            .filter((row) => row.event_id === event.id)
                            .map((row) => row.rating),
                        )}{' '}
                        rating
                      </small>
                    </div>
                  ))
                ) : (
                  <p className="analytics-empty">
                    No approved events for this position this semester.
                  </p>
                )}
              </section>
            </div>
          </CardContent>
        </Card>
      )}
      {leader && (
        <>
          <Card className="analytics-panel">
            <CardContent className="panel-content">
              <div className="analytics-panel-heading">
                <div>
                  <p className="eyebrow">CHAPTER OVERVIEW</p>
                  <h2>Chapter health</h2>
                </div>
                <span className="analytics-period">Current semester</span>
              </div>
              <div className="analytics-metrics analytics-metrics-four">
                <Metric value={users.length} label="Approved profiles" primary />
                <Metric value={events.length} label="Approved events" />
                <Metric value={attendance.length} label="Check-ins" />
                <Metric value={average(feedback.map((row) => row.rating))} label="Avg. rating" />
              </div>
              <h3 className="analytics-section-title">Category breakdown</h3>
              <div className="analytics-category-list">
                {categoryRows.map(([name, row]) => (
                  <div className="analytics-category-row" key={name}>
                    <div className="analytics-category-name">{name}</div>
                    <div className="analytics-category-bar">
                      <span
                        style={{
                          width: `${Math.max(3, (row.attendance / maxCategoryAttendance) * 100)}%`,
                        }}
                      />
                    </div>
                    <div className="analytics-category-number">
                      <strong>{row.attendance}</strong>
                      <small>check-ins</small>
                    </div>
                    <div className="analytics-category-number">
                      <strong>{row.events}</strong>
                      <small>events</small>
                    </div>
                    <div className="analytics-category-number">
                      <strong>{row.points}</strong>
                      <small>points</small>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
          <Card className="analytics-panel">
            <CardContent className="panel-content">
              <div className="analytics-panel-heading">
                <div>
                  <p className="eyebrow">MEMBER ACTIVITY</p>
                  <h2>Top performers</h2>
                </div>
              </div>
              <div className="analytics-performer-list">
                {topPerformers.map(([id, total], index) => (
                  <div className="analytics-performer" key={id}>
                    <span className="analytics-rank">{index + 1}</span>
                    <span className="analytics-performer-name">{names.get(id) || 'Member'}</span>
                    <strong>
                      {total} <small>points</small>
                    </strong>
                  </div>
                ))}
              </div>
              <div className="analytics-subsections analytics-group-sections">
                <section>
                  <h3>Pledge-class points</h3>
                  {group('pledge_class').map((row) => (
                    <div className="analytics-list-row" key={row.name}>
                      <span>{row.name}</span>
                      <strong>{row.total} points</strong>
                    </div>
                  ))}
                </section>
                <section>
                  <h3>House points</h3>
                  {group('house_membership').map((row) => (
                    <div className="analytics-list-row" key={row.name}>
                      <span>{row.name}</span>
                      <strong>{row.total} points</strong>
                    </div>
                  ))}
                </section>
              </div>
            </CardContent>
          </Card>
          <Card className="analytics-panel">
            <CardContent className="panel-content">
              <div className="analytics-panel-heading">
                <div>
                  <p className="eyebrow">EVENT ACTIVITY</p>
                  <h2>Recent events</h2>
                </div>
              </div>
              {events
                .slice()
                .sort((a, b) => b.start_time.localeCompare(a.start_time))
                .slice(0, 15)
                .map((event) => (
                  <div className="analytics-list-row" key={event.id}>
                    <span>{event.title}</span>
                    <small>
                      {new Date(event.start_time).toLocaleDateString()} · {eventAttendance(event)}{' '}
                      check-ins
                    </small>
                  </div>
                ))}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function Metric({
  value,
  label,
  note,
  primary = false,
}: {
  value: string | number;
  label: string;
  note?: string;
  primary?: boolean;
}) {
  return (
    <div className={`analytics-metric${primary ? ' analytics-metric-primary' : ''}`}>
      <strong>{value}</strong>
      <span>{label}</span>
      {note && <small>{note}</small>}
    </div>
  );
}
