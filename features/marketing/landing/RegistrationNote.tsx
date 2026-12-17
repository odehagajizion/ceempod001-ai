import { openDeclarations } from '@/lib/legal/declarations';

/** Shown next to the join buttons while the app keeps sign-up closed. Same rule as /sign-up, so the two agree. */
export function RegistrationNote() {
  if (openDeclarations()) return null;
  return <p className="note" data-registration-note>Registration is not open yet. You can look at how joining works now, and create an account when we launch.</p>;
}
