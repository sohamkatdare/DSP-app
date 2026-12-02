'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { requireSupabase } from '@/lib/supabase';
import { BID_NIGHT_ROOM_CODE } from '@/lib/bid-night';
import { formatDate, titleCase } from '@/lib/types';

type Session = {
  id: string;
  title: string;
  semester: 'Fall' | 'Spring' | 'Summer';
  year: number;
  status: 'setup' | 'voting' | 'callbacks' | 'completed';
  active_candidate_id: string | null;
  created_at: string;
};
type Candidate = {
  id: string;
  name: string;
  round: number;
  status: 'pending' | 'bid' | 'callback' | 'rejected';
  callback_order: number | null;
  voted_at: string | null;
  yes_votes: number | null;
  no_votes: number | null;
  yes_percentage: number | null;
};
type VoteResult = { yes_count: number; no_count: number; total_count: number; yes_pct: number };

export function BidNightAdmin({
  userId,
  onNotice,
}: {
  userId: string;
  onNotice: (message: string) => void;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [completed, setCompleted] = useState<Session[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [eligibleCount, setEligibleCount] = useState(0);
  const [voteCount, setVoteCount] = useState(0);
  const [title, setTitle] = useState('');
  const [semester, setSemester] = useState<'Fall' | 'Spring' | 'Summer'>('Fall');
  const [year, setYear] = useState(new Date().getFullYear());
  const [candidateName, setCandidateName] = useState('');
  const [selectedCallbacks, setSelectedCallbacks] = useState<Set<string>>(new Set());
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    detail: string;
    run: () => Promise<void>;
  } | null>(null);
  const [archiveSelection, setArchiveSelection] = useState<Session | null>(null);
  const [archiveCandidates, setArchiveCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const db = requireSupabase();
    setError('');
    try {
      const [activeResult, archiveResult] = await Promise.all([
        db
          .from('bid_night_sessions')
          .select('id,title,semester,year,status,active_candidate_id,created_at')
          .in('status', ['setup', 'voting', 'callbacks'])
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        db
          .from('bid_night_sessions')
          .select('id,title,semester,year,status,active_candidate_id,created_at')
          .eq('status', 'completed')
          .order('created_at', { ascending: false })
          .limit(10),
      ]);
      if (activeResult.error) throw activeResult.error;
      if (archiveResult.error) throw archiveResult.error;
      const active = activeResult.data as Session | null;
      setSession(active);
      setCompleted((archiveResult.data || []) as Session[]);
      if (!active) {
        setCandidates([]);
        setEligibleCount(0);
        setVoteCount(0);
        return;
      }
      const [candidateResult, eligibleResult] = await Promise.all([
        db
          .from('bid_night_candidates')
          .select('id,name,round,status,callback_order,voted_at,yes_votes,no_votes,yes_percentage')
          .eq('session_id', active.id)
          .order('created_at', { ascending: true }),
        db
          .from('bid_night_eligible_voters')
          .select('id', { count: 'exact', head: true })
          .eq('session_id', active.id),
      ]);
      if (candidateResult.error) throw candidateResult.error;
      if (eligibleResult.error) throw eligibleResult.error;
      const rows = (candidateResult.data || []) as Candidate[];
      const current = rows.find((candidate) => candidate.id === active.active_candidate_id);
      const voteResult = current
        ? await db
            .from('bid_night_votes')
            .select('id', { count: 'exact', head: true })
            .eq('candidate_id', current.id)
            .eq('round', current.round)
        : { count: 0, error: null };
      if (voteResult.error) throw voteResult.error;
      setCandidates(rows);
      setEligibleCount(eligibleResult.count || 0);
      setVoteCount(voteResult.count || 0);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load Bid Night.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => void load(), 10000);
    return () => window.clearInterval(interval);
  }, [load]);

  async function run(action: () => Promise<void>, message: string) {
    setBusy(true);
    try {
      await action();
      await load();
      onNotice(message);
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Bid Night action failed.');
    } finally {
      setBusy(false);
      setConfirmAction(null);
    }
  }
  function ask(title: string, detail: string, action: () => Promise<void>) {
    setConfirmAction({ title, detail, run: action });
  }
  async function openArchive(item: Session) {
    setArchiveSelection(item);
    setArchiveCandidates([]);
    const { data, error: archiveError } = await requireSupabase()
      .from('bid_night_candidates')
      .select('id,name,round,status,callback_order,voted_at,yes_votes,no_votes,yes_percentage')
      .eq('session_id', item.id)
      .order('created_at', { ascending: true });
    if (archiveError) onNotice(archiveError.message);
    else setArchiveCandidates((data || []) as Candidate[]);
  }
  async function updateSession(changes: Record<string, unknown>) {
    if (!session) return;
    const { error: updateError } = await requireSupabase()
      .from('bid_night_sessions')
      .update(changes)
      .eq('id', session.id);
    if (updateError) throw updateError;
  }
  async function updateCandidate(id: string, changes: Record<string, unknown>) {
    const { error: updateError } = await requireSupabase()
      .from('bid_night_candidates')
      .update(changes)
      .eq('id', id);
    if (updateError) throw updateError;
  }

  function createSession(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const { error: insertError } = await requireSupabase().from('bid_night_sessions').insert({
        title: title.trim(),
        semester,
        year,
        status: 'setup',
        created_by: userId,
      });
      if (insertError) throw insertError;
      setTitle('');
    }, 'Bid Night session created.');
  }

  function addCandidate(event: FormEvent) {
    event.preventDefault();
    if (!session || session.active_candidate_id) return;
    void run(
      async () => {
        const round =
          session.status === 'callbacks' || candidates.some((candidate) => candidate.round === 2)
            ? 2
            : 1;
        const callbackOrder =
          round === 2
            ? Math.max(0, ...candidates.map((candidate) => candidate.callback_order || 0)) + 1
            : null;
        const { data, error: insertError } = await requireSupabase()
          .from('bid_night_candidates')
          .insert({
            session_id: session.id,
            name: candidateName.trim(),
            status: 'pending',
            round,
            callback_order: callbackOrder,
          })
          .select('id')
          .single();
        if (insertError) throw insertError;
        if (round === 1) await updateSession({ active_candidate_id: data.id, status: 'voting' });
        setCandidateName('');
      },
      session.status === 'callbacks' || candidates.some((candidate) => candidate.round === 2)
        ? 'Candidate added to the callback queue.'
        : 'Voting opened for the candidate.',
    );
  }

  function startVote(candidate: Candidate) {
    ask(
      `Start voting on ${candidate.name}?`,
      'Members will see this candidate immediately.',
      async () => {
        await updateSession({ active_candidate_id: candidate.id, status: 'voting' });
      },
    );
  }

  const activeCandidate = candidates.find(
    (candidate) => candidate.id === session?.active_candidate_id,
  );
  function endVote() {
    if (!activeCandidate) return;
    ask(
      `End voting on ${activeCandidate.name}?`,
      'The vote will close and its results will be saved.',
      async () => {
        const { data, error: resultError } = await requireSupabase().rpc('calculate_vote_results', {
          candidate_uuid: activeCandidate.id,
        });
        if (resultError) throw resultError;
        const result = (data?.[0] || {
          yes_count: 0,
          no_count: 0,
          total_count: 0,
          yes_pct: 0,
        }) as VoteResult;
        await updateCandidate(activeCandidate.id, {
          voted_at: new Date().toISOString(),
          yes_votes: result.yes_count,
          no_votes: result.no_count,
          yes_percentage: result.yes_pct,
        });
      },
    );
  }

  function decide(candidate: Candidate, status: 'bid' | 'callback' | 'rejected') {
    ask(
      `Mark ${candidate.name} as ${status}?`,
      'This records the chapter decision and closes this candidate’s vote.',
      async () => {
        const callbackOrder =
          status === 'callback'
            ? Math.max(0, ...candidates.map((row) => row.callback_order || 0)) + 1
            : null;
        await updateCandidate(candidate.id, {
          status,
          decision_at: new Date().toISOString(),
          ...(callbackOrder ? { callback_order: callbackOrder } : {}),
        });
        await updateSession({ active_candidate_id: null });
      },
    );
  }

  function beginCallbacks() {
    if (!session) return;
    const callbacks = candidates.filter(
      (candidate) => candidate.round === 1 && candidate.status === 'callback',
    );
    if (!selectedCallbacks.size) {
      onNotice('Select at least one callback candidate.');
      return;
    }
    ask(
      'Start callback round?',
      'Selected candidates will be queued for a second vote. Unselected callbacks will be rejected.',
      async () => {
        const rejected = callbacks
          .filter((candidate) => !selectedCallbacks.has(candidate.id))
          .map((candidate) => candidate.id);
        if (rejected.length) {
          const { error: rejectError } = await requireSupabase()
            .from('bid_night_candidates')
            .update({ status: 'rejected', decision_at: new Date().toISOString() })
            .in('id', rejected);
          if (rejectError) throw rejectError;
        }
        const selected = callbacks.filter((candidate) => selectedCallbacks.has(candidate.id));
        for (const candidate of selected) {
          await updateCandidate(candidate.id, {
            status: 'pending',
            round: 2,
            voted_at: null,
            decision_at: null,
            yes_votes: 0,
            no_votes: 0,
            yes_percentage: 0,
          });
        }
        setSelectedCallbacks(new Set());
      },
    );
  }

  const callbackOptions = candidates.filter(
    (candidate) => candidate.round === 1 && candidate.status === 'callback',
  );
  const roundTwo = candidates.some((candidate) => candidate.round === 2);
  const queue = candidates.filter(
    (candidate) =>
      candidate.status === 'pending' &&
      !candidate.voted_at &&
      candidate.id !== session?.active_candidate_id,
  );

  return (
    <div className="content-stack bid-night-admin">
      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}
      {loading && <p className="muted">Loading Bid Night…</p>}
      {!session ? (
        <Card>
          <CardContent className="panel-content">
            <p className="eyebrow">NEW SESSION</p>
            <h2>Start a Bid Night</h2>
            <form className="stack-form" onSubmit={createSession}>
              <label>
                Session title
                <Input
                  required
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Fall Bid Night"
                />
              </label>
              <div className="bid-night-form-row">
                <label>
                  Semester
                  <select
                    value={semester}
                    onChange={(event) => setSemester(event.target.value as Session['semester'])}
                  >
                    <option>Fall</option>
                    <option>Spring</option>
                    <option>Summer</option>
                  </select>
                </label>
                <label>
                  Year
                  <Input
                    type="number"
                    min="2020"
                    max="2100"
                    required
                    value={year}
                    onChange={(event) => setYear(Number(event.target.value))}
                  />
                </label>
              </div>
              <Button disabled={busy}>Create session</Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardContent className="panel-content">
              <div className="test-bank-heading">
                <div>
                  <p className="eyebrow">ACTIVE SESSION</p>
                  <h2>{session.title}</h2>
                  <p className="muted">
                    {session.semester} {session.year} · {titleCase(session.status)}
                  </p>
                </div>
                <Button variant="outline" onClick={() => void load()}>
                  Refresh
                </Button>
              </div>
              <div className="bid-night-stats">
                <div>
                  <small>Room code</small>
                  <strong>{BID_NIGHT_ROOM_CODE}</strong>
                </div>
                <div>
                  <small>Verified voters</small>
                  <strong>{eligibleCount}</strong>
                </div>
                <div>
                  <small>Votes on current candidate</small>
                  <strong>{voteCount}</strong>
                </div>
              </div>
              <p className="muted">Share the room code with eligible members in person.</p>
              <div className="form-actions bid-night-actions">
                {(session.status === 'setup' || session.status === 'voting') && !roundTwo && (
                  <Button
                    variant="outline"
                    disabled={busy || Boolean(activeCandidate)}
                    onClick={() =>
                      ask('End first round?', 'You will move to callback selection.', () =>
                        updateSession({ status: 'callbacks', active_candidate_id: null }),
                      )
                    }
                  >
                    End first round
                  </Button>
                )}
                {session.status === 'voting' && roundTwo && !activeCandidate && (
                  <Button
                    variant="outline"
                    disabled={busy || queue.length > 0}
                    onClick={() =>
                      ask(
                        'End second round?',
                        'You can review the record and complete the session.',
                        () => updateSession({ status: 'callbacks' }),
                      )
                    }
                  >
                    End second round
                  </Button>
                )}
                {session.status === 'callbacks' && !activeCandidate && (
                  <Button
                    variant="outline"
                    disabled={busy || queue.length > 0 || callbackOptions.length > 0}
                    onClick={() =>
                      ask(
                        'Complete Bid Night?',
                        'This closes the session and prevents further voting.',
                        () =>
                          updateSession({
                            status: 'completed',
                            completed_at: new Date().toISOString(),
                          }),
                      )
                    }
                  >
                    Complete session
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
          {activeCandidate && (
            <Card>
              <CardContent className="panel-content">
                <p className="eyebrow">CURRENT CANDIDATE · ROUND {activeCandidate.round}</p>
                <h2>{activeCandidate.name}</h2>
                {!activeCandidate.voted_at ? (
                  <>
                    <p className="muted">
                      Voting is open. {voteCount} of {eligibleCount} verified voters have voted.
                    </p>
                    <Button disabled={busy} onClick={endVote}>
                      End vote and calculate results
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="muted">
                      Yes: {activeCandidate.yes_votes || 0} · No: {activeCandidate.no_votes || 0} ·{' '}
                      {Number(activeCandidate.yes_percentage || 0).toFixed(1)}% yes
                    </p>
                    <div className="form-actions bid-night-actions">
                      <Button disabled={busy} onClick={() => decide(activeCandidate, 'bid')}>
                        Bid
                      </Button>
                      {activeCandidate.round === 1 && (
                        <Button
                          variant="outline"
                          disabled={busy}
                          onClick={() => decide(activeCandidate, 'callback')}
                        >
                          Callback
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() => decide(activeCandidate, 'rejected')}
                      >
                        Reject
                      </Button>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}
          {!activeCandidate && (
            <Card>
              <CardContent className="panel-content">
                <p className="eyebrow">CANDIDATES</p>
                <h2>{session.status === 'callbacks' ? 'Callback queue' : 'Start a vote'}</h2>
                {session.status === 'callbacks' && callbackOptions.length > 0 && (
                  <>
                    <p className="muted">Select candidates to vote on again.</p>
                    <div className="bid-night-callbacks">
                      {callbackOptions.map((candidate) => (
                        <label key={candidate.id}>
                          <input
                            type="checkbox"
                            checked={selectedCallbacks.has(candidate.id)}
                            onChange={() =>
                              setSelectedCallbacks((current) => {
                                const next = new Set(current);
                                if (next.has(candidate.id)) next.delete(candidate.id);
                                else next.add(candidate.id);
                                return next;
                              })
                            }
                          />
                          {candidate.name}
                        </label>
                      ))}
                    </div>
                    <Button disabled={busy || !selectedCallbacks.size} onClick={beginCallbacks}>
                      Queue selected callbacks
                    </Button>
                  </>
                )}
                {queue.length > 0 && (
                  <div className="bid-night-queue">
                    {queue.map((candidate) => (
                      <div className="review-row" key={candidate.id}>
                        <div>
                          <strong>{candidate.name}</strong>
                          <p>Round {candidate.round}</p>
                        </div>
                        <Button size="sm" disabled={busy} onClick={() => startVote(candidate)}>
                          Start vote
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
                <form className="stack-form" onSubmit={addCandidate}>
                  <label>
                    {session.status === 'callbacks' || roundTwo
                      ? 'Add automatic callback'
                      : 'New candidate'}
                    <Input
                      required
                      value={candidateName}
                      onChange={(event) => setCandidateName(event.target.value)}
                      placeholder="Candidate name"
                    />
                  </label>
                  <Button disabled={busy}>
                    {session.status === 'callbacks' || roundTwo
                      ? 'Add to callback queue'
                      : 'Start vote'}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardContent className="panel-content">
              <p className="eyebrow">SESSION RECORD</p>
              <h2>Candidate decisions</h2>
              {candidates.length ? (
                candidates.map((candidate) => (
                  <div className="review-row" key={candidate.id}>
                    <div>
                      <strong>{candidate.name}</strong>
                      <p>
                        Round {candidate.round}
                        {candidate.voted_at
                          ? ` · ${candidate.yes_votes || 0} yes / ${candidate.no_votes || 0} no`
                          : ''}
                      </p>
                    </div>
                    <Badge>{titleCase(candidate.status)}</Badge>
                  </div>
                ))
              ) : (
                <p className="muted">No candidates yet.</p>
              )}
              <Button variant="outline" className="mt-5" onClick={() => window.print()}>
                Print decisions
              </Button>
            </CardContent>
          </Card>
        </>
      )}
      {completed.length > 0 && (
        <Card>
          <CardContent className="panel-content">
            <p className="eyebrow">HISTORY</p>
            <h2>Completed sessions</h2>
            {completed.map((item) => (
              <div className="review-row" key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <p>
                    {item.semester} {item.year} · {formatDate(item.created_at)}
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => void openArchive(item)}>
                  View results
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      <Dialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => !open && !busy && setConfirmAction(null)}
      >
        <DialogContent>
          <DialogTitle>{confirmAction?.title}</DialogTitle>
          <DialogDescription>{confirmAction?.detail}</DialogDescription>
          <div className="form-actions mt-5">
            <Button variant="outline" disabled={busy} onClick={() => setConfirmAction(null)}>
              Cancel
            </Button>
            <Button
              disabled={busy}
              onClick={() => confirmAction && void run(confirmAction.run, 'Bid Night updated.')}
            >
              {busy ? 'Saving…' : 'Confirm'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(archiveSelection)}
        onOpenChange={(open) => !open && setArchiveSelection(null)}
      >
        <DialogContent>
          <DialogTitle>{archiveSelection?.title} results</DialogTitle>
          <DialogDescription>
            {archiveSelection?.semester} {archiveSelection?.year}
          </DialogDescription>
          {archiveCandidates.length ? (
            archiveCandidates.map((candidate) => (
              <div className="review-row" key={candidate.id}>
                <div>
                  <strong>{candidate.name}</strong>
                  <p>
                    Round {candidate.round} · {candidate.yes_votes || 0} yes /{' '}
                    {candidate.no_votes || 0} no
                  </p>
                </div>
                <Badge>{titleCase(candidate.status)}</Badge>
              </div>
            ))
          ) : (
            <p className="muted">No candidates recorded.</p>
          )}
          <Button variant="outline" onClick={() => window.print()}>
            Print results
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
