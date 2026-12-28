import type { Metadata } from 'next';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState, ErrorState, StatusChip } from '@/components/ui/Display';
import { BlockControl, NewMessage } from '@/features/inbox/InboxParts';
import { AddReportNote } from '@/features/inbox/ReportParts';
import { FILTERS, filterOf, inFilter } from '@/lib/messaging';
import { loadBlocks, loadInbox, loadPeople } from '@/lib/messaging-data';
import { categoryName, noticeText, outcomeName, statusName } from '@/lib/reports';
import { loadMissedCalls } from '@/lib/calls-data';
import { loadMyReports, loadNotices } from '@/lib/reports-data';
import { formatInZone } from '@/lib/onboarding';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: ROUTES.inbox.title };

type Search = Promise<Record<string, string | string[] | undefined>>;
const PRIVACY =
  'The Guild cannot browse your conversations. Reporting a message shares that one message only.';

/**
 * Inbox (Fa; M-2, M-7, F2): Pod and direct conversations with unread markers; a first-use welcome when there are no
 * messages yet (8.10-10). Only participants can read a conversation; the database decides (M-8).
 */
export default async function Page({ searchParams }: { searchParams: Search }) {
  const viewer = await requireViewer('/inbox');
  const sp = await searchParams;
  const filter = filterOf(typeof sp.show === 'string' ? sp.show : '');
  const [inbox, people, blocks, reports, notices, missed] = await Promise.all([
    loadInbox(),
    loadPeople(),
    loadBlocks(),
    loadMyReports(),
    loadNotices(),
    loadMissedCalls(),
  ]);
  const missedCalls = missed.kind === 'ready' ? missed.data : {};
  const rows = inbox.kind === 'ready' ? inbox.data : [];
  const shown = inFilter(rows, filter);
  const firstUse = inbox.kind === 'ready' && rows.every((r) => !r.lastMessageAt);
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Inbox</h1>
        <p className={styles.lead}>Your Pod conversations and direct messages.</p>
      </header>
      {inbox.kind !== 'ready' ? (
        <ErrorState title="Your conversations could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      ) : (
        <>
          {firstUse && (
            <section className={styles.panel} aria-labelledby="welcome-title" data-inbox-welcome>
              <h2 id="welcome-title" className={styles.panelTitle}>
                Welcome to your Inbox
              </h2>
              <p>What will arrive here:</p>
              <ul className={styles.bullets}>
                <li>Your Pod’s conversation, with everyone in the Pod.</li>
                <li>Direct messages with people who share a Pod with you.</li>
              </ul>
              <p className={styles.muted}>{PRIVACY}</p>
              {rows.length === 0 && (
                <ButtonLink href="/discover" variant="secondary">
                  Find a Pod
                </ButtonLink>
              )}
            </section>
          )}
          <section className={styles.panel} aria-labelledby="conv-title">
            <h2 id="conv-title" className={styles.panelTitle}>
              Conversations
            </h2>
            <nav aria-label="Show conversations" className={styles.saveRow} data-inbox-filter>
              {FILTERS.map((f) => (
                <Link
                  key={f.value}
                  href={f.value === 'all' ? '/inbox' : `/inbox?show=${f.value}`}
                  aria-current={f.value === filter ? 'true' : undefined}
                  className={styles.tabLink}
                >
                  {f.label}
                </Link>
              ))}
            </nav>
            {shown.length === 0 ? (
              <EmptyState icon="inbox" title="No conversations here" headingLevel={3}>
                <p>Join a Pod to talk with its members.</p>
              </EmptyState>
            ) : (
              <ul className={styles.log} data-conversations>
                {shown.map((r) => (
                  <li key={r.conversationId} className={styles.logRow}>
                    <p className={styles.rowTitle}>
                      <Link href={`/inbox/${r.conversationId}`}>{r.title}</Link>{' '}
                      <StatusChip tone="neutral">{r.kind === 'pod' ? 'Pod' : 'Direct'}</StatusChip>
                      {r.unread > 0 && (
                        <>
                          {' '}
                          <StatusChip tone="info">
                            {r.unread === 1 ? '1 unread' : `${r.unread} unread`}
                          </StatusChip>
                        </>
                      )}
                      {missedCalls[r.conversationId] && (
                        <>
                          {' '}
                          <StatusChip tone="warning" icon="phone">
                            {missedCalls[r.conversationId] === 1 ? 'Missed call' : `${missedCalls[r.conversationId]} missed calls`}
                          </StatusChip>
                        </>
                      )}
                    </p>
                    <p className={styles.muted}>
                      {r.lastMessageAt
                        ? `Last message ${formatInZone(r.lastMessageAt, viewer.timeZone)}`
                        : 'No messages yet'}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className={styles.panel} aria-labelledby="new-title">
            <h2 id="new-title" className={styles.panelTitle}>
              New message
            </h2>
            {people.kind === 'ready' ? (
              <NewMessage people={people.data} />
            ) : (
              <p className={styles.muted}>People could not be loaded.</p>
            )}
          </section>
          {blocks.kind === 'ready' && blocks.data.length > 0 && (
            <section className={styles.panel} aria-labelledby="blocked-title">
              <h2 id="blocked-title" className={styles.panelTitle}>
                Blocked
              </h2>
              <ul className={styles.log} data-blocks>
                {blocks.data.map((b) => (
                  <li key={b.memberId} className={styles.logRow}>
                    <p className={styles.rowTitle}>{b.name}</p>
                    <BlockControl memberId={b.memberId} name={b.name} blocked />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {notices.kind === 'ready' && notices.data.length > 0 && (
            <section className={styles.panel} aria-labelledby="notices-title">
              <h2 id="notices-title" className={styles.panelTitle}>
                Notices
              </h2>
              <ul className={styles.log} data-notices>
                {notices.data.map((n, i) => (
                  <li key={i} className={styles.logRow}>
                    <p>{noticeText(n)}</p>
                    <p className={styles.muted}>{formatInZone(n.createdAt, viewer.timeZone)}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {reports.kind === 'ready' && reports.data.length > 0 && (
            <section className={styles.panel} aria-labelledby="reports-title">
              <h2 id="reports-title" className={styles.panelTitle}>
                Your reports
              </h2>
              <ul className={styles.log} data-my-reports>
                {reports.data.map((r) => (
                  <li key={r.reportId} className={styles.logRow}>
                    <p className={styles.rowTitle}>
                      {r.ref} · {categoryName(r.category)}{' '}
                      <StatusChip tone={r.status === 'closed' ? 'neutral' : 'info'}>
                        {statusName(r.status)}
                      </StatusChip>
                    </p>
                    <p className={styles.muted}>
                      Sent {formatInZone(r.createdAt, viewer.timeZone)}
                      {r.outcome && ` · Outcome: ${outcomeName(r.outcome)}`}
                    </p>
                    {r.status !== 'closed' && (
                      <AddReportNote reportId={r.reportId} refLabel={r.ref} />
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!firstUse && <p className={styles.muted}>{PRIVACY}</p>}
        </>
      )}
    </div>
  );
}
