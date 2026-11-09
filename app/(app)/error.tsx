'use client';

import { AppErrorView } from '@/features/states/AppStates';

/** Error boundary for every page in the app shell (UI-1E). Never shows raw error details. */
export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <AppErrorView reset={reset} />;
}
