'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, ExternalLink, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { requireSupabase } from '@/lib/supabase';
import { titleCase } from '@/lib/types';
import {
  normalizeTestBankSubmissions,
  testBankColumns,
  testBankDate,
  type TestBankSubmission as Submission,
} from '@/lib/test-bank';
type Filter = 'pending' | 'approved' | 'rejected' | 'all';
const filters: Filter[] = ['pending', 'approved', 'rejected', 'all'];

export function TestBankReview({ onNotice }: { onNotice: (message: string) => void }) {
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<Filter>('pending');
  const [selected, setSelected] = useState<Submission | null>(null);
  const [decision, setDecision] = useState<'approved' | 'rejected' | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const db = requireSupabase();
      const { data, error: listError } = await db
        .from('test_bank')
        .select(testBankColumns)
        .order('uploaded_at', { ascending: false })
        .limit(500);
      if (listError) throw listError;
      const rows = normalizeTestBankSubmissions(data);
      const ids = [...new Set(rows.map((row) => row.submitted_by).filter(Boolean))];
      const people = ids.length
        ? await db.from('users').select('user_id,first_name,last_name').in('user_id', ids)
        : { data: [], error: null };
      setNames(
        Object.fromEntries(
          (people.error ? [] : people.data || []).map((person) => [
            person.user_id,
            `${person.first_name || ''} ${person.last_name || ''}`.trim() || 'Member',
          ]),
        ),
      );
      setSubmissions(rows);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load test bank submissions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(
    () => ({
      pending: submissions.filter((row) => row.status === 'pending').length,
      approved: submissions.filter((row) => row.status === 'approved').length,
      rejected: submissions.filter((row) => row.status === 'rejected').length,
      all: submissions.length,
    }),
    [submissions],
  );
  const visible =
    filter === 'all' ? submissions : submissions.filter((row) => row.status === filter);

  async function openDocument(item: Submission) {
    if (!item.stored_file_name) {
      onNotice('This submission has no stored document.');
      return;
    }
    const tab = window.open('about:blank', '_blank');
    setOpening(true);
    try {
      const { data, error: linkError } = await requireSupabase()
        .storage.from('test-bank')
        .createSignedUrl(item.stored_file_name, 15 * 60);
      if (linkError) throw linkError;
      if (!data?.signedUrl) throw new Error('Could not create a document link.');
      if (tab) tab.location.href = data.signedUrl;
      else window.location.href = data.signedUrl;
    } catch (cause) {
      tab?.close();
      onNotice(cause instanceof Error ? cause.message : 'Could not open the document.');
    } finally {
      setOpening(false);
    }
  }

  async function review(item: Submission, status: 'approved' | 'rejected') {
    setProcessing(true);
    try {
      const { error: reviewError } = await requireSupabase().rpc('process_test_bank_submission', {
        p_submission_id: item.id,
        p_new_status: status,
      });
      if (reviewError) throw reviewError;
      setSelected(null);
      setDecision(null);
      await load();
      onNotice(
        status === 'approved'
          ? 'Submission approved and a scholarship point awarded.'
          : 'Submission rejected.',
      );
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not review the submission.');
    } finally {
      setProcessing(false);
    }
  }

  return (
    <Card>
      <CardContent className="panel-content">
        <div className="test-bank-heading test-bank-toolbar">
          <Button variant="outline" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={16} /> Refresh
          </Button>
        </div>
        <div className="member-tabs" role="group" aria-label="Filter test bank submissions">
          {filters.map((option) => (
            <button
              key={option}
              type="button"
              className={filter === option ? 'active' : ''}
              aria-pressed={filter === option}
              onClick={() => setFilter(option)}
            >
              {titleCase(option)} <span>{counts[option]}</span>
            </button>
          ))}
        </div>
        {error && (
          <p className="form-message" role="alert">
            {error}
          </p>
        )}
        {loading ? (
          <p className="muted">Loading submissions…</p>
        ) : visible.length ? (
          <div className="test-bank-list">
            {visible.map((item) => (
              <button
                key={item.id}
                type="button"
                className="test-bank-row"
                onClick={() => setSelected(item)}
              >
                <BookOpen size={20} aria-hidden="true" />
                <span className="test-bank-row-details">
                  <strong>
                    {item.class_code} · {titleCase(item.file_type)}
                  </strong>
                  <small>
                    {item.original_file_name || 'Document'} · {names[item.submitted_by] || 'Member'}{' '}
                    · {testBankDate(item.uploaded_at)}
                  </small>
                </span>
                <Badge>{titleCase(item.status)}</Badge>
              </button>
            ))}
          </div>
        ) : (
          <p className="muted test-bank-empty">
            {submissions.length ? `No ${filter} submissions.` : 'No test bank submissions yet.'}
          </p>
        )}
        <Dialog
          open={Boolean(selected)}
          onOpenChange={(open) => {
            if (!open && !processing) {
              setSelected(null);
              setDecision(null);
            }
          }}
        >
          <DialogContent>
            <DialogTitle>
              {selected?.class_code} · {titleCase(selected?.file_type || '')}
            </DialogTitle>
            <DialogDescription>
              Submitted by {selected ? names[selected.submitted_by] || 'Member' : ''} on{' '}
              {selected ? testBankDate(selected.uploaded_at) : ''}.
            </DialogDescription>
            {selected && (
              <div className="test-bank-detail">
                <p>
                  <strong>File</strong>
                  <br />
                  {selected.original_file_name || 'Document'}
                </p>
                <p>
                  <strong>Status</strong>
                  <br />
                  {titleCase(selected.status)}
                </p>
                <div className="form-actions">
                  <Button
                    variant="outline"
                    disabled={opening || !selected.stored_file_name}
                    onClick={() => void openDocument(selected)}
                  >
                    <ExternalLink size={16} /> {opening ? 'Opening…' : 'Open document'}
                  </Button>
                  {selected.status === 'pending' && !decision && (
                    <>
                      <Button
                        variant="outline"
                        disabled={processing}
                        onClick={() => setDecision('rejected')}
                      >
                        Reject
                      </Button>
                      <Button disabled={processing} onClick={() => setDecision('approved')}>
                        Approve and award point
                      </Button>
                    </>
                  )}
                </div>
                {decision && (
                  <div className="test-bank-confirm">
                    <p>
                      {decision === 'approved'
                        ? 'Approve this submission and award the member one scholarship point?'
                        : 'Reject this submission? The member will not receive a point.'}
                    </p>
                    <div className="form-actions">
                      <Button
                        variant="outline"
                        disabled={processing}
                        onClick={() => setDecision(null)}
                      >
                        Back
                      </Button>
                      <Button disabled={processing} onClick={() => void review(selected, decision)}>
                        {processing
                          ? 'Processing…'
                          : `Confirm ${decision === 'approved' ? 'approval' : 'rejection'}`}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
