import type { PointsDashboard } from '@/lib/types';

type Category = { name: string; display_name: string; threshold: number };

export function PointTracker({
  categories,
  points,
}: {
  categories: Category[];
  points: PointsDashboard;
}) {
  const earned = Number(points.user_points?.total_points || 0);
  const expected = categories.reduce(
    (sum, category) => sum + Math.max(0, Number(category.threshold) || 0),
    0,
  );
  const percent = expected > 0 ? Math.min(100, Math.max(0, (earned / expected) * 100)) : 0;
  const breakdown = points.user_points?.category_points || {};

  return (
    <div className="point-tracker">
      <div className="point-tracker-total">
        <strong>{earned.toLocaleString()} points</strong>
        <span>
          {expected > 0 ? `${expected.toLocaleString()} points expected` : 'No target set'}
        </span>
      </div>
      <div
        className="progress-track point-tracker-bar"
        role="progressbar"
        aria-label="Cumulative points toward expected total"
        aria-valuemin={0}
        aria-valuemax={expected || 1}
        aria-valuenow={Math.min(earned, expected || 1)}
      >
        <span style={{ width: `${percent}%` }} />
      </div>
      <p className="muted">
        {expected > 0
          ? `${Math.round(percent)}% of the cumulative point target`
          : 'Your chapter has not set point targets yet.'}
      </p>
      <div className="point-breakdown" aria-label="Points by category">
        {categories.map((category) => (
          <div key={category.name}>
            <span>{category.display_name}</span>
            <strong>{Number(breakdown[category.name] || 0)} pts</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
