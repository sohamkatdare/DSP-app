'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Clock3, LockKeyhole, RefreshCw, Vote } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { requireSupabase } from '@/lib/supabase';
import { BID_NIGHT_ROOM_CODE } from '@/lib/bid-night';

// The current app uses this chapter room code. This client-side check preserves
// its behavior until the database owns room-code verification.

type Session = {
  id: string;
  title: string;
  status: 'setup' | 'voting' | 'callbacks';
  active_candidate_id: string | null;
};
type Candidate = {
  id: string;
  name: string;
  round: number;
  status: string;
  voted_at: string | null;
};
type VotingState = {
  session: Session | null;
  candidate: Candidate | null;
  verified: boolean;
  voted: boolean;
};

export function VotingView({
  userId,
  role,
  rushPoints,
  rushThreshold,
  onNotice,
}: {
  userId: string;
  role: string | null;
  rushPoints: number;
  rushThreshold: number | null;
  onNotice: (message: string) => void;
}) {
  const [state, setState] = useState<VotingState>({
    session: null,
    candidate: null,
    verified: false,
    voted: false,
  });
  const [roomCode, setRoomCode] = useState('');
  const [selected, setSelected] = useState<'yes' | 'no' | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const db = requireSupabase();
    setError('');
    try {
      const sessionResult = await db
        .from('bid_night_sessions')
        .select('id,title,status,active_candidate_id')
        .in('status', ['setup', 'voting', 'callbacks'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (sessionResult.error) throw sessionResult.error;
      const session = sessionResult.data as Session | null;
      if (!session) {
        setState({ session: null, candidate: null, verified: false, voted: false });
        return;
      }

      const [eligibility, candidateResult] = await Promise.all([
        db
          .from('bid_night_eligible_voters')
          .select('id')
          .eq('session_id', session.id)
          .eq('user_id', userId)
          .maybeSingle(),
        session.active_candidate_id
          ? db
              .from('bid_night_candidates')
              .select('id,name,round,status,voted_at')
              .eq('id', session.active_candidate_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);
      if (eligibility.error) throw eligibility.error;
      if (candidateResult.error) throw candidateResult.error;
      const candidate = candidateResult.data as Candidate | null;
      const voteResult = candidate
        ? await db
            .from('bid_night_votes')
            .select('id')
            .eq('candidate_id', candidate.id)
            .eq('user_id', userId)
            .eq('round', candidate.round)
            .maybeSingle()
        : { data: null, error: null };
      if (voteResult.error) throw voteResult.error;
      setState({
        session,
        candidate,
        verified: Boolean(eligibility.data),
        voted: Boolean(voteResult.data),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load voting status.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
    const db = requireSupabase();
    const channel = db
      .channel(`vote-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bid_night_sessions' }, () => {
        void load();
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bid_night_candidates' },
        () => {
          void load();
        },
      )
      .subscribe();
    const interval = window.setInterval(() => {
      void load();
    }, 15000);
    return () => {
      window.clearInterval(interval);
      void db.removeChannel(channel);
    };
  }, [load, userId]);

  useEffect(() => {
    setSelected(null);
  }, [state.candidate?.id, state.candidate?.round]);

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (!state.session) return;
    if (roomCode.trim().toUpperCase() !== BID_NIGHT_ROOM_CODE) {
      setError('That room code does not match. Ask the host for the current code.');
      setRoomCode('');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { error: insertError } = await requireSupabase()
        .from('bid_night_eligible_voters')
        .insert({
          session_id: state.session.id,
          user_id: userId,
          verification_method: 'event_code',
        });
      if (insertError && insertError.code !== '23505') throw insertError;
      setRoomCode('');
      onNotice('You are verified for this voting session.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  }

  async function castVote() {
    if (
      !selected ||
      !state.session ||
      state.session.status !== 'voting' ||
      !state.candidate ||
      state.candidate.voted_at ||
      state.voted
    )
      return;
    setBusy(true);
    setError('');
    try {
      const { error: insertError } = await requireSupabase().from('bid_night_votes').insert({
        candidate_id: state.candidate.id,
        session_id: state.session.id,
        user_id: userId,
        vote: selected,
        round: state.candidate.round,
      });
      if (insertError && insertError.code !== '23505') throw insertError;
      onNotice(
        insertError?.code === '23505'
          ? 'Your vote was already recorded.'
          : 'Your vote has been recorded.',
      );
      setState((previous) => ({ ...previous, voted: true }));
      setSelected(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not record your vote.');
    } finally {
      setBusy(false);
    }
  }

  const eligibleRole = role !== 'admin' && role !== 'alumni' && role !== 'abroad';
  const enoughPoints = rushThreshold !== null && rushPoints >= rushThreshold;

  return (
    <div className="content-stack">
      <Card>
        <CardContent className="panel-content vote-header">
          <div className="big-icon">
            <Vote size={25} />
          </div>
          <div>
            <p className="eyebrow">BID NIGHT VOTING</p>
            <h2>{state.session?.title || 'No active session'}</h2>
            <p className="muted">
              {state.session
                ? `Session status: ${state.session.status}`
                : 'When a session begins, it will appear here.'}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setLoading(true);
              void load();
            }}
          >
            <RefreshCw size={15} /> Refresh
          </Button>
        </CardContent>
      </Card>
      {error && (
        <div className="form-message" role="alert">
          {error}
        </div>
      )}
      {loading ? (
        <Card>
          <CardContent className="panel-content">Loading voting status…</CardContent>
        </Card>
      ) : !state.session ? (
        <VotingMessage
          icon={Clock3}
          title="Waiting for Bid Night"
          text="There is no voting session in progress right now."
        />
      ) : !eligibleRole ? (
        <VotingMessage
          icon={LockKeyhole}
          title="Voting is unavailable for your role"
          text="Chapter admins manage the session; alumni and abroad members cannot vote."
        />
      ) : rushThreshold === null ? (
        <VotingMessage
          icon={LockKeyhole}
          title="Eligibility is not configured"
          text="The Rush point requirement is missing. Ask a chapter officer for help."
        />
      ) : !enoughPoints ? (
        <VotingMessage
          icon={LockKeyhole}
          title="More Rush points needed"
          text={`You have ${rushPoints} Rush points. You need ${rushThreshold} to vote.`}
        />
      ) : !state.verified ? (
        <Card>
          <CardContent className="panel-content vote-panel">
            <p className="eyebrow">STEP 1 OF 2</p>
            <h2>Verify that you are here</h2>
            <p className="muted">Enter the room code shared by the Bid Night host.</p>
            <form onSubmit={verify} className="stack-form">
              <label>
                Room code
                <Input
                  value={roomCode}
                  onChange={(event) => setRoomCode(event.target.value.toUpperCase())}
                  autoComplete="off"
                  required
                  maxLength={12}
                  placeholder="ENTER CODE"
                />
              </label>
              <Button disabled={busy}>Verify attendance</Button>
            </form>
          </CardContent>
        </Card>
      ) : !state.candidate || state.session.status !== 'voting' ? (
        <VotingMessage
          icon={Clock3}
          title="You are verified"
          text="Waiting for the host to open candidate voting. This page updates automatically."
        />
      ) : state.voted ? (
        <VotingMessage
          icon={CheckCircle2}
          title="Vote submitted"
          text={`Your vote for ${state.candidate.name} is recorded. Waiting for the next candidate.`}
        />
      ) : state.candidate.voted_at ? (
        <VotingMessage
          icon={Clock3}
          title="Voting closed"
          text={`Voting for ${state.candidate.name} has ended. Waiting for the next candidate.`}
        />
      ) : (
        <Card>
          <CardContent className="panel-content vote-panel">
            <p className="eyebrow">STEP 2 OF 2 · ROUND {state.candidate.round}</p>
            <h2>{state.candidate.name}</h2>
            <p className="muted">
              Choose your vote, then confirm it. Each member gets one vote per candidate and round.
            </p>
            <div className="vote-options">
              <button
                type="button"
                className={selected === 'yes' ? 'selected' : ''}
                onClick={() => setSelected('yes')}
                aria-pressed={selected === 'yes'}
              >
                Yes
              </button>
              <button
                type="button"
                className={selected === 'no' ? 'selected' : ''}
                onClick={() => setSelected('no')}
                aria-pressed={selected === 'no'}
              >
                No
              </button>
            </div>
            <Button disabled={!selected || busy} onClick={() => void castVote()}>
              {busy ? 'Recording…' : `Confirm ${selected || ''} vote`}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function VotingMessage({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof Vote;
  title: string;
  text: string;
}) {
  return (
    <Card>
      <CardContent className="panel-content vote-message">
        <div className="big-icon">
          <Icon size={25} />
        </div>
        <h2>{title}</h2>
        <p className="muted">{text}</p>
      </CardContent>
    </Card>
  );
}
