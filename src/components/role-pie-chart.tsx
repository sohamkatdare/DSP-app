'use client';

import { useId } from 'react';
import { titleCase } from '@/lib/types';

type MemberRole = { role: string | null };

const roleColors: Record<string, string> = {
  brother: '#6f2f91',
  pledge: '#dea93e',
  officer: '#9c63bf',
  president: '#432064',
  admin: '#b7779e',
  alumni: '#467b83',
  abroad: '#e58b6c',
};
const otherColors = ['#7791bf', '#86a66a', '#c788b8', '#a87957'];

function point(angle: number) {
  return { x: 120 + 100 * Math.cos(angle), y: 120 + 100 * Math.sin(angle) };
}

function slicePath(start: number, end: number) {
  const first = point(start);
  const last = point(end);
  const largeArc = end - start > Math.PI ? 1 : 0;
  return `M 120 120 L ${first.x} ${first.y} A 100 100 0 ${largeArc} 1 ${last.x} ${last.y} Z`;
}

export function RolePieChart({ members }: { members: MemberRole[] }) {
  const titleId = useId();
  const counts = members.reduce<Record<string, number>>((result, member) => {
    const role = member.role || 'other';
    result[role] = (result[role] || 0) + 1;
    return result;
  }, {});
  const roles = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const total = members.length;

  if (!total) {
    return <div className="empty-state">No member role data is available yet.</div>;
  }

  let angle = -Math.PI / 2;
  const slices = roles.map(([role, count], index) => {
    const start = angle;
    angle += (count / total) * Math.PI * 2;
    return {
      role,
      count,
      color: roleColors[role] || otherColors[index % otherColors.length],
      path: slicePath(start, angle),
      percent: Math.round((count / total) * 100),
    };
  });

  return (
    <figure className="role-pie-chart">
      <div className="role-pie-visual">
        <svg viewBox="0 0 240 240" role="img" aria-labelledby={titleId}>
          <title id={titleId}>Chapter members by role</title>
          {slices.length === 1 ? (
            <circle cx="120" cy="120" r="100" fill={slices[0].color} />
          ) : (
            slices.map((slice) => (
              <path
                key={slice.role}
                d={slice.path}
                fill={slice.color}
                stroke="#fff"
                strokeWidth="2"
              >
                <title>
                  {titleCase(slice.role)}: {slice.count} members, {slice.percent}%
                </title>
              </path>
            ))
          )}
        </svg>
        <figcaption>
          {total} member{total === 1 ? '' : 's'}
        </figcaption>
      </div>
      <ul className="role-pie-legend" aria-label="Role counts">
        {slices.map((slice) => (
          <li key={slice.role}>
            <span
              className="role-pie-swatch"
              style={{ backgroundColor: slice.color }}
              aria-hidden="true"
            />
            <span className="role-pie-label">{titleCase(slice.role)}</span>
            <span className="role-pie-percent">{slice.percent}%</span>
            <strong>{slice.count}</strong>
          </li>
        ))}
      </ul>
    </figure>
  );
}
