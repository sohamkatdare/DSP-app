'use client';

import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Save } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { requireSupabase } from '@/lib/supabase';

export type OrderedCategory = {
  id: string;
  name: string;
  display_name: string;
  threshold: number;
  sort_order: number;
  is_active: boolean;
};

export function OperationsCategories({
  categories,
  reload,
  onNotice,
}: {
  categories: OrderedCategory[];
  reload: () => Promise<void>;
  onNotice: (message: string) => void;
}) {
  const [order, setOrder] = useState(categories);
  const [saving, setSaving] = useState(false);
  useEffect(() => setOrder(categories), [categories]);
  const changed = order.some((category, index) => category.id !== categories[index]?.id);

  function move(index: number, direction: -1 | 1) {
    const next = index + direction;
    if (next < 0 || next >= order.length) return;
    setOrder((current) => {
      const reordered = [...current];
      [reordered[index], reordered[next]] = [reordered[next], reordered[index]];
      return reordered;
    });
  }

  async function save() {
    setSaving(true);
    try {
      const { data, error } = await requireSupabase().rpc('reorder_point_categories', {
        p_category_ids: order.map((category) => category.id),
      });
      if (error) throw error;
      if (data && typeof data === 'object' && 'success' in data && !data.success)
        throw new Error('The new order was not saved.');
      await reload();
      onNotice('Point category order saved.');
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not save category order.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardContent className="panel-content">
        <p className="eyebrow">VP OPERATIONS</p>
        <h2>Point category order</h2>
        <p className="muted">
          Move categories into the order members should see, then save. This uses your chapter’s
          existing category settings.
        </p>
        <ol className="operations-category-list">
          {order.map((category, index) => (
            <li key={category.id}>
              <span className="operations-category-number">{index + 1}</span>
              <div>
                <strong>{category.display_name}</strong>
                <small>{category.threshold} expected points</small>
              </div>
              <div className="operations-category-actions">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`Move ${category.display_name} up`}
                  disabled={saving || index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp size={16} />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`Move ${category.display_name} down`}
                  disabled={saving || index === order.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown size={16} />
                </Button>
              </div>
            </li>
          ))}
        </ol>
        {!order.length && <p className="muted">No active point categories are configured.</p>}
        <Button onClick={() => void save()} disabled={saving || !changed} className="mt-5">
          <Save size={16} />
          {saving ? 'Saving…' : 'Save order'}
        </Button>
      </CardContent>
    </Card>
  );
}
