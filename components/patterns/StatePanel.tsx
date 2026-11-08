import type { ReactNode } from 'react';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Display';
import type { AppIconName } from '@/components/ui/AppIcon';

/** The four data states every area handles (readiness plan §4: L, E, X, S). */
export type PanelState =
  | { kind: 'loading'; label?: string }
  | { kind: 'empty'; title: string; body?: ReactNode; action?: ReactNode; icon?: AppIconName }
  | { kind: 'error'; title?: string; body?: ReactNode; action?: ReactNode }
  | { kind: 'ready' };

/** Renders loading, empty and error states consistently; renders children when ready. */
export function StatePanel({ state, children, headingLevel = 2 }: { state: PanelState; children?: ReactNode; headingLevel?: 2 | 3 }) {
  switch (state.kind) {
    case 'loading':
      return <div aria-busy="true"><Skeleton label={state.label ?? 'Loading'} /></div>;
    case 'empty':
      return <EmptyState title={state.title} action={state.action} icon={state.icon} headingLevel={headingLevel}>{state.body}</EmptyState>;
    case 'error':
      return <ErrorState title={state.title} action={state.action} headingLevel={headingLevel}>{state.body}</ErrorState>;
    default:
      return <>{children}</>;
  }
}
