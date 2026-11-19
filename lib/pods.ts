import type { Viewer } from './viewer';
// Explicit .ts extension: the unit tests run this module directly with Node's type stripping.
import { INTEREST_OPTIONS, type Option } from './legacy-setup.ts';

/**
 * Pods (UI-1B): discovery, formation and the Pod workspace. Pure apart from the async loaders.
 *
 * A Pod is a small team (3 to 6 people) that learns and builds together on one shared project.
 * There is no data source yet: accounts are batch C1, the database (B1) is blocked until Docker is
 * available, and the Pod Engine (matching) is batches E2-E3. The loaders therefore never return Pods,
 * members or activity today, and nothing here may invent them. The screens handle every state.
 */

/* ------------------------------------------------------------------ shared options */

export const AREA_OPTIONS: readonly Option[] = INTEREST_OPTIONS;

export const WEEKLY_TIME_OPTIONS: readonly Option[] = [
  { value: 'lt3', label: 'Under 3 hours a week' },
  { value: '3-6', label: '3 to 6 hours a week' },
  { value: '6-10', label: '6 to 10 hours a week' },
  { value: 'gt10', label: 'Over 10 hours a week' },
];

export const RHYTHM_OPTIONS: readonly Option[] = [
  {
    value: 'async',
    label: 'Mostly in our own time',
    hint: 'Updates and reviews in writing; few meetings.',
  },
  {
    value: 'weekly',
    label: 'A weekly check-in',
    hint: 'One short call a week plus written updates.',
  },
  { value: 'live', label: 'Working together live', hint: 'Regular sessions at agreed times.' },
];

/** How a member takes part (a description, not an account type). Empty means not stated. */
export const PARTICIPATION_LABELS: Readonly<Record<string, string>> = {
  learner: 'Learner',
  builder: 'Builder',
  both: 'Learner and builder',
};

export const MIN_POD_SIZE = 3;
export const MAX_POD_SIZE = 6;

/** Responsibilities a Pod can need. Members can hold more than one; every Pod needs a coordinator. */
export const RESPONSIBILITIES: readonly (Option & { required?: boolean })[] = [
  {
    value: 'coordinator',
    label: 'Coordinator',
    hint: 'Keeps the plan, runs check-ins and unblocks people.',
    required: true,
  },
  { value: 'builder', label: 'Builder', hint: 'Makes the core of the project.' },
  {
    value: 'designer',
    label: 'Designer',
    hint: 'Shapes how the project looks and works for its users.',
  },
  {
    value: 'researcher',
    label: 'Researcher',
    hint: 'Finds out what users need and what already exists.',
  },
  {
    value: 'reviewer',
    label: 'Quality reviewer',
    hint: 'Checks work against the goals before it is shared.',
  },
  { value: 'communicator', label: 'Communicator', hint: 'Writes updates and presents the work.' },
];

const set = (o: readonly Option[]) => new Set(o.map((x) => x.value));
const AREAS = set(AREA_OPTIONS);
const TIMES = set(WEEKLY_TIME_OPTIONS);
const RHYTHMS = set(RHYTHM_OPTIONS);
const ROLES = set(RESPONSIBILITIES);
export const labelOf = (o: readonly Option[], v: string) =>
  o.find((x) => x.value === v)?.label ?? v;

/* ------------------------------------------------------------------ data contract */

export interface PodListing {
  id: string;
  name: string;
  purpose: string;
  areas: string[];
  weeklyTime: string;
  rhythm: string;
  memberCount: number;
  size: number;
}

export interface PodMember {
  id: string;
  name: string;
  /** Learner / Builder / Both: a description of how they take part, not a separate account type. */
  participation: string;
  responsibilities: string[];
  /** True for the signed-in viewer. */
  isYou?: boolean;
}

export interface Pod {
  id: string;
  name: string;
  purpose: string;
  areas: string[];
  weeklyTime: string;
  rhythm: string;
  size: number;
  /** Responsibilities this Pod decided it needs. */
  needs: string[];
  members: PodMember[];
  /** The Pod's current project, if one has been chosen (UI-1C). */
  project?: { id: string; name: string; stage: string };
}

export type Loaded<T> =
  | { kind: 'signed-out' }
  | { kind: 'not-connected' }
  | { kind: 'not-found' }
  | { kind: 'ready'; data: T };

/** Open Pods for Discover. No data source yet: never returns listings. */
export async function getOpenPods(viewer: Viewer): Promise<Loaded<PodListing[]>> {
  void viewer;
  return { kind: 'not-connected' };
}

/** The viewer's Pods. Signed-out viewers have none to show. */
export async function getMyPods(viewer: Viewer): Promise<Loaded<Pod[]>> {
  if (!viewer.signedIn) return { kind: 'signed-out' };
  return { kind: 'not-connected' };
}

const POD_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** One Pod workspace. Malformed ids are not-found; members only, once data exists. */
export async function getPod(viewer: Viewer, id: string): Promise<Loaded<Pod>> {
  if (!POD_ID.test(id)) return { kind: 'not-found' };
  if (!viewer.signedIn) return { kind: 'signed-out' };
  return { kind: 'not-connected' };
}

/* ------------------------------------------------------------------ discovery filters */

export interface DiscoverFilters {
  area: string;
  weeklyTime: string;
  openOnly: boolean;
  query: string;
}

export const NO_FILTERS: DiscoverFilters = { area: '', weeklyTime: '', openOnly: false, query: '' };

export function openSeats(p: Pick<PodListing, 'size' | 'memberCount'>): number {
  return Math.max(0, p.size - p.memberCount);
}

/** Filters listings; unknown filter values are ignored rather than hiding everything. */
export function filterPods(listings: readonly PodListing[], f: DiscoverFilters): PodListing[] {
  const q = f.query.trim().toLowerCase();
  return listings.filter(
    (p) =>
      (!AREAS.has(f.area) || p.areas.includes(f.area)) &&
      (!TIMES.has(f.weeklyTime) || p.weeklyTime === f.weeklyTime) &&
      (!f.openOnly || openSeats(p) > 0) &&
      (q === '' || p.name.toLowerCase().includes(q) || p.purpose.toLowerCase().includes(q)),
  );
}

export function activeFilterCount(f: DiscoverFilters): number {
  return [AREAS.has(f.area), TIMES.has(f.weeklyTime), f.openOnly, f.query.trim() !== ''].filter(
    Boolean,
  ).length;
}

/* ------------------------------------------------------------------ Pod formation */

export const FORMATION_STEPS = [
  { id: 'purpose', title: 'What your Pod is for' },
  { id: 'shape', title: 'How your Pod works' },
  { id: 'roles', title: 'Who your Pod needs' },
  { id: 'review', title: 'Review your Pod' },
] as const;
export type FormationStepId = (typeof FORMATION_STEPS)[number]['id'];

export interface PodDraft {
  name: string;
  purpose: string;
  areas: string[];
  size: number;
  weeklyTime: string;
  rhythm: string;
  needs: string[];
  /** The responsibilities the person starting the Pod takes on. */
  myRoles: string[];
}

export const EMPTY_POD_DRAFT: PodDraft = {
  name: '',
  purpose: '',
  areas: [],
  size: 4,
  weeklyTime: '',
  rhythm: '',
  needs: ['coordinator'],
  myRoles: [],
};

export const MAX_POD_NAME = 60;
export const MIN_PURPOSE = 20;
export const MAX_PURPOSE = 400;
export const MAX_AREAS = 3;

export type DraftErrors = Partial<Record<keyof PodDraft, string>>;

export function validateFormation(step: FormationStepId, d: PodDraft): DraftErrors {
  const e: DraftErrors = {};
  if (step === 'purpose') {
    const name = d.name.trim();
    if (name.length < 3) e.name = 'Give your Pod a name of at least 3 characters.';
    else if (name.length > MAX_POD_NAME) e.name = `Use ${MAX_POD_NAME} characters or fewer.`;
    const purpose = d.purpose.trim();
    if (purpose.length < MIN_PURPOSE)
      e.purpose = `Describe what the Pod will work on in at least ${MIN_PURPOSE} characters.`;
    else if (purpose.length > MAX_PURPOSE) e.purpose = `Use ${MAX_PURPOSE} characters or fewer.`;
    if (d.areas.length === 0 || d.areas.some((a) => !AREAS.has(a)))
      e.areas = 'Choose at least one area.';
    else if (d.areas.length > MAX_AREAS) e.areas = `Choose up to ${MAX_AREAS} areas.`;
  }
  if (step === 'shape') {
    if (!Number.isInteger(d.size) || d.size < MIN_POD_SIZE || d.size > MAX_POD_SIZE)
      e.size = `A Pod has ${MIN_POD_SIZE} to ${MAX_POD_SIZE} people.`;
    if (!TIMES.has(d.weeklyTime))
      e.weeklyTime = 'Choose how much time members should expect to give.';
    if (!RHYTHMS.has(d.rhythm)) e.rhythm = 'Choose how the Pod will work together.';
  }
  if (step === 'roles') {
    if (!d.needs.includes('coordinator') || d.needs.some((r) => !ROLES.has(r)))
      e.needs = 'Every Pod needs a coordinator.';
    else if (d.needs.length > d.size)
      e.needs = `A Pod of ${d.size} can cover up to ${d.size} responsibilities. Remove some or make the Pod bigger.`;
    if (d.myRoles.length === 0) e.myRoles = 'Choose at least one responsibility you will take on.';
    else if (d.myRoles.some((r) => !d.needs.includes(r)))
      e.myRoles = 'You can only take on responsibilities the Pod needs.';
  }
  return e;
}

export function formationComplete(d: PodDraft): boolean {
  return FORMATION_STEPS.every((s) => Object.keys(validateFormation(s.id, d)).length === 0);
}

/**
 * The workspace preview for a Pod the viewer has just described. Built only from what they entered:
 * one member (them) and the open responsibilities. It is clearly marked as not saved.
 */
export function previewPod(d: PodDraft, displayName = 'You'): Pod {
  return {
    id: 'preview',
    name: d.name.trim(),
    purpose: d.purpose.trim(),
    areas: [...d.areas],
    weeklyTime: d.weeklyTime,
    rhythm: d.rhythm,
    size: d.size,
    needs: [...d.needs],
    members: [
      {
        id: 'you',
        name: displayName,
        participation: '',
        responsibilities: [...d.myRoles],
        isYou: true,
      },
    ],
  };
}

/* ------------------------------------------------------------------ workspace model */

export interface RoleCoverage {
  role: string;
  label: string;
  holders: string[];
}

/** Which needed responsibilities are covered, and by whom; open ones have no holders. */
export function roleCoverage(p: Pod): RoleCoverage[] {
  return p.needs.map((role) => ({
    role,
    label: labelOf(RESPONSIBILITIES, role),
    holders: p.members.filter((m) => m.responsibilities.includes(role)).map((m) => m.name),
  }));
}

export function openPlaces(p: Pick<Pod, 'size' | 'members'>): number {
  return Math.max(0, p.size - p.members.length);
}
