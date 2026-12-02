'use client';

import { useEffect, useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { requireSupabase } from '@/lib/supabase';

type Member = {
  role: string | null;
  approved: boolean | null;
  pledge_class: string | null;
  majors: string | null;
  minors: string | null;
  house_membership: string | null;
  consent_analytics: boolean | null;
  consent_academic: boolean | null;
  consent_housing: boolean | null;
};

type Insights = {
  activeMembers: number;
  pledgeClasses: [string, number][];
  majors: [string, number][];
  minors: [string, number][];
  housing: [string, number][];
  completedEvents: number;
  attendanceRecords: number;
};

const activeRoles = new Set(['brother', 'officer', 'president', 'pledge']);
const pieColors = ['#713593', '#4d7e86', '#a673c4', '#d98b69', '#c4a34b', '#ad7d9e', '#6685b1'];
const collapsedCategoryCount = 4;

function piePoint(angle: number) {
  return { x: 100 + 88 * Math.cos(angle), y: 100 + 88 * Math.sin(angle) };
}

function piePath(start: number, end: number) {
  const first = piePoint(start);
  const last = piePoint(end);
  return `M 100 100 L ${first.x} ${first.y} A 88 88 0 ${end - start > Math.PI ? 1 : 0} 1 ${last.x} ${last.y} Z`;
}

function countValues(
  members: Member[],
  field: 'pledge_class' | 'majors' | 'minors' | 'house_membership',
) {
  const counts = new Map<string, number>();
  for (const member of members) {
    const value = member[field];
    if (!value) continue;
    const choices =
      field === 'majors' || field === 'minors'
        ? value.split(/;|,|\n/).map((item) => item.trim())
        : [value.trim()];
    for (const choice of new Set(choices.filter(Boolean))) {
      counts.set(choice, (counts.get(choice) || 0) + 1);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function Distribution({
  title,
  description,
  rows,
  empty,
}: {
  title: string;
  description: string;
  rows: [string, number][];
  empty: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const chartId = useId();
  const total = rows.reduce((sum, [, count]) => sum + count, 0);
  const remaining = rows.slice(collapsedCategoryCount).reduce((sum, [, count]) => sum + count, 0);
  const visibleRows =
    expanded || rows.length <= collapsedCategoryCount
      ? rows
      : [...rows.slice(0, collapsedCategoryCount), ['Other', remaining] as [string, number]];
  let angle = -Math.PI / 2;
  const slices = visibleRows.map(([label, count], index) => {
    const start = angle;
    angle += (count / total) * Math.PI * 2;
    return {
      label,
      count,
      color: pieColors[index % pieColors.length],
      path: piePath(start, angle),
    };
  });
  return (
    <Card>
      <CardContent className="panel-content insight-panel">
        <div className="insight-panel-header">
          <h3>{title}</h3>
          {rows.length > collapsedCategoryCount && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="insight-toggle"
              aria-expanded={expanded}
              aria-controls={listId}
              onClick={() => setExpanded((current) => !current)}
            >
              {expanded ? 'Show less' : `Show all ${rows.length}`}
              <ChevronDown
                className={expanded ? 'insight-chevron expanded' : 'insight-chevron'}
                size={16}
              />
            </Button>
          )}
        </div>
        <p className="muted">{description}</p>
        {rows.length ? (
          <div className="insight-chart" id={listId}>
            <svg viewBox="0 0 200 200" role="img" aria-labelledby={chartId}>
              <title id={chartId}>{title} distribution</title>
              {slices.length === 1 ? (
                <circle cx="100" cy="100" r="88" fill={slices[0].color} />
              ) : (
                slices.map((slice, index) => (
                  <path
                    key={index}
                    d={slice.path}
                    fill={slice.color}
                    stroke="white"
                    strokeWidth="2"
                  >
                    <title>
                      {slice.label}: {slice.count} ({Math.round((slice.count / total) * 100)}%)
                    </title>
                  </path>
                ))
              )}
            </svg>
            <ol className="insight-list">
              {slices.map((slice, index) => (
                <li key={index}>
                  <span
                    className="insight-swatch"
                    style={{ backgroundColor: slice.color }}
                    aria-hidden="true"
                  />
                  <span className="insight-label">{slice.label}</span>
                  <span className="insight-percent">
                    {Math.round((slice.count / total) * 100)}%
                  </span>
                  <strong>{slice.count}</strong>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <p className="muted insight-empty">{empty}</p>
        )}
      </CardContent>
    </Card>
  );
}

export function MemberAnalytics() {
  const [insights, setInsights] = useState<Insights | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const db = requireSupabase();
        const members: Member[] = [];
        for (let offset = 0; ; offset += 1000) {
          const result = await db
            .from('users')
            .select(
              'role,approved,pledge_class,majors,minors,house_membership,consent_analytics,consent_academic,consent_housing',
            )
            .range(offset, offset + 999);
          if (result.error) throw result.error;
          members.push(...((result.data || []) as Member[]));
          if ((result.data || []).length < 1000) break;
        }

        const now = new Date().toISOString();
        const eventIds: string[] = [];
        for (let offset = 0; ; offset += 1000) {
          const events = await db
            .from('events')
            .select('id')
            .eq('status', 'approved')
            .eq('is_non_event', false)
            .lte('end_time', now)
            .range(offset, offset + 999);
          if (events.error) throw events.error;
          eventIds.push(...(events.data || []).map((event) => event.id));
          if ((events.data || []).length < 1000) break;
        }
        let attendanceRecords = 0;
        for (let start = 0; start < eventIds.length; start += 200) {
          const batch = await db
            .from('event_attendance')
            .select('event_id', { count: 'exact', head: true })
            .in('event_id', eventIds.slice(start, start + 200))
            .not('attended_at', 'is', null);
          if (batch.error) throw batch.error;
          attendanceRecords += batch.count || 0;
        }

        const current = members.filter(
          (member) => member.approved && activeRoles.has(member.role || ''),
        );
        const consenting = current.filter((member) => member.consent_analytics);
        const academic = consenting.filter((member) => member.consent_academic);
        const housing = consenting.filter((member) => member.consent_housing);
        if (active)
          setInsights({
            activeMembers: current.length,
            pledgeClasses: countValues(consenting, 'pledge_class'),
            majors: countValues(academic, 'majors'),
            minors: countValues(academic, 'minors'),
            housing: countValues(housing, 'house_membership'),
            completedEvents: eventIds.length,
            attendanceRecords,
          });
      } catch (cause) {
        if (active)
          setError(cause instanceof Error ? cause.message : 'Could not load member insights.');
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="member-insights" aria-label="Membership insights">
      <div className="member-insights-heading">
        <p className="eyebrow">CHAPTER INSIGHTS</p>
        <h2>Membership &amp; participation</h2>
        <p className="muted">Active member trends and completed event activity.</p>
      </div>
      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}
      {!insights && !error && <p className="muted">Loading membership insights…</p>}
      {insights && (
        <>
          <div className="insight-summary">
            <Card>
              <CardContent className="panel-content">
                <span>Active members</span>
                <strong>{insights.activeMembers}</strong>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="panel-content">
                <span>Completed events</span>
                <strong>{insights.completedEvents}</strong>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="panel-content">
                <span>Recorded check-ins</span>
                <strong>{insights.attendanceRecords}</strong>
              </CardContent>
            </Card>
          </div>
          <div className="insight-grid">
            <Distribution
              title="Pledge classes"
              description="Members who opted into analytics"
              rows={insights.pledgeClasses}
              empty="No pledge class data shared yet."
            />
            <Distribution
              title="Majors"
              description="Members who shared academic data"
              rows={insights.majors}
              empty="No major data shared yet."
            />
            <Distribution
              title="Minors"
              description="Members who shared academic data"
              rows={insights.minors}
              empty="No minor data shared yet."
            />
            <Distribution
              title="House membership"
              description="Members who shared housing data"
              rows={insights.housing}
              empty="No housing data shared yet."
            />
          </div>
        </>
      )}
    </section>
  );
}
