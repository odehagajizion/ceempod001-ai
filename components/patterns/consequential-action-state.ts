/**
 * State machine for the handoff's consequential-action pattern (§5):
 * explanation before → explicit confirmation → visible status after → history entry.
 *
 * Pure and framework-free so it can be unit-tested (tests/unit). Invalid transitions are ignored
 * (the state is returned unchanged), so a stray event can never skip the confirmation step.
 */
export type ActionPhase = 'idle' | 'confirming' | 'submitting' | 'done' | 'failed';

export interface ActionState {
  phase: ActionPhase;
  /** Visible status after success, e.g. "Notice sent". */
  status: string | null;
  /** Plain-language error after failure. */
  error: string | null;
}

export type ActionEvent =
  | { type: 'open' }
  | { type: 'cancel' }
  | { type: 'confirm' }
  | { type: 'succeed'; status: string }
  | { type: 'fail'; error: string }
  | { type: 'reset' };

export const initialActionState: ActionState = { phase: 'idle', status: null, error: null };

export function actionReducer(state: ActionState, event: ActionEvent): ActionState {
  switch (event.type) {
    case 'open':
      return state.phase === 'idle' || state.phase === 'failed' || state.phase === 'done'
        ? { phase: 'confirming', status: null, error: null }
        : state;
    case 'cancel':
      return state.phase === 'confirming' ? { ...state, phase: 'idle' } : state;
    case 'confirm':
      // The only way into 'submitting' is from an open confirmation.
      return state.phase === 'confirming' ? { ...state, phase: 'submitting' } : state;
    case 'succeed':
      return state.phase === 'submitting' ? { phase: 'done', status: event.status, error: null } : state;
    case 'fail':
      return state.phase === 'submitting' ? { phase: 'failed', status: null, error: event.error } : state;
    case 'reset':
      return state.phase === 'submitting' ? state : initialActionState;
    default:
      return state;
  }
}
