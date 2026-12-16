import type { Metadata } from 'next';
import { ErrorState } from '@/components/ui/Display';
import { CancelClosure, CloseAccountForm } from '@/features/account/ClosureParts';
import { turnstileSiteKey } from '@/lib/auth/config';
import { CLOSURE_SUMMARY, openItemLines, parseMyClosure } from '@/lib/closure';
import { formatInZone } from '@/lib/onboarding';
import { ROUTES } from '@/lib/routes';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: ROUTES.closeAccount.title };

/**
 * /settings/close-account (L3a; L3-2 to L3-7): what closing does, then the request (password re-checked; MFA when the
 * member has an authenticator app), or, while closing, the date and Cancel closure. The database is the authority.
 */
export default async function Page() {
  const viewer = await requireViewer('/settings/close-account');
  const supabase = await createAuthClient();
  const res = supabase ? await supabase.rpc('get_my_closure') : null;
  const closure = res && !res.error ? parseMyClosure(res.data) : null;
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Close your account</h1>
      </header>
      {!closure ? (
        <ErrorState title="This could not be loaded">
          <p>Nothing has changed. Try again shortly.</p>
        </ErrorState>
      ) : closure.closing ? (
        <section className={styles.panel} aria-labelledby="closing-title" data-closing>
          <h2 id="closing-title" className={styles.panelTitle}>
            Your account is closing
          </h2>
          <p>
            It closes after {formatInZone(closure.closeAfter, viewer.timeZone, 'date')}, when a Guild lead carries it out.
            Until then it is hidden and you cannot make changes. You can cancel now.
          </p>
          <CancelClosure />
        </section>
      ) : (
        <>
          <section className={styles.panel} aria-labelledby="what-title" data-closure-summary>
            <h2 id="what-title" className={styles.panelTitle}>
              What happens
            </h2>
            <p className={styles.rowTitle}>Erased</p>
            <ul className={styles.bullets}>
              {CLOSURE_SUMMARY.erased.map((t) => <li key={t}>{t}</li>)}
            </ul>
            <p className={styles.rowTitle}>Kept for other members</p>
            <ul className={styles.bullets}>
              {CLOSURE_SUMMARY.kept.map((t) => <li key={t}>{t}</li>)}
            </ul>
            <p className={styles.rowTitle}>Not removed automatically</p>
            <p>{CLOSURE_SUMMARY.notAutomatic}</p>
            <p className={styles.rowTitle}>When</p>
            <p>{CLOSURE_SUMMARY.timing}</p>
            {openItemLines(closure.openItems).length > 0 && (
              <>
                <p className={styles.rowTitle}>Things you are responsible for now</p>
                <ul className={styles.bullets} data-open-items>
                  {openItemLines(closure.openItems).map((t) => <li key={t}>{t}</li>)}
                </ul>
              </>
            )}
            <p className={styles.muted}>Before you close, you may want to download your data (coming next).</p>
          </section>
          <section className={styles.panel} aria-labelledby="close-title">
            <h2 id="close-title" className={styles.panelTitle}>
              Close your account
            </h2>
            <CloseAccountForm mfaRequired={closure.mfaRequired} captchaSiteKey={turnstileSiteKey()} />
          </section>
        </>
      )}
    </div>
  );
}
