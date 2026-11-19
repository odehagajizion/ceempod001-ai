import 'server-only';
import { parseEvidence, parseGoal, type Evidence, type Goal } from './learn';
import { createAuthClient } from './supabase/server';
import type { Viewer } from './viewer';

/**
 * The member's own goals and evidence for /learn (D1). RLS returns only the member's rows. Fails closed: any
 * error is "unavailable", never an empty page that suggests nothing exists.
 */
export type LearnResult =
  | { kind: 'not-onboarded' }
  | { kind: 'unavailable' }
  | { kind: 'ready'; active: Goal | null; evidence: Evidence[]; past: { goal: Goal; evidence: Evidence[] }[] };

export async function loadLearn(viewer: Viewer): Promise<LearnResult> {
  if (viewer.onboardingComplete === false) return { kind: 'not-onboarded' };
  if (viewer.onboardingComplete !== true) return { kind: 'unavailable' };
  const supabase = await createAuthClient();
  if (!supabase) return { kind: 'unavailable' };
  const [goals, evidence] = await Promise.all([
    supabase.from('learning_goals').select('*').order('created_at', { ascending: false }).limit(50),
    supabase.from('evidence').select('*').order('created_at', { ascending: true }).limit(1500),
  ]);
  if (goals.error || evidence.error) return { kind: 'unavailable' };
  const allGoals = (goals.data ?? []).map(parseGoal).filter((g): g is Goal => g !== null);
  const allEvidence = (evidence.data ?? []).map(parseEvidence).filter((e): e is Evidence => e !== null);
  const of = (g: Goal) => allEvidence.filter((e) => e.goalId === g.id);
  const active = allGoals.find((g) => g.status === 'active') ?? null;
  return {
    kind: 'ready',
    active,
    evidence: active ? of(active) : [],
    past: allGoals.filter((g) => g.status !== 'active').map((goal) => ({ goal, evidence: of(goal) })),
  };
}
