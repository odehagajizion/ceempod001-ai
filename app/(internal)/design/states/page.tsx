'use client';

import { AppErrorView, AppLoading, SessionExpiredNotice } from '@/features/states/AppStates';
import styles from '@/features/design-system/design.module.css';

/**
 * Internal preview of the app-wide interface states (UI-1E): loading, error with retry, and the
 * session-ended notice. They normally appear only while a page loads or fails. Not linked; noindex.
 */
export default function StatesPreviewPage() {
  return (
    <main id="main" className={styles.page}>
      <h1>Interface states</h1>
      <section aria-labelledby="st-loading">
        <h2 id="st-loading">Loading</h2>
        <AppLoading />
      </section>
      <section aria-labelledby="st-error">
        <h2 id="st-error">Error, with retry</h2>
        <AppErrorView reset={() => {}} />
      </section>
      <section aria-labelledby="st-expired">
        <h2 id="st-expired">Session ended (sign-in)</h2>
        <SessionExpiredNotice />
      </section>
    </main>
  );
}
