import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { EmptyState, ErrorState } from '@/components/ui/Display';
import { CloseReport } from '@/features/inbox/ReportParts';
import { VoicePlayer } from '@/features/voice/VoicePlayer';
import { formatInZone } from '@/lib/onboarding';
import { categoryName, outcomeName } from '@/lib/reports';
import { loadAssignedReport } from '@/lib/reports-data';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: 'Safety report' };

/**
 * One assigned report (Fb; F4 acceptance): the assigned safety reviewer at aal2 reads exactly the reported message
 * (text, sender, time) and the reporter's notes; nothing before or after it. Anyone else gets 404. Every view is
 * recorded. There is no copy or export control (8.6-4); this cannot stop screenshots.
 */
export default async function Page({ params }: { params: Promise<{ reportId: string }> }) {
  const { reportId } = await params;
  const viewer = await requireViewer(`/guild/safety/${reportId}`);
  if (viewer.stepUpRequired)
    redirect(`/auth/mfa?next=${encodeURIComponent(`/guild/safety/${reportId}`)}`);
  const result = await loadAssignedReport(reportId);
  if (result.kind === 'not-found') notFound();
  if (result.kind === 'forbidden')
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Safety report</h1>
        <EmptyState icon="lock" title="You need the Guild safety reviewer role to see this">
          <p>
            Only the assigned safety reviewer, with their authenticator app, can read a reported
            message.
          </p>
        </EmptyState>
      </div>
    );
  if (result.kind === 'unavailable')
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Safety report</h1>
        <ErrorState title="This report could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      </div>
    );
  const r = result.data;
  return (
    <div className={styles.page} data-safety-report>
      <header className={styles.head}>
        <p>
          <Link href="/guild/safety">Safety reports</Link>
        </p>
        <h1 className={styles.title}>
          {r.ref} · {categoryName(r.category)}
        </h1>
        <p className={styles.lead}>
          Received {formatInZone(r.createdAt, viewer.timeZone)}. You see this one message only.
          Every view is recorded.
        </p>
      </header>
      <section className={styles.panel} aria-labelledby="message-title">
        <h2 id="message-title" className={styles.panelTitle}>
          The reported message
        </h2>
        {r.message ? (
          <div data-reported-message>
            <p className={styles.rowTitle}>
              {r.message.sender}{' '}
              <span className={styles.muted}>
                · {formatInZone(r.message.sentAt, viewer.timeZone)}
              </span>
            </p>
            {r.message.voice ? (
              <VoicePlayer
                noteId={r.message.voice.noteId}
                durationMs={r.message.voice.durationMs}
                waveform={r.message.voice.waveform}
                name="The reported voice note"
              />
            ) : (
              <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.message.body}</p>
            )}
          </div>
        ) : (
          <p className={styles.muted}>
            The message is no longer available (the sender’s account was deleted).
          </p>
        )}
      </section>
      <section className={styles.panel} aria-labelledby="notes-title">
        <h2 id="notes-title" className={styles.panelTitle}>
          Notes
        </h2>
        {r.notes.length === 0 ? (
          <p className={styles.muted}>No notes.</p>
        ) : (
          <ul className={styles.log}>
            {r.notes.map((n, i) => (
              <li key={i} className={styles.logRow}>
                <p className={styles.rowTitle}>
                  {n.author === 'reporter' ? 'From the reporter' : 'Reviewer note'}
                </p>
                <p style={{ whiteSpace: 'pre-wrap' }}>{n.note}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className={styles.panel} aria-labelledby="close-title">
        <h2 id="close-title" className={styles.panelTitle}>
          Outcome
        </h2>
        {r.status === 'closed' ? (
          <p>Closed. Outcome: {outcomeName(r.outcome)}.</p>
        ) : (
          <>
            <p className={styles.muted}>
              When you close the report, the reporter is told the outcome, and the sender is told a
              message was reported, the rule and the outcome, not who reported it.
            </p>
            <CloseReport reportId={r.reportId} />
          </>
        )}
      </section>
    </div>
  );
}
