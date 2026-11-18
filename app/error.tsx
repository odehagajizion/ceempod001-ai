'use client';

import { AppErrorView } from '@/features/states/AppStates';

/** Error boundary outside the app shell (sign-in, onboarding, landing). Never shows raw error details. */
export default function RootError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main
      id="main"
      style={{ padding: 'var(--cp-space-6) var(--cp-space-4)', maxWidth: 720, margin: '0 auto' }}
    >
      <AppErrorView reset={reset} home="/" />
    </main>
  );
}
