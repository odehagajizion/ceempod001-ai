import type { Metadata } from 'next';
import { FinishSetupFirst } from '@/features/account/ProfileStates';
import { LearnScreen } from '@/features/learn/LearnScreen';
import { ErrorState } from '@/components/ui/Display';
import { parseLevels } from '@/lib/learn';
import { loadLearn } from '@/lib/learn-data';
import { createAuthClient } from '@/lib/supabase/server';
import { loadThreads } from '@/lib/review-data';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: ROUTES.learn.title };

/** Learn (D1): the member's one active goal and its evidence, saved to the account. */
export default async function Page() {
  const viewer = await requireViewer('/learn');
  const result = await loadLearn(viewer);
  if (result.kind === 'not-onboarded') return <FinishSetupFirst title="Learn" />;
  if (result.kind === 'unavailable')
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Learn</h1>
        <ErrorState title="Your goals could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      </div>
    );
  // D2: review threads for the active goal's submitted evidence (the reviewer is never named).
  const ids = result.evidence.filter((e) => e.status === 'completed').map((e) => e.id);
  const threads = (ids.length ? await loadThreads(ids) : {}) ?? {};
  // D3: the member's own reviewed levels (an error simply shows no levels; nothing is invented).
  const supabase = await createAuthClient();
  const lv = supabase ? await supabase.rpc('get_my_levels' as never) : null;
  const levels = lv && !lv.error ? parseLevels(lv.data) : [];
  return (
    <LearnScreen
      active={result.active}
      evidence={result.evidence}
      past={result.past}
      timeZone={viewer.timeZone}
      threads={threads}
      levels={levels}
    />
  );
}
