import Link from 'next/link';
import { Fragment } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { StatusChip } from '@/components/ui/Display';
import { POLICY_CONTENT } from '@/lib/legal/content';
import { DECLARATIONS, type DeclarationRecord } from '@/lib/legal/declarations';
import { parsePolicy, type Inline } from '@/lib/legal/markdown';
import {
  POLICY_LIST,
  currentVersion,
  nextReviewDue,
  policyHref,
  upcomingVersion,
  visibleVersions,
  type PolicyDefinition,
  type PolicyVersion,
} from '@/lib/legal/policies';
import styles from './legal.module.css';

/**
 * Policy screens (L1). Server components: the text comes from lib/legal (one version-controlled source). Nothing
 * here describes a policy in its own words: either the approved text is shown, or the page says it is not published.
 */

const DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
export const fmtPolicyDate = (iso: string | null) => {
  if (!iso) return 'Not set';
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : DATE.format(d);
};

function Runs({ runs }: { runs: Inline[] }) {
  return (
    <>
      {runs.map((r, i) =>
        r.bold ? <strong key={i}>{r.text}</strong> : <Fragment key={i}>{r.text}</Fragment>,
      )}
    </>
  );
}

/** The approved text, rendered as text (no HTML from the source is ever interpreted). */
export function PolicyDocument({ source }: { source: string }) {
  return (
    <div className={styles.document}>
      {parsePolicy(source).map((b, i) => {
        if (b.kind === 'heading') {
          const H = `h${b.level}` as 'h2' | 'h3' | 'h4';
          return (
            <H key={i} id={b.id}>
              {b.text}
            </H>
          );
        }
        if (b.kind === 'list') {
          const items = b.items.map((item, j) => (
            <li key={j}>
              <Runs runs={item} />
            </li>
          ));
          return b.ordered ? (
            <ol key={i} start={b.start === 1 ? undefined : b.start}>
              {items}
            </ol>
          ) : (
            <ul key={i}>{items}</ul>
          );
        }
        if (b.kind === 'table') {
          return (
            <div key={i} className={styles.tableWrap}>
              <table>
                <thead>
                  <tr>
                    {b.header.map((cell, j) => (
                      <th key={j} scope="col">
                        <Runs runs={cell} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((row, j) => (
                    <tr key={j}>
                      {row.map((cell, k) =>
                        k === 0 ? (
                          <th key={k} scope="row">
                            <Runs runs={cell} />
                          </th>
                        ) : (
                          <td key={k}>
                            <Runs runs={cell} />
                          </td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return (
          <p key={i}>
            {b.lines.map((line, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                <Runs runs={line} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function VersionLine({ v }: { v: PolicyVersion }) {
  return (
    <>
      Version {v.version} · effective {fmtPolicyDate(v.effectiveOn)}
    </>
  );
}

/** The other policies, for moving between them. */
function RelatedPolicies({ current }: { current?: PolicyDefinition }) {
  return (
    <nav aria-labelledby="related-title" className={styles.related}>
      <h2 id="related-title" className={styles.sectionTitle}>
        {current ? 'Other Ceempod policies' : 'Policies'}
      </h2>
      <ul>
        {POLICY_LIST.filter((p) => p.id !== current?.id).map((p) => (
          <li key={p.id}>
            <Link href={policyHref(p)}>{p.title}</Link>
          </li>
        ))}
        <li>
          <Link href="/legal">All policies</Link>
        </li>
      </ul>
    </nav>
  );
}

/** /legal: the policy centre. */
export function PolicyCentre({ now = new Date() }: { now?: Date }) {
  const anyPublished = POLICY_LIST.some((p) => currentVersion(p, now) || upcomingVersion(p, now));
  return (
    <article className={styles.page} aria-labelledby="legal-title">
      <header className={styles.head}>
        <h1 id="legal-title" className={styles.title}>
          Ceempod policies
        </h1>
        <p className={styles.lead}>
          The policies that apply when you use Ceempod. Each one shows its version and the date it
          takes effect.
        </p>
        {!anyPublished && (
          <p className={styles.notice} role="status" data-policy-status="unpublished">
            <AppIcon name="info" size={18} />
            <span>
              The approved policy texts have not been published here yet. Until they are, these
              pages do not describe how Ceempod works.
            </span>
          </p>
        )}
      </header>
      <ul className={styles.cards}>
        {POLICY_LIST.map((p) => {
          const v = currentVersion(p, now);
          const next = upcomingVersion(p, now);
          return (
            <li key={p.id}>
              <Link href={policyHref(p)} className={styles.card} data-policy={p.id}>
                <span>
                  <span className={styles.cardTitle}>{p.title}</span>
                  <span className={styles.muted}>
                    {v ? (
                      <VersionLine v={v} />
                    ) : next ? (
                      <>Takes effect {fmtPolicyDate(next.effectiveOn)}</>
                    ) : (
                      'Not yet published'
                    )}
                  </span>
                </span>
                <AppIcon name="chevronRight" size={18} />
              </Link>
            </li>
          );
        })}
      </ul>
    </article>
  );
}

/** One policy, in its current, upcoming or an older version; or the honest "not yet published" state. */
export function PolicyPage({
  policy,
  version,
  now = new Date(),
}: {
  policy: PolicyDefinition;
  /** A specific version asked for (?version=), already validated; otherwise the current one. */
  version?: PolicyVersion | null;
  now?: Date;
}) {
  const current = currentVersion(policy, now);
  const upcoming = upcomingVersion(policy, now);
  const shown = version ?? current ?? upcoming;
  const source = shown ? POLICY_CONTENT[shown.contentKey] : undefined;
  const others = visibleVersions(policy).filter((v) => v !== shown);
  return (
    <article className={styles.page} aria-labelledby="policy-title">
      <header className={styles.head}>
        <p className={styles.kicker}>
          <Link href="/legal">Ceempod policies</Link>
        </p>
        <h1 id="policy-title" className={styles.title}>
          {policy.title}
        </h1>
        {shown && source ? (
          <>
            <dl className={styles.meta} data-policy-version={shown.version}>
              <div>
                <dt>Version</dt>
                <dd>{shown.version}</dd>
              </div>
              <div>
                <dt>Last updated</dt>
                <dd>{fmtPolicyDate(shown.publishedOn)}</dd>
              </div>
              <div>
                <dt>Effective</dt>
                <dd>{fmtPolicyDate(shown.effectiveOn)}</dd>
              </div>
              <div>
                <dt>Next review</dt>
                <dd>By {fmtPolicyDate(nextReviewDue(shown))}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  {shown === current ? (
                    <StatusChip tone="success" icon={null}>
                      In effect
                    </StatusChip>
                  ) : shown.status === 'superseded' ? (
                    <StatusChip tone="neutral" icon={null}>
                      Replaced
                    </StatusChip>
                  ) : (
                    <StatusChip tone="info" icon={null}>
                      Not yet in effect
                    </StatusChip>
                  )}
                </dd>
              </div>
            </dl>
            {shown !== current && current && (
              <p className={styles.notice} role="status">
                <AppIcon name="info" size={18} />
                <span>
                  This is not the version in effect.{' '}
                  <Link href={policyHref(policy)}>
                    Read the current version ({current.version})
                  </Link>
                  .
                </span>
              </p>
            )}
            {shown === current && upcoming && (
              <p className={styles.notice} role="status">
                <AppIcon name="info" size={18} />
                <span>
                  A new version takes effect on {fmtPolicyDate(upcoming.effectiveOn)}.{' '}
                  <Link href={policyHref(policy, upcoming.version)}>
                    Read version {upcoming.version}
                  </Link>
                  .
                </span>
              </p>
            )}
            <p className={styles.changes}>
              <strong>What changed:</strong> {shown.materialChanges}
            </p>
          </>
        ) : (
          <p className={styles.notice} role="status" data-policy-status="unpublished">
            <AppIcon name="info" size={18} />
            <span>
              Not yet published. This policy has not been published on Ceempod yet. Until it is
              published here, this page does not describe how Ceempod works.
            </span>
          </p>
        )}
      </header>
      {shown && source && <PolicyDocument source={source} />}
      {others.length > 0 && (
        <section aria-labelledby="versions-title" className={styles.related}>
          <h2 id="versions-title" className={styles.sectionTitle}>
            Other versions
          </h2>
          <ul>
            {others.map((v) => (
              <li key={v.version}>
                <Link href={policyHref(policy, v.version)}>
                  <VersionLine v={v} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <RelatedPolicies current={policy} />
    </article>
  );
}

/** /settings/legal: the policies that apply to the member's account (L1). Acceptance records arrive with L2. */
/** One policy's line in the member's own declaration history (L2). */
function DeclarationLine({
  policyId,
  history,
}: {
  policyId: string;
  history: readonly DeclarationRecord[] | null;
}) {
  if (!DECLARATIONS.some((d) => d.policy === policyId))
    return <p className={styles.muted}>No declaration is asked for this policy.</p>;
  if (history === null)
    return <p className={styles.muted}>Your declaration: could not be checked just now.</p>;
  const mine = history.filter((h) => h.policy === policyId);
  if (mine.length === 0)
    return <p className={styles.muted}>Your declaration: none recorded yet.</p>;
  return (
    <p className={styles.muted} data-declaration-record>
      {mine
        .map(
          (h) =>
            `You ${h.kind === 'acknowledged' ? 'acknowledged' : 'agreed to'} version ${h.version} on ${fmtPolicyDate(h.recordedAt.slice(0, 10))}${h.source === 'reacceptance' ? ' (renewed)' : ''}.`,
        )
        .join(' ')}
    </p>
  );
}

export function SettingsLegal({
  now = new Date(),
  history = null,
}: {
  now?: Date;
  /** The member's own declaration records (L2); null when they could not be read. */
  history?: readonly DeclarationRecord[] | null;
}) {
  return (
    <div className={styles.settings}>
      <header className={styles.head}>
        <h1 className={styles.title}>Legal</h1>
        <p className={styles.lead}>
          The policies that apply to your Ceempod account, their versions and when they take effect.
        </p>
        <p className={styles.notice} data-backend-notice>
          <AppIcon name="info" size={18} />
          <span>
            Your declarations for the Terms of Service, the Privacy Policy and the Age and
            Eligibility Policy are recorded on your account, with the version and the time, when you
            make them. Nothing can be recorded while those policies are not published.
          </span>
        </p>
      </header>
      <ul className={styles.rows}>
        {POLICY_LIST.map((p) => {
          const v = currentVersion(p, now);
          const next = upcomingVersion(p, now);
          const older = visibleVersions(p).filter((x) => x !== v && x !== next);
          return (
            <li key={p.id} className={styles.row} data-policy={p.id}>
              <div className={styles.rowHead}>
                <h2 className={styles.rowTitle}>
                  <Link href={policyHref(p)}>{p.title}</Link>
                </h2>
                {v ? (
                  <StatusChip tone="success" icon={null}>
                    Version {v.version}
                  </StatusChip>
                ) : (
                  <StatusChip tone="neutral" icon={null}>
                    Not yet published
                  </StatusChip>
                )}
              </div>
              {v ? (
                <p className={styles.muted}>
                  Effective {fmtPolicyDate(v.effectiveOn)}. What changed: {v.materialChanges}
                </p>
              ) : (
                <p className={styles.muted}>The approved text has not been published yet.</p>
              )}
              {next && (
                <p className={styles.muted}>
                  Version {next.version} takes effect {fmtPolicyDate(next.effectiveOn)}
                  {next.memberActionRequired ? ' and will ask you to act.' : '.'} What changes:{' '}
                  {next.materialChanges} <Link href={policyHref(p, next.version)}>Read it</Link>
                </p>
              )}
              <DeclarationLine policyId={p.id} history={history} />
              {older.length > 0 && (
                <p className={styles.muted}>
                  Previous versions:{' '}
                  {older.map((o, i) => (
                    <Fragment key={o.version}>
                      {i > 0 && ', '}
                      <Link href={policyHref(p, o.version)}>{o.version}</Link>
                    </Fragment>
                  ))}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <p>
        <Link href="/legal">All Ceempod policies</Link>
      </p>
    </div>
  );
}
