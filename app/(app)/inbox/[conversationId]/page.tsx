import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ButtonLink } from '@/components/ui/Button';
import { ErrorState, StatusChip } from '@/components/ui/Display';
import { BlockControl, Composer, DeleteDepartedConversation, MarkRead } from '@/features/inbox/InboxParts';
import { ReportMessage } from '@/features/inbox/ReportParts';
import { ConversationCalls } from '@/features/calls/ConversationCalls';
import { VoicePlayer } from '@/features/voice/VoicePlayer';
import { VoiceRecorder } from '@/features/voice/VoiceRecorder';
import { voiceNotesOn } from '@/lib/calls/config';
import { loadConversationCalls } from '@/lib/calls-data';
import { loadConversation } from '@/lib/messaging-data';
import { loadMyReports } from '@/lib/reports-data';
import { formatInZone } from '@/lib/onboarding';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: 'Conversation' };

type Search = Promise<Record<string, string | string[] | undefined>>;

/**
 * One conversation (Fa; M-2 to M-6). Participants only: anyone else, and any malformed id, gets 404 (M-8). No
 * realtime (M-4): "Check for new messages" reloads. Text is shown as plain text; links are not clickable (M-3).
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ conversationId: string }>;
  searchParams: Search;
}) {
  const { conversationId } = await params;
  const sp = await searchParams;
  const viewer = await requireViewer(`/inbox/${conversationId}`);
  const before =
    typeof sp.before === 'string' && /^\d{1,12}$/.test(sp.before) ? Number(sp.before) : undefined;
  const [result, mine, calls] = await Promise.all([
    loadConversation(conversationId, before),
    loadMyReports(),
    loadConversationCalls(conversationId),
  ]);
  const reported = new Set(mine.kind === 'ready' ? mine.data.map((r) => r.messageId) : []);
  if (result.kind === 'not-found') notFound();
  if (result.kind === 'unavailable')
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Conversation</h1>
        <ErrorState title="This conversation could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      </div>
    );
  const c = result.data;
  const newest = c.messages.at(-1)?.seq ?? 0;
  const self = `/inbox/${c.conversationId}`;
  return (
    <div className={styles.page} data-conversation={c.kind}>
      <header className={styles.head}>
        <p>
          <Link href="/inbox">Inbox</Link>
        </p>
        <h1 className={styles.title}>{c.title}</h1>
        <p className={styles.lead}>
          <StatusChip tone="neutral">
            {c.kind === 'pod' ? 'Pod members only' : 'Direct message'}
          </StatusChip>
          {c.kind === 'pod' && c.podId && (
            <>
              {' '}
              <Link href={`/pods/${c.podId}`}>Open the Pod</Link>
            </>
          )}
        </p>
      </header>
      <section className={styles.panel} aria-labelledby="messages-title">
        <h2 id="messages-title" className={styles.panelTitle}>
          Messages
        </h2>
        {c.hasMore && c.messages[0] && (
          <ButtonLink href={`${self}?before=${c.messages[0].seq}`} variant="ghost">
            Show earlier messages
          </ButtonLink>
        )}
        {c.messages.length === 0 ? (
          <p className={styles.muted}>No messages yet. Say hello.</p>
        ) : (
          <ol className={styles.log} data-messages>
            {c.messages.map((m) => (
              <li
                key={m.messageId}
                className={styles.logRow}
                data-message={m.isMe ? 'mine' : 'theirs'}
              >
                <p className={styles.rowTitle}>
                  {m.isMe ? 'You' : m.sender}{' '}
                  <span className={styles.muted}>· {formatInZone(m.sentAt, viewer.timeZone)}</span>
                </p>
                {m.voice ? (
                  <VoicePlayer
                    noteId={m.voice.noteId}
                    durationMs={m.voice.durationMs}
                    waveform={m.voice.waveform}
                    name={m.isMe ? 'Your voice note' : `Voice note from ${m.sender}`}
                  />
                ) : (
                  <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.body}</p>
                )}
                {!m.isMe &&
                  (reported.has(m.messageId) ? (
                    <p className={styles.muted}>You reported this message.</p>
                  ) : (
                    <ReportMessage
                      messageId={m.messageId}
                      conversationId={c.conversationId}
                      sender={m.sender}
                    />
                  ))}
              </li>
            ))}
          </ol>
        )}
        {before ? (
          <ButtonLink href={self} variant="ghost">
            Back to the newest messages
          </ButtonLink>
        ) : (
          <ButtonLink href={self} variant="secondary" data-check-new>
            Check for new messages
          </ButtonLink>
        )}
        {!before && <MarkRead conversationId={c.conversationId} seq={newest} />}
      </section>
      <section className={styles.panel} aria-labelledby="reply-title">
        <h2 id="reply-title" className={styles.panelTitle}>
          Reply
        </h2>
        {c.departed ? (
          <div data-departed>
            <p className={styles.muted}>This member has left Ceempod. You can keep or delete this conversation.</p>
            <DeleteDepartedConversation conversationId={c.conversationId} />
          </div>
        ) : c.canSend ? (
          <>
            <Composer conversationId={c.conversationId} title={c.title} />
            {voiceNotesOn() && <VoiceRecorder conversationId={c.conversationId} title={c.title} />}
          </>
        ) : (
          <p className={styles.muted} data-cannot-send>
            {c.iBlocked
              ? 'You blocked this member, so neither of you can send direct messages. Unblock to message again.'
              : 'You can’t send messages in this conversation. Direct messages need a shared Pod.'}
          </p>
        )}
        <p className={styles.muted}>
          The Guild cannot browse your conversations. Messages can’t be edited or deleted.
        </p>
      </section>
      {calls.kind === 'ready' && !before && (
        <ConversationCalls
          conversationId={c.conversationId}
          podId={c.podId}
          title={c.title}
          canSend={c.canSend}
          calls={calls.data}
          timeZone={viewer.timeZone}
        />
      )}
      {c.kind === 'direct' && c.otherMemberId && (
        <section className={styles.panel} aria-labelledby="safety-title">
          <h2 id="safety-title" className={styles.panelTitle}>
            Safety
          </h2>
          <BlockControl
            memberId={c.otherMemberId}
            name={c.title}
            blocked={c.iBlocked}
            back={self}
          />
        </section>
      )}
    </div>
  );
}
