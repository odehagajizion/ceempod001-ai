import 'server-only';
import {
  parseCards,
  parseCoverage,
  parseDetail,
  parseMyPods,
  type MyPod,
  type MyRequest,
  type PodCard,
  type PodDetail,
  type SkillCoverage,
} from './pod';
import { createAuthClient } from './supabase/server';

/**
 * Pod reads (E2a). Every read goes through a database function that decides what this person may see: Pod cards
 * for any signed-in member; a Pod's inside for its members only ("not found" for anyone else, E-3). Fails closed:
 * errors are "unavailable", never empty lists.
 */
export type PodResult<T> = { kind: 'ready'; data: T } | { kind: 'not-found' } | { kind: 'unavailable' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function call<T>(fn: string, args: Record<string, unknown>, parse: (raw: unknown) => T): Promise<PodResult<T>> {
  const supabase = await createAuthClient();
  if (!supabase) return { kind: 'unavailable' };
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) return error.code === 'P0002' ? { kind: 'not-found' } : { kind: 'unavailable' };
  return { kind: 'ready', data: parse(data) };
}

export interface DiscoverQuery {
  skill: string;
  weeklyTime: string;
  openOnly: boolean;
}
export const loadOpenPods = (q: DiscoverQuery) =>
  call<PodCard[]>(
    'list_open_pods',
    { p_skill: q.skill || null, p_weekly_time: q.weeklyTime || null, p_open_only: q.openOnly },
    parseCards,
  );
export const loadMyPods = () => call<{ pods: MyPod[]; requests: MyRequest[] }>('get_my_pods', {}, parseMyPods);

/** E3: a Pod's skill coverage, for its members only (the database answers "not found" to anyone else). */
export async function loadPodCoverage(podId: string): Promise<PodResult<SkillCoverage>> {
  if (!UUID.test(podId)) return { kind: 'not-found' };
  const r = await call<SkillCoverage | null>('get_pod_skill_coverage', { p_pod: podId }, parseCoverage);
  if (r.kind !== 'ready') return r;
  return r.data ? { kind: 'ready', data: r.data } : { kind: 'unavailable' };
}

/** A malformed id is "not found" without asking the database. */
export async function loadPod(podId: string): Promise<PodResult<PodDetail>> {
  if (!UUID.test(podId)) return { kind: 'not-found' };
  const r = await call<PodDetail | null>('get_pod', { p_pod: podId }, parseDetail);
  if (r.kind !== 'ready') return r;
  return r.data ? { kind: 'ready', data: r.data } : { kind: 'unavailable' };
}
