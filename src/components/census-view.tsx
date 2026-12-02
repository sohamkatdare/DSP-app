'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { requireSupabase } from '@/lib/supabase';

type CensusMember = {
  gender?: string | null;
  race?: string | null;
  sexual_orientation?: string | null;
  pronouns?: string | null;
  majors?: string | null;
  living_type?: string | null;
  house_membership?: string | null;
  pledge_class?: string | null;
  expected_graduation?: string | null;
};
type Field = keyof CensusMember;
const colors = ['#6f2f91', '#4d7e86', '#a673c4', '#d98b69', '#c4a34b', '#ad7d9e', '#6685b1'];
const activeRoles = ['brother', 'officer', 'president'];

function distribution(members: CensusMember[], field: Field) {
  const counts = new Map<string, number>();
  for (const member of members) {
    const values =
      field === 'race' || field === 'majors'
        ? (member[field] || '').split(/[,;\n]/)
        : [member[field] || ''];
    for (const value of new Set(values.map((item) => item.trim()).filter(Boolean))) {
      counts.set(value, (counts.get(value) || 0) + 1);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]);
}

function diversityIndex(rows: [string, number][]) {
  const total = rows.reduce((sum, [, count]) => sum + count, 0);
  if (!total) return null;
  return (1 - rows.reduce((sum, [, count]) => sum + (count / total) ** 2, 0)) * 100;
}

function Breakdown({
  title,
  field,
  members,
}: {
  title: string;
  field: Field;
  members: CensusMember[];
}) {
  const labelId = useId();
  const rows = distribution(members, field);
  const total = rows.reduce((sum, [, count]) => sum + count, 0);
  let current = 0;
  const segments = rows.map(([, count], index) => {
    const start = current;
    current += (count / total) * 100;
    return `${colors[index % colors.length]} ${start}% ${current}%`;
  });
  return (
    <Card>
      <CardContent className="panel-content census-card">
        <h2 id={labelId}>{title}</h2>
        {total ? (
          <div className="census-chart">
            <div
              className="census-pie"
              role="img"
              aria-labelledby={labelId}
              style={{ background: `conic-gradient(${segments.join(', ')})` }}
            />
            <ul className="census-legend">
              {rows.map(([label, count], index) => (
                <li key={label}>
                  <span
                    className="insight-swatch"
                    style={{ backgroundColor: colors[index % colors.length] }}
                  />
                  <span>{label}</span>
                  <strong>{count}</strong>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="muted">No members have shared this information.</p>
        )}
        <p className="muted">
          {members.length - members.filter((member) => Boolean(member[field]?.trim())).length}{' '}
          members have not shared this field.
        </p>
      </CardContent>
    </Card>
  );
}

export function CensusView() {
  const [members, setMembers] = useState<CensusMember[]>([]);
  const [academic, setAcademic] = useState<CensusMember[]>([]);
  const [housing, setHousing] = useState<CensusMember[]>([]);
  const [activeCount, setActiveCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const db = requireSupabase();
      const countResult = await db
        .from('users')
        .select('user_id', { count: 'exact', head: true })
        .eq('approved', true)
        .in('role', activeRoles);
      if (countResult.error) throw countResult.error;
      setActiveCount(countResult.count || 0);
      const rows: CensusMember[] = [];
      for (let offset = 0; ; offset += 1000) {
        const result = await db
          .from('users')
          .select('gender,race,sexual_orientation,pronouns,pledge_class')
          .eq('approved', true)
          .eq('consent_demographics', true)
          .in('role', activeRoles)
          .range(offset, offset + 999);
        if (result.error) throw result.error;
        rows.push(...((result.data || []) as CensusMember[]));
        if ((result.data || []).length < 1000) break;
      }
      setMembers(rows);
      const academicRows: CensusMember[] = [];
      const housingRows: CensusMember[] = [];
      for (let offset = 0; ; offset += 1000) {
        const result = await db
          .from('users')
          .select('majors,expected_graduation')
          .eq('approved', true)
          .eq('consent_demographics', true)
          .eq('consent_academic', true)
          .in('role', activeRoles)
          .range(offset, offset + 999);
        if (result.error) throw result.error;
        academicRows.push(...((result.data || []) as CensusMember[]));
        if ((result.data || []).length < 1000) break;
      }
      for (let offset = 0; ; offset += 1000) {
        const result = await db
          .from('users')
          .select('living_type,house_membership')
          .eq('approved', true)
          .eq('consent_demographics', true)
          .eq('consent_housing', true)
          .in('role', activeRoles)
          .range(offset, offset + 999);
        if (result.error) throw result.error;
        housingRows.push(...((result.data || []) as CensusMember[]));
        if ((result.data || []).length < 1000) break;
      }
      setAcademic(academicRows);
      setHousing(housingRows);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load census data.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const dimensions = [
    [members, 'gender', 0.25],
    [members, 'race', 0.35],
    [members, 'sexual_orientation', 0.2],
    [academic, 'majors', 0.2],
  ] as const;
  const scores = dimensions.map(([rows, field, weight]) => ({
    score: diversityIndex(distribution(rows, field)),
    weight,
  }));
  const availableWeight = scores.reduce(
    (sum, item) => sum + (item.score === null ? 0 : item.weight),
    0,
  );
  const diversityScore = availableWeight
    ? Math.round(
        scores.reduce((sum, item) => sum + (item.score || 0) * item.weight, 0) / availableWeight,
      )
    : null;
  const graduationYears = distribution(academic, 'expected_graduation');
  const upcomingGraduates = graduationYears
    .filter(([year]) => {
      const number = Number.parseInt(year, 10);
      return number === new Date().getFullYear() || number === new Date().getFullYear() + 1;
    })
    .reduce((sum, [, count]) => sum + count, 0);
  return (
    <div className="content-stack">
      <Card>
        <CardContent className="panel-content census-summary">
          <div>
            <p className="eyebrow">CHAPTER CENSUS</p>
            <h2>{activeCount} active members</h2>
            <p className="muted">
              {members.length} members have chosen to share demographic data. Charts include only
              those members.
            </p>
          </div>
          {diversityScore !== null && (
            <div className="census-index">
              <strong>{diversityScore}</strong>
              <span>Diversity index / 100</span>
            </div>
          )}
          <Button variant="outline" onClick={() => void load()} disabled={loading}>
            Refresh
          </Button>
        </CardContent>
      </Card>
      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}
      {loading ? (
        <p className="muted">Loading census…</p>
      ) : (
        <>
          <div className="dashboard-grid">
            <Breakdown title="Gender" field="gender" members={members} />
            <Breakdown title="Race" field="race" members={members} />
            <Breakdown title="Sexual orientation" field="sexual_orientation" members={members} />
            <Breakdown title="Pronouns" field="pronouns" members={members} />
            <Breakdown title="Majors" field="majors" members={academic} />
            <Breakdown title="Living situation" field="living_type" members={housing} />
            <Breakdown title="House membership" field="house_membership" members={housing} />
            <Breakdown title="Pledge class" field="pledge_class" members={members} />
            <Breakdown title="Graduation year" field="expected_graduation" members={academic} />
          </div>
          <Card>
            <CardContent className="panel-content">
              <p className="eyebrow">KEY INSIGHTS</p>
              <h2>Chapter snapshot</h2>
              <p className="muted">
                The diversity index uses Simpson’s measure across the fields members chose to share.
                Higher values mean a more even distribution.
              </p>
              <ul className="census-insights">
                {distribution(members, 'gender')[0] && (
                  <li>Most reported gender: {distribution(members, 'gender')[0][0]}.</li>
                )}
                {distribution(members, 'race')[0] && (
                  <li>Most reported race or ethnicity: {distribution(members, 'race')[0][0]}.</li>
                )}
                {distribution(academic, 'majors')[0] && (
                  <li>Most reported major: {distribution(academic, 'majors')[0][0]}.</li>
                )}
                {upcomingGraduates > 0 && (
                  <li>{upcomingGraduates} members report graduating this year or next year.</li>
                )}
              </ul>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
