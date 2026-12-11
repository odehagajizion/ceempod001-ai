// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.
import { HOURS_OPTIONS, INTEREST_OPTIONS, SKILL_OPTIONS, type Option } from './onboarding.ts';
import { WEEKLY_TIME, parseCard, type PodCard } from './pod.ts';

/**
 * E3b: Pod suggestions, rules v1 (E3 Pod Engine spec v1, approved 25 November 2026). Pure.
 *
 * The database computes everything (get_my_pod_suggestions) from rows the member shares with ALL MEMBERS only; this
 * module reads its JSON defensively and words the reasons. The member and the Founder see the SAME words, built from the
 * same stored factors. Each factor is Fits, Partly or We do not know; a known "does not fit" ('none') is never shown as a
 * label. No overall label, no score, no ranking words. Levels only ever appear in the explanation (PE-13).
 */

export type Result = 'fits' | 'partly' | 'unknown' | 'none';
export const RESULT_LABELS: Record<Exclude<Result, 'none'>, string> = { fits: 'Fits', partly: 'Partly', unknown: 'We do not know' };

export interface Factors {
  learn: { result: Result; skills: string[] };
  contribute: { result: Result; skills: string[] };
  complementary: { result: Result; pair: { contribute: string; learn: string } | null };
  development: { result: 'explain' | 'unknown'; modes: string[]; levels: { skill: string; self: string | null; reviewed: string | null }[] };
  interests: { result: Result; common: string[] };
  commitment: { result: Result; hours: string | null; weeklyTime: string | null };
}
export interface Suggestion {
  pod: PodCard & { interests: string[] };
  rulesVersion: string;
  factors: Factors;
}
export type Blocked = '' | 'not_live' | 'no_consent' | 'setup' | 'limits';

const SKILLS = new Set(SKILL_OPTIONS.map((o) => o.value));
const INTERESTS = new Set(INTEREST_OPTIONS.map((o) => o.value));
const LEVELS = new Set(['exploring', 'practising', 'demonstrated']);
const MODES = new Set(['same_skill', 'supported_learning', 'cross_skill']);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const result = (v: unknown): Result => (v === 'fits' || v === 'partly' || v === 'none' ? v : 'unknown');
const list = (v: unknown, ok: Set<string>) =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && ok.has(x)))] : [];
const oneOf = (v: unknown, ok: Set<string>) => (typeof v === 'string' && ok.has(v) ? v : null);

/** Stored or returned factors (untrusted JSON). Unknown values become "we do not know", never a fit. */
export function parseFactors(raw: unknown): Factors {
  const f = obj(raw);
  const learn = obj(f.learn);
  const contribute = obj(f.contribute);
  const comp = obj(f.complementary);
  const pair = obj(comp.pair);
  const dev = obj(f.development);
  const interests = obj(f.interests);
  const commit = obj(f.commitment);
  const pairOk = oneOf(pair.contribute, SKILLS) && oneOf(pair.learn, SKILLS);
  return {
    learn: { result: result(learn.result), skills: list(learn.skills, SKILLS) },
    contribute: { result: result(contribute.result), skills: list(contribute.skills, SKILLS) },
    complementary: {
      result: result(comp.result),
      pair: pairOk ? { contribute: pair.contribute as string, learn: pair.learn as string } : null,
    },
    development: {
      result: dev.result === 'explain' ? 'explain' : 'unknown',
      modes: list(dev.modes, MODES),
      levels: (Array.isArray(dev.levels) ? dev.levels : []).map(obj).flatMap((l) =>
        oneOf(l.skill, SKILLS) ? [{ skill: l.skill as string, self: oneOf(l.self, LEVELS), reviewed: oneOf(l.reviewed, LEVELS) }] : [],
      ),
    },
    interests: { result: result(interests.result), common: list(interests.common, INTERESTS) },
    commitment: {
      result: result(commit.result),
      hours: oneOf(commit.hours, new Set(HOURS_OPTIONS.map((o) => o.value))),
      weeklyTime: oneOf(commit.weekly_time, new Set(WEEKLY_TIME.map((o) => o.value))),
    },
  };
}

/** get_my_pod_suggestions() JSON. Anything unreadable gives no suggestions (never a guessed one). */
export function parseSuggestions(raw: unknown): { live: boolean; blocked: Blocked; suggestions: Suggestion[] } {
  const o = obj(raw);
  const blocked = (['not_live', 'no_consent', 'setup', 'limits'] as const).find((b) => b === o.blocked) ?? '';
  const suggestions = (Array.isArray(o.suggestions) ? o.suggestions : []).map(obj).flatMap((s) => {
    const card = parseCard(s.pod);
    if (!card || typeof s.rules_version !== 'string') return [];
    return [{ pod: { ...card, interests: list(obj(s.pod).interests, INTERESTS) }, rulesVersion: s.rules_version.slice(0, 16), factors: parseFactors(s.factors) }];
  });
  return { live: o.live === true, blocked: blocked as Blocked, suggestions: suggestions.slice(0, 3) };
}

const name = (opts: readonly Option[], v: string) => opts.find((o) => o.value === v)?.label ?? v;
const skills = (v: string[]) => v.map((s) => name(SKILL_OPTIONS, s)).join(' and ');
const LEVEL = { exploring: 'Exploring', practising: 'Practising', demonstrated: 'Demonstrated' } as Record<string, string>;
const MODE_TEXT: Record<string, string> = {
  same_skill: 'same-skill collaboration',
  // F-2 (decided 5 Dec 2026): the engine never reads other members' levels, so it never says they are more experienced.
  supported_learning: 'learning with others in this Pod',
  cross_skill: 'cross-skill collaboration',
};

export interface Reason {
  factor: keyof Factors;
  label: string;
  text: string;
}

/** The reasons to show, in a fixed order. "None" results are left out; "we do not know" says which row to share. */
export function reasons(f: Factors): Reason[] {
  const out: Reason[] = [];
  const add = (factor: keyof Factors, r: Result, text: string) => {
    if (r !== 'none') out.push({ factor, label: RESULT_LABELS[r], text });
  };
  const shareSkills = 'Share your Skills row with all members if you want your skills used.';
  const one = (n: number) => (n === 1 ? 'a focus skill' : 'focus skills');
  add('learn', f.learn.result, f.learn.result === 'unknown' ? shareSkills : `You want to learn ${skills(f.learn.skills)}, ${one(f.learn.skills.length)} of this Pod.`);
  add('contribute', f.contribute.result, f.contribute.result === 'unknown' ? shareSkills
    : `You can contribute ${skills(f.contribute.skills)}, ${one(f.contribute.skills.length)} of this Pod.`);
  if (f.complementary.result !== 'unknown')
    add('complementary', f.complementary.result, f.complementary.pair
      ? `You can contribute ${skills([f.complementary.pair.contribute])} and want to learn ${skills([f.complementary.pair.learn])}: this Pod lists both.`
      : 'This Pod lists a skill you want to learn or can contribute, but not one of each.');
  add('interests', f.interests.result, f.interests.result === 'unknown'
    ? 'We do not know whether you share an interest: one of you has none shared or listed.'
    : `You share an interest: ${f.interests.common.map((i) => name(INTEREST_OPTIONS, i)).join(', ')}.`);
  add('commitment', f.commitment.result, f.commitment.result === 'unknown'
    ? 'Share your Availability row with all members if you want your time compared.'
    : `You have ${name(HOURS_OPTIONS, f.commitment.hours ?? '').toLowerCase()}; this Pod expects ${name(WEEKLY_TIME, f.commitment.weeklyTime ?? '').toLowerCase()}.`);
  return out;
}

/** The skill-development explanation: modes and levels, never a fit or an order (PE-13). '' when nothing is shared. */
export function development(f: Factors): string {
  if (f.development.result !== 'explain') return '';
  const modes = f.development.modes.map((m) => MODE_TEXT[m]).filter(Boolean);
  const levels = f.development.levels.flatMap((l) => {
    const parts = [l.self ? `self-assessed ${LEVEL[l.self]}` : '', l.reviewed ? `reviewed ${LEVEL[l.reviewed]}` : ''].filter(Boolean);
    return parts.length ? [`${name(SKILL_OPTIONS, l.skill)}: ${parts.join(', ')}`] : [];
  });
  return [
    modes.length ? `A chance for ${modes.join(', ')}.` : '',
    levels.length ? `Your levels (${levels.join('; ')}) are shown for context only: every level is welcome.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

export const BLOCKED_TEXT: Record<Exclude<Blocked, '' | 'not_live'>, string> = {
  no_consent: 'Pod suggestions are off. You can turn them on in your privacy settings.',
  setup: 'Finish setting up your account, including any policy declarations due, to get suggestions.',
  limits: 'You are at the pilot limit (2 Pods, or 3 requests waiting), so no Pods are suggested for now.',
};
export const HIDE_REASONS: readonly Option[] = [
  { value: 'time', label: 'The time does not fit' },
  { value: 'goal', label: 'Not my goal' },
  { value: 'team_size', label: 'Team size' },
  { value: 'other', label: 'Something else' },
];

/** get_pod_suggested_requests() JSON: request id → factors. Anything unreadable is left out. */
export function parseSuggestedRequests(raw: unknown): Record<string, Factors> {
  const o = obj(raw);
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return Object.fromEntries(Object.entries(o).filter(([k]) => UUID.test(k)).map(([k, v]) => [k, parseFactors(obj(v).factors)]));
}
