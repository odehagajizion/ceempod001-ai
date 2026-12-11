// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.

/**
 * R-26b Part A: interim Pod leads (spec v1, approved 5 December 2026: IL-1 to IL-9). Pure.
 *
 * When a Pod's Founder has left Ceempod, a Guild lead can PROPOSE a current member as interim lead; it happens only if
 * that member accepts. Nobody becomes Founder. The database (20261212120000) is the authority; this module reads its JSON
 * defensively and words the Pod updates.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const list = (v: unknown) => (Array.isArray(v) ? v.map(obj) : []);
const time = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : '');

/** How a Pod is led, from its card (get_pod, list_open_pods, get_my_pods). */
export type LeadKind = 'founder' | 'interim_lead' | 'none';
export const leadKind = (v: unknown): LeadKind => (v === 'interim_lead' ? 'interim_lead' : v === 'none' ? 'none' : 'founder');
/** The words before the leader's name on a card: "Founder" or "Interim lead". */
export const leadTitle = (k: LeadKind) => (k === 'interim_lead' ? 'Interim lead' : 'Founder');
/** A member's role in a Pod, in words. */
export const roleTitle = (role: string, label: string, labelName: (v: string) => string) =>
  role === 'founder' ? 'Founder' : role === 'interim_lead' ? 'Interim lead' : labelName(label) || 'Member';

export interface FounderlessPod {
  podId: string;
  name: string;
  members: { memberId: string; name: string }[];
  requests: number;
  proposal: { name: string; expiresAt: string } | null;
}
/** list_founderless_pods() JSON (Guild lead). */
export function parseFounderless(raw: unknown): FounderlessPod[] {
  return list(raw).flatMap((p) =>
    UUID.test(str(p.pod_id, 64))
      ? [
          {
            podId: str(p.pod_id, 64),
            name: str(p.name, 60),
            members: list(p.members).flatMap((m) =>
              UUID.test(str(m.member_id, 64)) ? [{ memberId: str(m.member_id, 64), name: str(m.name, 50) || 'A Ceempod member' }] : [],
            ),
            requests: typeof p.requests === 'number' && p.requests >= 0 ? Math.floor(p.requests) : 0,
            proposal: p.proposal && typeof p.proposal === 'object'
              ? { name: str(obj(p.proposal).name, 50) || 'A Ceempod member', expiresAt: time(obj(p.proposal).expires_at) }
              : null,
          },
        ]
      : [],
  );
}

export interface LeadProposal {
  proposalId: string;
  podId: string;
  podName: string;
  note: string;
  expiresAt: string;
}
/** get_my_lead_proposals() JSON. */
export function parseProposals(raw: unknown): LeadProposal[] {
  return list(raw).flatMap((x) =>
    UUID.test(str(x.proposal_id, 64)) && UUID.test(str(x.pod_id, 64))
      ? [{ proposalId: str(x.proposal_id, 64), podId: str(x.pod_id, 64), podName: str(x.pod_name, 60), note: str(x.note, 500), expiresAt: time(x.expires_at) }]
      : [],
  );
}

export interface PodNotice {
  kind: 'lead_accepted' | 'lead_stepped_down';
  podId: string;
  podName: string;
  at: string;
}
/** get_my_pod_notices() JSON. Unknown kinds are dropped. */
export function parsePodNotices(raw: unknown): PodNotice[] {
  return list(raw).flatMap((n) =>
    (n.kind === 'lead_accepted' || n.kind === 'lead_stepped_down') && UUID.test(str(n.pod_id, 64))
      ? [{ kind: n.kind, podId: str(n.pod_id, 64), podName: str(n.pod_name, 60), at: time(n.at) }]
      : [],
  );
}
/** Fixed wording (IL-8): no names. */
export function noticeText(n: PodNotice): string {
  return n.kind === 'lead_accepted'
    ? `${n.podName} has an interim lead. They can accept new members and look after the Pod.`
    : `${n.podName} no longer has an interim lead. Members can ask the Guild for one.`;
}

export const LEAD_COPY = {
  noLead:
    'This Pod has no Founder or interim lead, so nobody can accept new members or close it. A Guild lead can ask a member to look after it for now.',
  ask: 'Ask the Guild for an interim lead',
  asked: 'You asked the Guild for an interim lead. A Guild lead will ask one of the members.',
  stepDown: 'Step down as interim lead',
  stepDownHint: 'You stay a member. The Pod will have no lead until someone else accepts.',
  proposal: 'You have been asked to lead this Pod for now',
  proposalHint:
    'As interim lead you can accept new members, change the Pod’s settings and close it when you are the only member. You cannot remove anyone, and you can step down at any time. You do not become its Founder.',
} as const;
