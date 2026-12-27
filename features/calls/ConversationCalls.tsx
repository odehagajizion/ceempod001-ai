import Link from 'next/link';
import { StatusChip } from '@/components/ui/Display';
import { callLine, isOpen, type Meeting } from '@/lib/calls';
import { formatInZone } from '@/lib/onboarding';
import { clock } from '@/lib/voice';
import accountStyles from '../account/settings.module.css';
import { JoinButton, StartButtons } from './CallButtons';

/** Calls in a conversation: start one, join the one that is on, and the last few. */
export function ConversationCalls({ conversationId, podId, title, canSend, calls, timeZone }: {
  conversationId: string; podId: string; title: string; canSend: boolean; calls: Meeting[]; timeZone?: string;
}) {
  const live = calls.find((m) => isOpen(m.status));
  const past = calls.filter((m) => !isOpen(m.status));
  if (!canSend && past.length === 0) return null;
  return (
    <section className={accountStyles.panel} aria-labelledby="calls-title" data-conversation-calls>
      <h2 id="calls-title" className={accountStyles.panelTitle}>{podId ? 'Meetings' : 'Calls'}</h2>
      {canSend && (live ? (
        <>
          <p className={accountStyles.rowTitle}>{podId ? `On now: ${live.title}` : live.status === 'ringing' ? 'Ringing now' : 'On now'}</p>
          <JoinButton meetingId={live.meetingId} media={live.media} label={podId ? 'Join the meeting' : 'Join the call'} />
        </>
      ) : podId ? <StartButtons podId={podId} /> : <StartButtons conversationId={conversationId} />)}
      {past.length > 0 && (
        <ul className={accountStyles.log} data-recent-calls>
          {past.map((m) => (
            <li key={m.meetingId} className={accountStyles.logRow}>
              <p>
                {podId ? m.title : callLine(m)}{' '}
                {m.status === 'missed' && !m.createdByMe && !podId && <StatusChip tone="warning">Missed</StatusChip>}
              </p>
              <p className={accountStyles.muted}>
                {formatInZone(m.startedAt || m.createdAt, timeZone)}
                {m.status === 'ended' && ` · ${clock(m.elapsedMs)}`}
              </p>
            </li>
          ))}
        </ul>
      )}
      {podId ? <p className={accountStyles.muted}><Link href={`/pods/${podId}?tab=meetings`}>Plan a meeting, or see past ones</Link></p>
        : canSend && <p className={accountStyles.muted}>{title} hears it only while Ceempod is open on their device. Calls are not recorded.</p>}
    </section>
  );
}
