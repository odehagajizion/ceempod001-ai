import type { Metadata } from 'next';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState, ErrorState, StatusChip } from '@/components/ui/Display';
import { WithdrawRequest } from '@/features/pods/PodLive';
import { SuggestedPods } from '@/features/pods/Suggestions';
import { formatInZone } from '@/lib/onboarding';
import { labelName, skillName } from '@/lib/pod';
import { loadMyPods } from '@/lib/pod-data';
import { loadMySuggestions } from '@/lib/suggestion-data';
import { BLOCKED_TEXT } from '@/lib/suggestions';
import { loadMyLeadUpdates } from '@/lib/lead-data';
import { noticeText, roleTitle } from '@/lib/leads';
import { ProposalCard } from '@/features/pods/LeadParts';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: ROUTES.pods.title };

/**
 * My Pods (E2a E-6): the member's Pods and pending requests. First use: how to find a Pod. E3b: "Suggested Pods" only when
 * the master switch is on (it is OFF until E3c; R-19) and the member turned Pod suggestions on (PE-15).
 */
export default async function Page() {
  const viewer = await requireViewer('/pods');
  const [result, suggested, leads] = await Promise.all([loadMyPods(), loadMySuggestions(), loadMyLeadUpdates()]);
  const live = suggested.kind === 'ready' && suggested.live;
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>My Pods</h1>
        <p className={styles.lead}>Your Pods and your requests to join.</p>
        <div className={styles.saveRow}>
          <ButtonLink href="/discover">Find a Pod</ButtonLink>
          <ButtonLink href="/pods/new" variant="secondary">
            Start a Pod
          </ButtonLink>
        </div>
      </header>
      {result.kind !== 'ready' && (
        <ErrorState title="Your Pods could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      )}
      {result.kind === 'ready' && result.data.pods.length === 0 && (
        <EmptyState icon="pods" title="Find your first Pod">
          <p>
            A Pod is a small team of 3 to 6 people. Browse Pods in Discover and ask to join one with a short note; its
            Founder decides who joins. Or start your own.
          </p>
        </EmptyState>
      )}
      {leads.proposals.length > 0 && (
        <section className={styles.panel} aria-labelledby="lead-proposals-title">
          <h2 id="lead-proposals-title" className={styles.panelTitle}>
            You have been asked to lead a Pod
          </h2>
          <ul className={styles.log}>
            {leads.proposals.map((p) => (
              <ProposalCard key={p.proposalId} p={p} timeZone={viewer.timeZone} />
            ))}
          </ul>
        </section>
      )}
      {leads.notices.length > 0 && (
        <section className={styles.panel} aria-labelledby="pod-updates-title" data-pod-updates>
          <h2 id="pod-updates-title" className={styles.panelTitle}>
            Pod updates
          </h2>
          <ul className={styles.bullets}>
            {leads.notices.map((n, i) => (
              <li key={`${n.podId}-${n.at}-${i}`}>
                {noticeText(n)}{' '}
                {n.at && <span className={styles.muted}>({formatInZone(n.at, viewer.timeZone)})</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {live && suggested.kind === 'ready' && suggested.blocked === '' && (
        <SuggestedPods suggestions={suggested.suggestions} />
      )}
      {live && suggested.kind === 'ready' && suggested.blocked !== '' && suggested.blocked !== 'not_live' && (
        <p className={styles.muted} data-suggestions-off>
          {BLOCKED_TEXT[suggested.blocked]}{' '}
          {suggested.blocked === 'no_consent' && <Link href="/settings/privacy">Privacy settings</Link>}
        </p>
      )}
      {result.kind === 'ready' && result.data.pods.length > 0 && (
        <ul className={styles.log} data-my-pods>
          {result.data.pods.map((p) => (
            <li key={p.podId} className={styles.logRow}>
              <p className={styles.rowTitle}>
                <Link href={`/pods/${p.podId}`}>{p.name}</Link>{' '}
                <StatusChip tone="neutral">{roleTitle(p.role, p.label, labelName)}</StatusChip>
                {p.pendingRequests > 0 && (
                  <>
                    {' '}
                    <StatusChip tone="info">
                      {p.pendingRequests === 1 ? '1 request to decide' : `${p.pendingRequests} requests to decide`}
                    </StatusChip>
                  </>
                )}
              </p>
              <p className={styles.muted}>{p.focusSkills.map(skillName).join(', ')}</p>
            </li>
          ))}
        </ul>
      )}
      {result.kind === 'ready' && result.data.requests.length > 0 && (
        <section className={styles.panel} aria-labelledby="req-title">
          <h2 id="req-title" className={styles.panelTitle}>
            Your requests to join
          </h2>
          <ul className={styles.log} data-my-requests>
            {result.data.requests.map((r) => (
              <li key={r.requestId} className={styles.logRow}>
                <p className={styles.rowTitle}>{r.podName}</p>
                <p className={styles.muted}>
                  As {labelName(r.label)} · sent {formatInZone(r.requestedAt, viewer.timeZone)} · the Founder decides
                </p>
                <WithdrawRequest requestId={r.requestId} podName={r.podName} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
