/**
 * The sign-up declarations (L2; Legal, Privacy and Community Compliance spec §5). Pure: no network, no database.
 *
 * Three declarations, each tied to one policy and kept distinct (never one generic "I agree"):
 *   age_18_plus              the Age and Eligibility Policy
 *   terms_agreement          the Terms of Service (agreement)
 *   privacy_acknowledgement  the Privacy Policy (acknowledgement: recorded separately, not consent to every use)
 *
 * They are open only when all three policies have a version in force (`openDeclarations`). Until then sign-up is
 * closed (fail closed). The server validates every submission (`readDeclarations`): each box ticked, and each version
 * the one shown, which must still be the version in force. The database checks it all again
 * (record_policy_declarations) and records the declarations once the email address is confirmed.
 */
// Explicit .ts extension: the unit tests run this module directly with Node's type stripping.
import { DECLARATIONS, type DeclarationField, type DeclarationPolicy } from './declaration-text.ts';
import { POLICIES, currentVersion, policyHref } from './policies.ts';

export { DECLARATIONS, SIGN_UP_CLOSED } from './declaration-text.ts';
export type { DeclarationField, DeclarationPolicy } from './declaration-text.ts';

/** One declaration as a page shows it: its wording, the policy, the version in force and a link to that version. */
export interface DeclarationItem {
  field: DeclarationField;
  versionField: string;
  policy: DeclarationPolicy;
  label: string;
  title: string;
  href: string;
  version: string;
}

/** The declarations to show now, or null when they are not open (a required policy is not in force): sign-up closed. */
export function openDeclarations(now: Date = new Date()): DeclarationItem[] | null {
  const items: DeclarationItem[] = [];
  for (const d of DECLARATIONS) {
    const p = POLICIES[d.policy];
    const v = currentVersion(p, now);
    if (!v) return null;
    items.push({
      field: d.field,
      versionField: d.versionField,
      policy: d.policy,
      label: d.label,
      title: p.title,
      href: policyHref(p, v.version),
      version: v.version,
    });
  }
  return items;
}

export type DeclarationErrors = Partial<Record<DeclarationField | 'versions', string>>;
export type DeclaredVersions = Record<DeclarationPolicy, string>;

const STALE =
  'A policy changed while this page was open. Read the current version and tick the boxes again.';

/** Checks a submitted form against the declarations in force. Every box must say "yes"; every version must match. */
export function readDeclarations(
  form: { get(name: string): unknown },
  items: readonly DeclarationItem[],
): { ok: true; versions: DeclaredVersions } | { ok: false; errors: DeclarationErrors } {
  const errors: DeclarationErrors = {};
  const versions = {} as DeclaredVersions;
  for (const item of items) {
    const d = DECLARATIONS.find((x) => x.field === item.field)!;
    if (form.get(item.field) !== 'yes') errors[item.field] = d.missing;
    if (form.get(item.versionField) !== item.version) errors.versions = STALE;
    versions[item.policy] = item.version;
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, versions };
}

/** What the member's policy status says must be declared now (from get_my_policy_status). Unreadable: null. */
export function parsePolicyStatus(
  data: unknown,
): { open: boolean; pending: DeclarationPolicy[]; history: DeclarationRecord[] } | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (typeof d.open !== 'boolean' || !Array.isArray(d.pending) || !Array.isArray(d.history))
    return null;
  const known = new Set<string>(DECLARATIONS.map((x) => x.policy));
  const pending = d.pending.filter(
    (p): p is DeclarationPolicy => typeof p === 'string' && known.has(p),
  );
  if (pending.length !== d.pending.length) return null;
  const history: DeclarationRecord[] = [];
  for (const h of d.history) {
    const r = parseRecord(h);
    if (!r) return null;
    history.push(r);
  }
  return { open: d.open, pending, history };
}

export interface DeclarationRecord {
  policy: DeclarationPolicy;
  version: string;
  kind: 'accepted' | 'acknowledged';
  source: 'signup' | 'reacceptance';
  recordedAt: string;
}

function parseRecord(v: unknown): DeclarationRecord | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  const policy = DECLARATIONS.find((d) => d.policy === r.policy_id)?.policy;
  if (!policy || typeof r.version !== 'string' || !/^\d+\.\d+$/.test(r.version)) return null;
  if (r.kind !== 'accepted' && r.kind !== 'acknowledged') return null;
  if (r.source !== 'signup' && r.source !== 'reacceptance') return null;
  if (typeof r.recorded_at !== 'string' || Number.isNaN(new Date(r.recorded_at).getTime()))
    return null;
  return { policy, version: r.version, kind: r.kind, source: r.source, recordedAt: r.recorded_at };
}
