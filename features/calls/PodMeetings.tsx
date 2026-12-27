import { EmptyState, StatusChip } from '@/components/ui/Display';
import { mediaName, responseName, type Meeting, type PodMeetings } from '@/lib/calls';
import { formatInZone } from '@/lib/onboarding';
import { clock } from '@/lib/voice';
import type { Workspace } from '@/lib/workspace';
import accountStyles from '../account/settings.module.css';
import { JoinButton, StartButtons } from './CallButtons';
import { AddFollowUp, AnswerInvitation, CancelMeeting, PlanMeeting } from './MeetingForms';

/** The Pod's Meetings tab: on now, planned, past. Members only (the page and the database both check). */
export function PodMeetingsTab({ ws, meetings, timeZone }: { ws: Workspace; meetings: PodMeetings; timeZone?: string }) {
  const { live, upcoming, history } = meetings;
  return (
    <>
      <section className={accountStyles.panel} aria-labelledby="now-title" data-meeting-now>
        <h2 id="now-title" className={accountStyles.panelTitle}>Meet now</h2>
        {live ? (
          <>
            <p className={accountStyles.rowTitle}>{live.title} <StatusChip tone="success" icon="video">On now</StatusChip></p>
            <p className={accountStyles.muted}>{here(live)}</p>
            <JoinButton meetingId={live.meetingId} media={live.media} label="Join the meeting" />
          </>
        ) : (
          <>
            <StartButtons podId={ws.podId} />
            <p className={accountStyles.muted}>
              Everyone in the Pod is told, if Ceempod is open on their device. Meetings are not recorded or transcribed.
            </p>
          </>
        )}
      </section>
      <section className={accountStyles.panel} aria-labelledby="planned-title">
        <h2 id="planned-title" className={accountStyles.panelTitle}>Planned meetings</h2>
        {upcoming.length === 0 ? <p className={accountStyles.muted}>Nothing planned.</p> : (
          <ul className={accountStyles.log} data-planned-meetings>
            {upcoming.map((m) => {
              const mine = m.people.find((p) => p.isMe);
              return (
                <li key={m.meetingId} className={accountStyles.logRow}>
                  <h3 className={accountStyles.rowTitle}>{m.title}</h3>
                  <p>{formatInZone(m.scheduledFor, timeZone)} · {m.plannedMinutes} minutes · {mediaName(m.media)}</p>
                  {m.description && <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.description}</p>}
                  <p className={accountStyles.muted}>Planned by {m.createdByMe ? 'you' : m.createdBy}</p>
                  <ul className={accountStyles.bullets} aria-label="Invited">
                    {m.people.map((p) => <li key={p.participantId}>{p.name}{p.isMe && ' (you)'}: {responseName(p.response)}</li>)}
                  </ul>
                  {m.canJoin && <JoinButton meetingId={m.meetingId} media={m.media} label="Open the meeting" />}
                  {mine && !m.createdByMe && <AnswerInvitation podId={ws.podId} meetingId={m.meetingId} title={m.title} response={mine.response} />}
                  {m.canManage && <CancelMeeting podId={ws.podId} meetingId={m.meetingId} title={m.title} />}
                </li>
              );
            })}
          </ul>
        )}
        <PlanMeeting ws={ws} timeZone={timeZone} />
      </section>
      <section className={accountStyles.panel} aria-labelledby="past-title">
        <h2 id="past-title" className={accountStyles.panelTitle}>Past meetings</h2>
        {history.length === 0 ? (
          <EmptyState icon="history" title="No meetings yet" headingLevel={3}><p>Meetings appear here when they end.</p></EmptyState>
        ) : (
          <ul className={accountStyles.log} data-past-meetings>
            {history.map((m) => (
              <li key={m.meetingId} className={accountStyles.logRow}>
                <h3 className={accountStyles.rowTitle}>
                  {m.title}{' '}
                  {m.status !== 'ended' && <StatusChip tone="neutral">{m.status === 'cancelled' ? 'Cancelled' : 'Nobody came'}</StatusChip>}
                </h3>
                {m.status === 'ended' ? (
                  <>
                    <p className={accountStyles.muted}>
                      {formatInZone(m.startedAt, timeZone)} to {formatInZone(m.endedAt, timeZone)} · {clock(m.elapsedMs)} · {mediaName(m.media)}
                    </p>
                    <p>Came: {m.people.filter((p) => p.attended).map((p) => (p.isMe ? 'You' : p.name)).join(', ') || 'Nobody'}</p>
                    {m.tasks.length > 0 && (
                      <ul className={accountStyles.bullets} aria-label="Follow-up tasks">
                        {m.tasks.map((t, i) => <li key={i}>{t.title}{t.status === 'done' && ' (done)'}</li>)}
                      </ul>
                    )}
                    <AddFollowUp ws={ws} meetingId={m.meetingId} title={m.title} />
                  </>
                ) : <p className={accountStyles.muted}>Was planned for {formatInZone(m.scheduledFor, timeZone)}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

const here = (m: Meeting) => {
  const names = m.people.filter((p) => p.present).map((p) => (p.isMe ? 'you' : p.name));
  return names.length ? `In it now: ${names.join(', ')}` : 'Nobody is in it right now.';
};
