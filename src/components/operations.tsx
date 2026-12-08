'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Save } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { requireSupabase } from '@/lib/supabase';
import { Input } from '@/components/ui/input';

export type OrderedCategory = {
  id: string;
  name: string;
  display_name: string;
  threshold: number;
  sort_order: number;
  is_active: boolean;
  color?: string;
  icon?: string;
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
  const [editing, setEditing] = useState<string | null>(null);
  const [value, setValue] = useState('');
  const [categoryForm, setCategoryForm] = useState({
    name: '',
    display_name: '',
    threshold: '0',
    color: '#713593',
    icon: '⭐',
  });
  const [categoryBusy, setCategoryBusy] = useState(false);
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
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
  async function saveThreshold(category: OrderedCategory) {
    const threshold = Number(value);
    if (!Number.isFinite(threshold) || threshold < 0) {
      onNotice('Enter a valid, non-negative point target.');
      return;
    }
    setSaving(true);
    try {
      const { error } = await requireSupabase().rpc('dsp_save_point_category', {
        p_id: category.id,
        p_name: category.name,
        p_display_name: category.display_name,
        p_threshold: threshold,
        p_color: category.color || '#713593',
        p_icon: category.icon || '⭐',
      });
      if (error) throw error;
      await reload();
      setEditing(null);
      onNotice('Point target updated.');
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not update the point target.');
    } finally {
      setSaving(false);
    }
  }
  async function saveCategory(event: FormEvent) {
    event.preventDefault();
    const threshold = Number(categoryForm.threshold);
    if (!categoryForm.display_name.trim() || !Number.isFinite(threshold) || threshold < 0) {
      onNotice('Enter a category name and a non-negative point target.');
      return;
    }
    setCategoryBusy(true);
    try {
      const result = await requireSupabase().rpc('dsp_save_point_category', {
        p_id: editingCategory,
        p_name: categoryForm.name.trim().toLowerCase().replace(/\s+/g, '_'),
        p_display_name: categoryForm.display_name.trim(),
        p_threshold: threshold,
        p_color: categoryForm.color,
        p_icon: categoryForm.icon,
      });
      if (result.error) throw result.error;
      setCategoryForm({ name: '', display_name: '', threshold: '0', color: '#713593', icon: '⭐' });
      setEditingCategory(null);
      await reload();
      onNotice('Point category saved.');
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not save category.');
    } finally {
      setCategoryBusy(false);
    }
  }
  async function deleteCategory(category: OrderedCategory) {
    if (!window.confirm(`Delete ${category.display_name}? This may affect point tracking.`)) return;
    setCategoryBusy(true);
    try {
      const { error } = await requireSupabase().rpc('dsp_remove_point_category', {
        p_id: category.id,
      });
      if (error) throw error;
      await reload();
      onNotice('Category deleted.');
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not delete category.');
    } finally {
      setCategoryBusy(false);
    }
  }

  return (
    <div className="content-stack">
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
                <div className="operations-category-info">
                  <strong>{category.display_name}</strong>
                  {editing === category.id ? (
                    <span className="operations-target-editor">
                      <Input
                        aria-label={`${category.display_name} point target`}
                        type="number"
                        min="0"
                        step="0.5"
                        value={value}
                        onChange={(event) => setValue(event.target.value)}
                        className="w-24"
                      />
                      <Button
                        size="sm"
                        disabled={saving}
                        onClick={() => void saveThreshold(category)}
                      >
                        Save
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setEditing(null)}>
                        Cancel
                      </Button>
                    </span>
                  ) : (
                    <small>{category.threshold} expected points</small>
                  )}
                </div>
                <div className="operations-category-actions">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditingCategory(category.id);
                      setCategoryForm({
                        name: category.name,
                        display_name: category.display_name,
                        threshold: String(category.threshold),
                        color: category.color || '#713593',
                        icon: category.icon || '⭐',
                      });
                    }}
                  >
                    Edit category
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={categoryBusy}
                    onClick={() => void deleteCategory(category)}
                  >
                    Delete
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditing(category.id);
                      setValue(String(category.threshold));
                    }}
                  >
                    Edit target
                  </Button>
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
      <Card>
        <CardContent className="panel-content">
          <h2>{editingCategory ? 'Edit category' : 'Add category'}</h2>
          <form className="stack-form operations-category-form mt-4" onSubmit={saveCategory}>
            <label>
              Category key
              <Input
                required
                disabled={Boolean(editingCategory)}
                value={categoryForm.name}
                onChange={(event) =>
                  setCategoryForm((old) => ({ ...old, name: event.target.value }))
                }
              />
            </label>
            <label>
              Display name
              <Input
                required
                value={categoryForm.display_name}
                onChange={(event) =>
                  setCategoryForm((old) => ({ ...old, display_name: event.target.value }))
                }
              />
            </label>
            <label>
              Point target
              <Input
                required
                type="number"
                min="0"
                step="0.5"
                value={categoryForm.threshold}
                onChange={(event) =>
                  setCategoryForm((old) => ({ ...old, threshold: event.target.value }))
                }
              />
            </label>
            <label>
              Icon
              <Input
                value={categoryForm.icon}
                onChange={(event) =>
                  setCategoryForm((old) => ({ ...old, icon: event.target.value }))
                }
              />
            </label>
            <label>
              Color
              <Input
                type="color"
                value={categoryForm.color}
                onChange={(event) =>
                  setCategoryForm((old) => ({ ...old, color: event.target.value }))
                }
              />
            </label>
            <div className="form-actions">
              <Button disabled={categoryBusy}>Save category</Button>
              {editingCategory && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditingCategory(null);
                    setCategoryForm({
                      name: '',
                      display_name: '',
                      threshold: '0',
                      color: '#713593',
                      icon: '⭐',
                    });
                  }}
                >
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
