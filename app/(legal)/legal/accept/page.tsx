import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AcceptForm } from '@/features/legal/AcceptForm';
import styles from '@/features/legal/legal.module.css';
import { safeNext } from '@/lib/auth/policy';
import { openDeclarations } from '@/lib/legal/declarations';
import { readMyPolicyStatus } from '@/lib/legal/declarations-data';
import { POLICIES, currentVersion } from '@/lib/legal/policies';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';

export const metadata: Metadata = {
  title: ROUTES.legalAccept.title,
  robots: { index: false, follow: false },
};

/**
 * L2: an existing member confirms the sign-up declarations: when the policies are first published, or when a new
 * version asks members to act. New members make them in onboarding's last step instead. Nothing to confirm (policies
 * not published, or nothing pending): back to where they were going.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === 'string' ? sp.next : '');
  const viewer = await requireViewer(`/legal/accept?next=${encodeURIComponent(next)}`);
  const items = openDeclarations();
  // New members make the declarations in onboarding instead. Only a KNOWN unfinished onboarding is sent back; when it
  // cannot be read, the form is offered (recording still needs the database).
  if (!items || viewer.onboardingComplete === false) redirect(next);
  const status = await readMyPolicyStatus();
  if (status && status.pending.length === 0) redirect(next);
  const changed = (status?.pending ?? []).map((id) => {
    const v = currentVersion(POLICIES[id]);
    return { id, title: POLICIES[id].title, version: v?.version, changes: v?.materialChanges };
  });
  return (
    <article className={styles.page} aria-labelledby="accept-title">
      <header className={styles.head}>
        <h1 id="accept-title" className={styles.title}>
          Confirm your declarations
        </h1>
        <p className={styles.lead}>
          Before you continue, please read the policies below and confirm each declaration. Your
          confirmation is recorded on your account with the version you read and the time.
        </p>
        {changed.length > 0 && (
          <ul className={styles.changedList} data-changed-policies>
            {changed.map((c) => (
              <li key={c.id}>
                <strong>
                  {c.title}
                  {c.version ? ` (version ${c.version})` : ''}
                </strong>
                {c.changes ? `: ${c.changes}` : ''}
              </li>
            ))}
          </ul>
        )}
        {!status && (
          <p className={styles.notice} role="status">
            Your current declarations could not be checked just now. You can still confirm them
            below.
          </p>
        )}
      </header>
      <AcceptForm items={items} next={next} />
    </article>
  );
}
