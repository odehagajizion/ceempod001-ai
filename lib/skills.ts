/**
 * C2.1: a member's own skills, per skill (docs/phase2/C2_1_SKILLS_PLAN.md). Pure: no network, no database.
 *
 * One catalogue (SKILL_CATALOGUE = private.skill_catalogue()): the 8 skills used across Ceempod (SKILL_OPTIONS, unchanged:
 * goals, evidence, reviewed levels and Pods keep exactly those) plus Product and Business. For each skill a member lists:
 *   learn       I want to learn this
 *   contribute  I can contribute this            (either or both)
 *   level       SELF-ASSESSED: Exploring, Practising or Demonstrated, or not given. Always shown as self-assessed: it
 *               is never a reviewed level (D3, evidence reviewed by someone else, is separate and unchanged).
 *   links       up to 3 https evidence links, only with a self-assessed Demonstrated, and never required.
 * The database (save_my_skills) checks all of this again and keeps every change in the history.
 */
// Explicit .ts extensions: the unit tests run these modules directly with Node's type stripping.
import { SKILL_OPTIONS, type Option } from './onboarding.ts';
import { validLink } from './profile.ts';

/** The self-assessment catalogue, in order: the 8 existing keys unchanged, then the two C2.1 adds. */
export const SKILL_CATALOGUE: readonly Option[] = [
  ...SKILL_OPTIONS,
  { value: 'product', label: 'Product management' },
  { value: 'business', label: 'Business and entrepreneurship' },
];

export const SELF_LEVELS = [
  {
    value: 'exploring',
    label: 'Exploring',
    hint: 'New to this, or learning the basics. Guidance and small tasks help.',
  },
  {
    value: 'practising',
    label: 'Practising',
    hint: 'You know the basics and are applying them, with some support or feedback.',
  },
  {
    value: 'demonstrated',
    label: 'Demonstrated',
    hint: 'You have done real work with it: projects, tasks or other experience. Links are optional.',
  },
] as const;
export type SelfLevel = (typeof SELF_LEVELS)[number]['value'];
export const MAX_SKILL_LINKS = 3;

export interface MemberSkill {
  skill: string;
  learn: boolean;
  contribute: boolean;
  level: SelfLevel | null;
  links: string[];
}

const SKILLS = new Set(SKILL_CATALOGUE.map((o) => o.value));
const LEVELS = new Set<string>(SELF_LEVELS.map((l) => l.value));
const ORDER = new Map(SKILL_CATALOGUE.map((o, i) => [o.value, i]));
const inOrder = (a: MemberSkill, b: MemberSkill) => (ORDER.get(a.skill) ?? 0) - (ORDER.get(b.skill) ?? 0);

/** A skill's label for people ("Front-end"); unknown keys are shown as they are. */
export const skillLabel = (key: string) => SKILL_CATALOGUE.find((o) => o.value === key)?.label ?? key;
export const levelLabel = (level: SelfLevel) => SELF_LEVELS.find((l) => l.value === level)!.label;

/** Untrusted JSON (the database, or a row) to member skills: unknown skills or values are dropped, never guessed. */
export function parseMemberSkills(raw: unknown): MemberSkill[] {
  if (!Array.isArray(raw)) return [];
  const out: MemberSkill[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const skill = typeof o.skill === 'string' ? o.skill : '';
    const learn = o.learn === true || o.wants_to_learn === true;
    const contribute = o.contribute === true || o.can_contribute === true;
    if (!SKILLS.has(skill) || (!learn && !contribute) || out.some((x) => x.skill === skill)) continue;
    const rawLevel = o.level ?? o.self_level;
    const level = typeof rawLevel === 'string' && LEVELS.has(rawLevel) ? (rawLevel as SelfLevel) : null;
    const links =
      level === 'demonstrated' && Array.isArray(o.links)
        ? o.links.filter((l): l is string => typeof l === 'string' && validLink(l)).slice(0, MAX_SKILL_LINKS)
        : [];
    out.push({ skill, learn, contribute, level, links });
  }
  return out.sort(inOrder);
}

export type SkillErrors = Partial<Record<string, string>>;

/** The same rules as save_my_skills, so the member hears about a problem before saving. Keyed by skill. */
export function validateMemberSkills(list: readonly MemberSkill[]): SkillErrors {
  const e: SkillErrors = {};
  const seen = new Set<string>();
  for (const s of list) {
    if (!SKILLS.has(s.skill) || seen.has(s.skill)) {
      e[s.skill] = 'Choose skills from the list, each once.';
      continue;
    }
    seen.add(s.skill);
    if (!s.learn && !s.contribute) e[s.skill] = 'Tick “I want to learn this”, “I can contribute this”, or both.';
    else if (s.level !== null && !LEVELS.has(s.level)) e[s.skill] = 'Choose a level from the list.';
    else if (s.links.length > MAX_SKILL_LINKS) e[s.skill] = `Add up to ${MAX_SKILL_LINKS} links.`;
    else if (s.links.length && s.level !== 'demonstrated')
      e[s.skill] = 'Links go with a self-assessed Demonstrated level.';
    else if (s.links.some((l) => !validLink(l))) e[s.skill] = 'Links must be full https:// addresses.';
    else if (new Set(s.links).size !== s.links.length) e[s.skill] = 'Each link can be added once.';
  }
  return e;
}

/** The JSON save_my_skills(p_skills) expects, in catalogue order. */
export function skillsPayload(list: readonly MemberSkill[]) {
  return [...list].sort(inOrder).map((s) => ({
    skill: s.skill,
    learn: s.learn,
    contribute: s.contribute,
    level: s.level,
    links: s.level === 'demonstrated' ? s.links.map((l) => l.trim()).filter(Boolean) : [],
  }));
}

/** Form field names for one skill (the editor renders these; skillsFromForm reads them). */
export const skillField = (skill: string, part: 'learn' | 'contribute' | 'level' | `link${0 | 1 | 2}`) =>
  `skill.${skill}.${part}`;

/** Reads the skill editor's fields from a submitted form. A skill with neither box ticked is not listed. */
export function skillsFromForm(form: { get(name: string): unknown }): MemberSkill[] {
  const out: MemberSkill[] = [];
  for (const { value: skill } of SKILL_CATALOGUE) {
    const learn = form.get(skillField(skill, 'learn')) === 'yes';
    const contribute = form.get(skillField(skill, 'contribute')) === 'yes';
    if (!learn && !contribute) continue;
    const raw = form.get(skillField(skill, 'level'));
    const level = typeof raw === 'string' && LEVELS.has(raw) ? (raw as SelfLevel) : null;
    const links =
      level === 'demonstrated'
        ? ([0, 1, 2] as const)
            .map((i) => form.get(skillField(skill, `link${i}`)))
            .filter((l): l is string => typeof l === 'string' && l.trim() !== '')
            .map((l) => l.trim())
        : [];
    out.push({ skill, learn, contribute, level, links });
  }
  return out;
}

/** Plain text for the profile and its preview. Self-assessed levels always say so. */
export function describeSkills(list: readonly MemberSkill[]): string {
  const part = (s: MemberSkill) =>
    `${skillLabel(s.skill)}${s.level ? ` (self-assessed: ${levelLabel(s.level)})` : ''}`;
  const contributes = list.filter((s) => s.contribute).map(part);
  const learning = list.filter((s) => s.learn).map((s) => skillLabel(s.skill));
  return [
    contributes.length ? `Can contribute: ${contributes.join(', ')}` : '',
    learning.length ? `Wants to learn: ${learning.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('. ');
}

/* --------------------------------------------------------------------------------------------- history */

export interface SkillChange {
  skill: string;
  before: MemberSkill | null;
  after: MemberSkill | null;
  source: 'onboarding' | 'profile' | 'migration';
  at: string;
}

const SOURCES = new Set(['onboarding', 'profile', 'migration']);
const one = (raw: unknown) => (raw && typeof raw === 'object' ? (parseMemberSkills([raw])[0] ?? null) : null);

/** get_my_skill_history() JSON (newest first) to changes. Entries that cannot be read are dropped. */
export function parseSkillHistory(raw: unknown): SkillChange[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => {
    if (!r || typeof r !== 'object') return [];
    const o = r as Record<string, unknown>;
    const skill = typeof o.skill === 'string' && SKILLS.has(o.skill) ? o.skill : '';
    const at = typeof o.at === 'string' && !Number.isNaN(Date.parse(o.at)) ? o.at : '';
    const source = typeof o.source === 'string' && SOURCES.has(o.source) ? (o.source as SkillChange['source']) : null;
    const before = one(o.before);
    const after = one(o.after);
    if (!skill || !at || !source || (!before && !after)) return [];
    return [{ skill, before, after, source, at }];
  });
}

const state = (s: MemberSkill) =>
  [
    s.contribute && s.learn ? 'can contribute and wants to learn' : s.contribute ? 'can contribute' : 'wants to learn',
    s.level ? `self-assessed ${levelLabel(s.level)}` : '',
    s.links.length ? `${s.links.length} link${s.links.length === 1 ? '' : 's'}` : '',
  ]
    .filter(Boolean)
    .join(', ');

/** One change in plain words, e.g. "Design added: can contribute, self-assessed Practising". */
export function describeChange(c: SkillChange): string {
  const name = skillLabel(c.skill);
  if (!c.before && c.after) return `${name} added: ${state(c.after)}`;
  if (c.before && !c.after) return `${name} removed`;
  return `${name} changed: ${state(c.before!)} → ${state(c.after!)}`;
}

export const SOURCE_LABELS: Record<SkillChange['source'], string> = {
  onboarding: 'during setup',
  profile: 'on your profile',
  migration: 'from your earlier setup answers',
};
