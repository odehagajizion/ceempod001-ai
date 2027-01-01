import { signUpAnnounced } from '@/lib/legal/sign-up';

/** Shown next to the join buttons while the app keeps sign-up closed. It follows the policies and the payments lock. */
export function RegistrationNote() {
  if (signUpAnnounced()) return null;
  return <p className="note" data-registration-note>Registration is not open yet. You can look at how joining works now, and create an account when we launch.</p>;
}
