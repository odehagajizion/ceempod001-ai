import type { Metadata } from 'next';
import { MyPodsScreen } from '@/features/pods/PodScreens';
import { getMyPods } from '@/lib/pods';
import { ROUTES } from '@/lib/routes';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.pods.title };

/** My Pods (UI-1B). Shows only the viewer's real Pods; signed-out and not-connected states otherwise. */
export default async function Page() {
  return <MyPodsScreen result={await getMyPods(await getViewer())} />;
}
