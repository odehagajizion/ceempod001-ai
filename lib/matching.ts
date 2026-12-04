/**
 * Consent for Pod suggestions (batch E3a; E3 Pod Engine spec v1, approved 25 Nov 2026: PE-3, PE-4, PE-14, PE-16). Pure.
 *
 * The database is the authority (migration 20261206120000): consent is off by default, every change is audited, and
 * nothing reads it until the engine (E3b) exists and the founder switches it on (E3c). Decision R-19 still stands, so
 * the screens say plainly that Ceempod is not making suggestions yet. The wording is the approved copy in spec §5.
 */

export interface MatchingConsent {
  on: boolean;
  /** When the member last changed it; empty when they never have. */
  changedAt: string;
  /** Whether Ceempod is making suggestions at all (the master switch, PE-14). */
  live: boolean;
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** Untrusted JSON from get_my_matching_consent(). Anything unexpected reads as off and not live. */
export function parseConsent(raw: unknown): MatchingConsent {
  const o = obj(raw);
  const at = typeof o.changed_at === 'string' && !Number.isNaN(new Date(o.changed_at).getTime()) ? o.changed_at.slice(0, 64) : '';
  return { on: o.on === true, changedAt: at, live: o.suggestions_live === true };
}

/** Spec §5, member setting. */
export const CONSENT_COPY = {
  title: 'Pod suggestions',
  body:
    'Let Ceempod suggest Pods that may suit you, using only the parts of your profile you share with all members. ' +
    'Off unless you turn it on. You can turn it off at any time; we then stop using your profile for suggestions and ' +
    'delete your saved suggestions.',
  notLive: 'Ceempod is not suggesting Pods yet. Your choice is saved and used only once suggestions start.',
  confirm: 'Turn on Pod suggestions? Only what you share with all members is used, and the Founder still decides who joins.',
} as const;

/** Spec §5, Pod setting. */
export const POD_SETTING_COPY = {
  label: 'Open to suggested members',
  body: 'Ceempod may suggest this Pod to members who opted in. You still decide every request.',
  notLive: 'Ceempod is not suggesting Pods yet. Your choice is saved for when it starts.',
} as const;

export const statusLabel = (on: boolean) => (on ? 'On' : 'Off');
