'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { requireSupabase } from '@/lib/supabase';

type Member = {
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  role: string | null;
  approved: boolean | null;
  pledge_class: string | null;
  officer_position: string | null;
  expected_graduation: number | null;
  majors: string | null;
  gender: string | null;
  pronouns: string | null;
  race: string | null;
  living_type: string | null;
  house_membership: string | null;
};
type Event = {
  id: string;
  title: string;
  start_time: string;
  point_type: string | null;
  point_value: number | null;
  status: string | null;
  created_by: string | null;
};
type Attendance = { event_id: string; user_id: string };
type Feedback = {
  event_id: string;
  rating: number;
  would_attend_again: boolean | null;
  well_organized: boolean | null;
};
type Report = {
  start: string;
  end: string;
  members: Member[];
  events: Event[];
  attendance: Attendance[];
  pointRecords: Attendance[];
  feedback: Feedback[];
  points: { name: string; total: number; attended: number }[];
  categories: { name: string; events: number; attendance: number; points: number }[];
};
async function allRows<T>(
  table: string,
  fields: string,
  apply?: (query: any) => any,
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    let query = requireSupabase()
      .from(table)
      .select(fields)
      .order(table === 'users' ? 'user_id' : 'id')
      .range(offset, offset + 999);
    if (apply) query = apply(query);
    const result = await query;
    if (result.error) throw result.error;
    rows.push(...((result.data || []) as T[]));
    if (!result.data || result.data.length < 1000) break;
  }
  return rows;
}
export function SemesterReport({
  onNotice,
  onReset,
  canReset,
}: {
  onNotice: (message: string) => void;
  onReset: () => Promise<void>;
  canReset: boolean;
}) {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState(new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState('');
  useEffect(() => {
    void requireSupabase()
      .rpc('get_current_semester_start')
      .then(({ data, error }) => {
        if (!error && data) setStart(String(data).slice(0, 10));
      });
  }, []);
  const generate = useCallback(async () => {
    if (!start || !end || start > end) {
      onNotice('Choose a valid report date range.');
      return;
    }
    setBusy(true);
    try {
      const [members, events, attendance, appeals, feedback] = await Promise.all([
        allRows<Member>(
          'users',
          'user_id,first_name,last_name,role,approved,pledge_class,officer_position,expected_graduation,majors,gender,pronouns,race,living_type,house_membership',
        ),
        allRows<Event>(
          'events',
          'id,title,start_time,point_type,point_value,status,created_by',
          (query) =>
            query
              .gte('start_time', `${start}T00:00:00Z`)
              .lt(
                'start_time',
                new Date(new Date(`${end}T00:00:00Z`).getTime() + 86400000).toISOString(),
              ),
        ),
        allRows<Attendance>('event_attendance', 'event_id,user_id'),
        allRows<Attendance & { status: string }>(
          'point_appeal',
          'event_id,user_id,status',
          (query) => query.eq('status', 'approved'),
        ),
        allRows<Feedback>('event_feedback', 'event_id,rating,would_attend_again,well_organized'),
      ]);
      const approved = events.filter((event) => event.status === 'approved');
      const eventMap = new Map(approved.map((event) => [event.id, event]));
      const checkIns = attendance.filter((row) => eventMap.has(row.event_id));
      const counted = [
        ...new Map(
          [...attendance, ...appeals]
            .filter((row) => eventMap.has(row.event_id))
            .map((row) => [`${row.event_id}:${row.user_id}`, row]),
        ).values(),
      ];
      const totals = new Map<string, { total: number; attended: number }>();
      const categories = new Map<string, { events: number; attendance: number; points: number }>();
      approved.forEach((event) => {
        const name = event.point_type || 'No point';
        const row = categories.get(name) || { events: 0, attendance: 0, points: 0 };
        row.events++;
        categories.set(name, row);
      });
      counted.forEach((row) => {
        const event = eventMap.get(row.event_id)!;
        const point = Number(event.point_value || 0);
        const member = totals.get(row.user_id) || { total: 0, attended: 0 };
        member.total += point;
        totals.set(row.user_id, member);
        const category = categories.get(event.point_type || 'No point')!;
        category.points += point;
      });
      checkIns.forEach((row) => {
        const event = eventMap.get(row.event_id)!;
        const member = totals.get(row.user_id) || { total: 0, attended: 0 };
        member.attended++;
        totals.set(row.user_id, member);
        categories.get(event.point_type || 'No point')!.attendance++;
      });
      setReport({
        start,
        end,
        members,
        events: approved,
        attendance: checkIns,
        pointRecords: counted,
        feedback: feedback.filter((row) => eventMap.has(row.event_id)),
        points: members
          .map((member) => ({
            name: `${member.first_name || ''} ${member.last_name || ''}`.trim(),
            ...(totals.get(member.user_id) || { total: 0, attended: 0 }),
          }))
          .sort((a, b) => b.total - a.total),
        categories: [...categories]
          .map(([name, values]) => ({ name, ...values }))
          .sort((a, b) => b.points - a.points),
      });
      onNotice('Semester report is ready to download.');
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not generate report.');
    } finally {
      setBusy(false);
    }
  }, [start, end, onNotice]);
  async function download() {
    if (!report) return;
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF();
    let y = 20;
    function line(text: string, size = 11) {
      if (y > 275) {
        doc.addPage();
        y = 20;
      }
      doc.setFontSize(size);
      doc.text(text.slice(0, 105), 16, y);
      y += size === 16 ? 12 : 8;
    }
    line('Delta Sigma Pi - Semester Report', 16);
    line(`${report.start} through ${report.end}`);
    line(
      `Members: ${report.members.length} | Approved events: ${report.events.length} | Check-ins: ${report.attendance.length}`,
    );
    const totalPoints = report.points.reduce((sum, row) => sum + row.total, 0);
    const memberName = (member: Member) =>
      `${member.first_name || ''} ${member.last_name || ''}`.trim() || 'Unnamed member';
    const attendanceByEvent = new Map<string, number>();
    report.attendance.forEach((row) =>
      attendanceByEvent.set(row.event_id, (attendanceByEvent.get(row.event_id) || 0) + 1),
    );
    const rankedEvents = report.events
      .map((event) => ({ title: event.title, count: attendanceByEvent.get(event.id) || 0 }))
      .sort((a, b) => b.count - a.count);
    line(`Active members: ${report.members.filter((member) => member.approved).length}`);
    line(`Total points awarded: ${totalPoints}`);
    line(
      `Average points per member: ${report.members.length ? (totalPoints / report.members.length).toFixed(1) : '0'}`,
    );
    line(
      `Average event attendance: ${report.events.length ? (report.attendance.length / report.events.length).toFixed(1) : '0'}`,
    );
    line(
      `Average event rating: ${report.feedback.length ? (report.feedback.reduce((sum, row) => sum + Number(row.rating || 0), 0) / report.feedback.length).toFixed(1) : 'No feedback'}`,
    );
    line(
      `Would attend again: ${report.feedback.length ? Math.round((report.feedback.filter((row) => row.would_attend_again).length / report.feedback.length) * 100) : 0}%`,
    );
    line(
      `Well organized: ${report.feedback.length ? Math.round((report.feedback.filter((row) => row.well_organized).length / report.feedback.length) * 100) : 0}%`,
    );
    line(
      `Overall attendance rate: ${report.events.length && report.members.length ? ((report.attendance.length / (report.events.length * report.members.length)) * 100).toFixed(1) : '0'}%`,
    );
    if (rankedEvents.length) {
      line(`Most attended: ${rankedEvents[0].title} (${rankedEvents[0].count})`);
      const least = rankedEvents[rankedEvents.length - 1];
      line(`Least attended: ${least.title} (${least.count})`);
    }
    y += 6;
    line('Point categories', 16);
    report.categories.forEach((row) =>
      line(`${row.name}: ${row.events} events, ${row.attendance} check-ins, ${row.points} points`),
    );
    const reportableMembers = report.members.filter((member) => member.approved);
    const perfect = report.points.filter(
      (row) => report.events.length && row.attended >= report.events.length,
    );
    const low = report.points.filter(
      (row) => report.events.length && row.attended < report.events.length / 2,
    );
    y += 6;
    line('Attendance and engagement', 16);
    line(
      `Perfect attendance: ${perfect.length ? perfect.map((row) => row.name).join(', ') : 'None'}`,
    );
    line(`Below 50% attendance: ${low.length ? low.map((row) => row.name).join(', ') : 'None'}`);
    line(`No check-ins: ${report.points.filter((row) => row.attended === 0).length} members`);
    const officerStats = reportableMembers
      .filter((member) => member.role === 'officer' && member.officer_position)
      .map((member) => {
        const events = report.events.filter((event) => event.created_by === member.user_id);
        const checkIns = events.reduce(
          (sum, event) => sum + (attendanceByEvent.get(event.id) || 0),
          0,
        );
        return {
          member,
          events: events.length,
          average: events.length ? checkIns / events.length : 0,
        };
      })
      .filter((row) => row.events > 0);
    y += 6;
    line('Officer performance', 16);
    officerStats.forEach((row) =>
      line(
        `${row.member.officer_position}: ${memberName(row.member)} - ${row.events} events, ${row.average.toFixed(1)} average check-ins`,
      ),
    );
    const distributions: Array<[string, (member: Member) => string | null]> = [
      ['Pledge classes', (member) => member.pledge_class],
      ['Majors', (member) => member.majors],
      ['Graduation years', (member) => member.expected_graduation?.toString() || null],
      ['Gender', (member) => member.gender],
      ['Pronouns', (member) => member.pronouns],
      ['Race', (member) => member.race],
      ['Living type', (member) => member.living_type],
    ];
    y += 6;
    line('Chapter profile', 16);
    line(`House members: ${reportableMembers.filter((member) => member.house_membership).length}`);
    distributions.forEach(([title, getValue]) => {
      const counts = new Map<string, number>();
      reportableMembers.forEach((member) => {
        const value = getValue(member);
        if (value) counts.set(value, (counts.get(value) || 0) + 1);
      });
      if (counts.size)
        line(`${title}: ${[...counts].map(([value, count]) => `${value} (${count})`).join(', ')}`);
    });
    y += 6;
    line('Member standings', 16);
    report.points.forEach((row, index) =>
      line(
        `${index + 1}. ${row.name || 'Unnamed member'} - ${row.total} points, ${row.attended} events`,
      ),
    );
    y += 6;
    line('Events', 16);
    report.events.forEach((event) =>
      line(
        `${event.start_time.slice(0, 10)}  ${event.title}  (${event.point_type || 'No point'}, ${event.point_value || 0} pts)`,
      ),
    );
    doc.save(`dsp-semester-report-${report.start}-${report.end}.pdf`);
  }
  async function reset() {
    if (confirm !== 'START NEW SEMESTER') return;
    setBusy(true);
    try {
      const { error } = await requireSupabase().rpc('dsp_start_new_semester', {
        p_start: new Date().toISOString(),
      });
      if (error) throw error;
      setReport(null);
      setConfirm('');
      await onReset();
      onNotice('New semester started. Previous records remain available for reports.');
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not start a new semester.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="content-stack">
      <Card>
        <CardContent className="panel-content">
          <h2>Semester report</h2>
          <p className="muted">Select a period, generate a snapshot, then download its PDF.</p>
          <div className="form-grid mt-4">
            <label>
              From
              <Input
                type="date"
                value={start}
                onChange={(event) => {
                  setStart(event.target.value);
                  setReport(null);
                }}
              />
            </label>
            <label>
              Through
              <Input
                type="date"
                value={end}
                onChange={(event) => {
                  setEnd(event.target.value);
                  setReport(null);
                }}
              />
            </label>
          </div>
          <Button className="mt-4" disabled={busy || !start} onClick={() => void generate()}>
            {busy ? 'Working…' : 'Generate report'}
          </Button>
          {report && (
            <div className="mt-4">
              <p>
                {report.members.length} members · {report.events.length} approved events ·{' '}
                {report.attendance.length} check-ins
              </p>
              <Button className="mt-3" onClick={() => void download()}>
                Download PDF
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
      {canReset && (
        <Card>
          <CardContent className="panel-content">
            <h2>Start a new semester</h2>
            <p className="muted">
              This sets the start date used by current-semester points and dashboards. Past events,
              attendance, feedback, and reports stay in the database.
            </p>
            <p className="muted">
              Generate and download a report first. To confirm, type START NEW SEMESTER.
            </p>
            <Input
              aria-label="Confirm new semester"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              disabled={!report || busy}
            />
            <Button
              className="mt-4"
              disabled={!report || confirm !== 'START NEW SEMESTER' || busy}
              onClick={() => void reset()}
            >
              Start new semester
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
