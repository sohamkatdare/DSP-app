'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { requireSupabase } from '@/lib/supabase';
import type { AccountDashboard } from '@/lib/types';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

type Feedback = { event_id: string; rating: number; comments: string | null };
export function MemberEventHistory({
  events,
  userId,
  onNotice,
}: {
  events: AccountDashboard['events'];
  userId: string;
  onNotice: (message: string) => void;
}) {
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [history, setHistory] = useState(events || []);
  const [selected, setSelected] = useState<{ id: string; title: string } | null>(null);
  const [rating, setRating] = useState(5);
  const [again, setAgain] = useState(true);
  const [organized, setOrganized] = useState(true);
  const [comments, setComments] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    async function load() {
      const db = requireSupabase();
      const [sent, attendance] = await Promise.all([
        db.from('event_feedback').select('event_id,rating,comments').eq('user_id', userId),
        db.from('event_attendance').select('event_id').eq('user_id', userId),
      ]);
      if (!active) return;
      if (!sent.error) setFeedback(sent.data || []);
      const ids = [...new Set((attendance.data || []).map((row) => row.event_id))];
      if (ids.length) {
        const result = await db
          .from('events')
          .select('id,title,start_time,point_value,point_type')
          .in('id', ids);
        if (active && !result.error)
          setHistory(
            (result.data || [])
              .map((row) => ({
                id: row.id,
                title: row.title,
                date: row.start_time,
                point_value: row.point_value,
                point_type: row.point_type,
              }))
              .sort((a, b) => b.date.localeCompare(a.date)),
          );
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [userId]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    try {
      const { error } = await requireSupabase().from('event_feedback').insert({
        user_id: userId,
        event_id: selected.id,
        rating,
        comments: comments.trim(),
        would_attend_again: again,
        well_organized: organized,
      });
      if (error) throw error;
      setFeedback((current) => [...current, { event_id: selected.id, rating, comments }]);
      setSelected(null);
      setComments('');
      onNotice('Feedback submitted. Thank you.');
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not send feedback.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Card>
        <CardContent className="panel-content">
          <h2>Your events</h2>
          <p className="muted">Events you attended, including previous semesters.</p>
          <div className="appeal-list">
            {history.length ? (
              history.map((event) => {
                const sent = feedback.some((item) => item.event_id === event.id);
                return (
                  <div key={event.id} className="appeal-row">
                    <div>
                      <strong>{event.title}</strong>
                      <p>
                        {new Date(event.date).toLocaleDateString()} · {event.point_value || 0}{' '}
                        points
                      </p>
                    </div>
                    {sent ? (
                      <span>Feedback sent</span>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => setSelected(event)}>
                        Leave feedback
                      </Button>
                    )}
                  </div>
                );
              })
            ) : (
              <p className="muted">No attended events yet.</p>
            )}
          </div>
        </CardContent>
      </Card>
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open && !busy) setSelected(null);
        }}
      >
        <DialogContent>
          {selected && (
            <>
              <DialogTitle>Event feedback</DialogTitle>
              <DialogDescription>{selected.title}</DialogDescription>
              <form className="stack-form" onSubmit={submit}>
                <label>
                  Rating
                  <select
                    value={rating}
                    onChange={(event) => setRating(Number(event.target.value))}
                  >
                    {[1, 2, 3, 4, 5].map((value) => (
                      <option key={value} value={value}>
                        {value} star{value === 1 ? '' : 's'}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Would you attend again?
                  <select
                    value={String(again)}
                    onChange={(event) => setAgain(event.target.value === 'true')}
                  >
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </select>
                </label>
                <label>
                  Was the event well organized?
                  <select
                    value={String(organized)}
                    onChange={(event) => setOrganized(event.target.value === 'true')}
                  >
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </select>
                </label>
                <label>
                  Comments
                  <textarea
                    value={comments}
                    onChange={(event) => setComments(event.target.value)}
                  />
                </label>
                <Button disabled={busy}>{busy ? 'Submitting…' : 'Submit feedback'}</Button>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
