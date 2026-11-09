import type { Metadata } from 'next';
import { ProjectPlanner } from '@/features/projects/ProjectPlanner';
import { ROUTES } from '@/lib/routes';

export const metadata: Metadata = { title: ROUTES.projectPlan.title };

/** Plan a project (UI-1C). Works in the browser tab; projects cannot be shared with a Pod yet. */
export default function Page() {
  return <ProjectPlanner />;
}
