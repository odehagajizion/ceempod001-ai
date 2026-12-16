/**
 * Security events for the server log (R1). Only the kind of event and the time: never an email address, an IP
 * address, a password, a token or the auth service's own text. Sign-ins and sign-ups themselves are in Supabase's
 * Auth logs.
 */
export type AuthEvent =
  | 'rate-limited'
  | 'captcha-refused'
  | 'confirmation-switched-off'
  | 'unconfirmed-session-refused'
  | 'google-refused'
  | 'registration-refused';

export function logAuthEvent(event: AuthEvent): void {
  console.warn(JSON.stringify({ source: 'ceempod-auth', event, at: new Date().toISOString() }));
}
