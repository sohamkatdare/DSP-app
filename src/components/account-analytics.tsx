'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { requireSupabase } from '@/lib/supabase';
import type { AccountDashboard, PointsDashboard, Profile } from '@/lib/types';

type Category = { name: string; display_name: string; threshold: number };
type Stats = {
  activeBrothers: number;
  activeClassmates: number | null;
  completedEvents: number;
  attendedEvents: number;
};
const brotherRoles = ['brother', 'officer', 'president'];
const activeRoles = [...brotherRoles, 'pledge'];

export function AccountAnalytics({
  profile,
  account,
  points,
  categories,
}: {
  profile: Profile | null;
  account: AccountDashboard;
  points: PointsDashboard;
  categories: Category[];
}) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile?.user_id) return;
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const db = requireSupabase();
        const semester = await db.rpc('get_current_semester_start');
        if (semester.error) throw semester.error;
        const start = String(semester.data);
        if (Number.isNaN(Date.parse(start)))
          throw new Error('The current semester start is unavailable.');
        const now = new Date().toISOString();
        const completedQuery = db
          .from('events')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'approved')
          .eq('is_non_event', false)
          .gte('start_time', start)
          .lte('end_time', now);
        const [brothers, classmates, completed] = await Promise.all([
          db
            .from('users')
            .select('user_id', { count: 'exact', head: true })
            .eq('approved', true)
            .in('role', brotherRoles),
          profile?.pledge_class
            ? db
                .from('users')
                .select('user_id', { count: 'exact', head: true })
                .eq('approved', true)
                .eq('pledge_class', profile.pledge_class)
                .in('role', activeRoles)
            : Promise.resolve({ count: null, error: null }),
          profile?.role === 'pledge'
            ? completedQuery.eq('available_to_pledges', true)
            : completedQuery,
        ]);
        if (brothers.error) throw brothers.error;
        if (classmates.error) throw classmates.error;
        if (completed.error) throw completed.error;
        const attendedIds = new Set<string>();
        for (let offset = 0; ; offset += 1000) {
          const batch = await db
            .from('event_attendance')
            .select('event_id')
            .eq('user_id', profile!.user_id)
            .not('attended_at', 'is', null)
            .range(offset, offset + 999);
          if (batch.error) throw batch.error;
          const rows = batch.data || [];
          rows.forEach((row) => attendedIds.add(row.event_id));
          if (rows.length < 1000) break;
        }
        let attendedEvents = 0;
        const ids = [...attendedIds];
        for (let offset = 0; offset < ids.length; offset += 200) {
          const matchedQuery = db
            .from('events')
            .select('id', { count: 'exact', head: true })
            .in('id', ids.slice(offset, offset + 200))
            .eq('status', 'approved')
            .eq('is_non_event', false)
            .gte('start_time', start)
            .lte('end_time', now);
          const matched = await (profile?.role === 'pledge'
            ? matchedQuery.eq('available_to_pledges', true)
            : matchedQuery);
          if (matched.error) throw matched.error;
          attendedEvents += matched.count || 0;
        }
        if (active)
          setStats({
            activeBrothers: brothers.count || 0,
            activeClassmates: classmates.count,
            completedEvents: completed.count || 0,
            attendedEvents,
          });
      } catch (cause) {
        if (active)
          setError(cause instanceof Error ? cause.message : 'Could not load account analytics.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [profile?.user_id, profile?.pledge_class, profile?.role, account]);

  const attendanceRate = stats?.completedEvents
    ? Math.round((stats.attendedEvents / stats.completedEvents) * 100)
    : 0;
  const categoryPoints = points.user_points?.category_points || {};
  const achievementNames: Record<string, string> = {
    streak_starter: 'Streak Starter',
    iron_brother: 'Iron Brother',
    unstoppable: 'Unstoppable',
    legend_streak: 'Legend Streak',
    first_timer: 'First Timer',
    ten_strong: 'Ten Strong',
    silver_brother: 'Silver Brother',
    gold_brother: 'Gold Brother',
    diamond_brother: 'Diamond Brother',
  };
  return (
    <Card>
      <CardContent className="panel-content">
        <p className="eyebrow">ACCOUNT ANALYTICS</p>
        <h2>Analytics</h2>
        <p className="muted">Open a section to see the details.</p>
        {loading && <p className="muted">Loading analytics…</p>}
        {error && (
          <p className="form-message" role="alert">
            {error}
          </p>
        )}
        {!loading && !error && stats && (
          <div className="analytics-accordion">
            <details>
              <summary>
                Chapter standing{' '}
                <span className="analytics-summary-count">
                  {stats.activeBrothers} active brothers
                </span>
              </summary>
              <div className="analytics-detail">
                <div>
                  <span>Active brothers</span>
                  <strong>{stats.activeBrothers}</strong>
                </div>
                {profile?.pledge_class && (
                  <div>
                    <span>Active members in {profile.pledge_class}</span>
                    <strong>{stats.activeClassmates ?? '—'}</strong>
                  </div>
                )}
                {brotherRoles.includes(profile?.role || '') && points.user_points?.rank != null && (
                  <div>
                    <span>Your chapter rank</span>
                    <strong>#{points.user_points.rank}</strong>
                  </div>
                )}
              </div>
            </details>
            <details>
              <summary>
                Attendance <span className="analytics-summary-count">{attendanceRate}%</span>
              </summary>
              <div className="analytics-detail">
                <div>
                  <span>Completed events attended</span>
                  <strong>
                    {stats.attendedEvents} / {stats.completedEvents}
                  </strong>
                </div>
                <div>
                  <span>Attendance rate</span>
                  <strong>{attendanceRate}%</strong>
                </div>
              </div>
            </details>
            <details>
              <summary>Point categories</summary>
              <div className="analytics-detail">
                {categories.map((category) => (
                  <div key={category.name}>
                    <span>{category.display_name}</span>
                    <strong>{Number(categoryPoints[category.name] || 0)} pts</strong>
                  </div>
                ))}
              </div>
            </details>
          </div>
        )}
        <div className="analytics-accordion mt-4">
          <details>
            <summary>Streaks and rankings</summary>
            <div className="analytics-detail">
              <div>
                <span>Current streak</span>
                <strong>{account.analytics?.currentStreak ?? 0}</strong>
              </div>
              <div>
                <span>Longest streak</span>
                <strong>{account.analytics?.longestStreak ?? 0}</strong>
              </div>
              <div>
                <span>Pledge-class rank</span>
                <strong>
                  {account.analytics?.rankInPledgeClass
                    ? `${account.analytics.rankInPledgeClass} / ${account.analytics.totalInPledgeClass || '—'}`
                    : '—'}
                </strong>
              </div>
              <div>
                <span>This semester</span>
                <strong>{account.analytics?.eventsThisSemester ?? 0} events</strong>
              </div>
            </div>
          </details>
          <details>
            <summary>Achievements ({account.analytics?.achievements?.length || 0})</summary>
            <div className="analytics-detail">
              {account.analytics?.achievements?.length ? (
                account.analytics.achievements.map((key) => (
                  <div key={key}>
                    <span>{achievementNames[key] || key.replaceAll('_', ' ')}</span>
                    <strong>Unlocked</strong>
                  </div>
                ))
              ) : (
                <p className="muted">Attend events to unlock achievements.</p>
              )}
            </div>
          </details>
          <details>
            <summary>Monthly progress</summary>
            <div className="analytics-detail">
              {account.analytics?.monthlyProgress?.length ? (
                account.analytics.monthlyProgress.map((item, index) => (
                  <div key={index}>
                    <span>{item.month}</span>
                    <strong>{item.points ?? item.events ?? 0}</strong>
                  </div>
                ))
              ) : (
                <p className="muted">No monthly progress yet.</p>
              )}
            </div>
          </details>
        </div>
      </CardContent>
    </Card>
  );
}
