import type { Metadata } from 'next';
import { GuildApplicationReview, GuildQueue } from '@/features/guild/GuildScreens';
import styles from '@/features/design-system/design.module.css';
import { EMPTY_APPLICATION, type GuildApplication } from '@/lib/ventures';

export const metadata: Metadata = { title: 'Guild preview' };

/**
 * Internal preview of the Guild screens (UI-1D). No viewer can hold a Guild role yet (roles: batch B2), so
 * the real routes only show the permission states. This page renders the screens with a clearly labelled
 * SAMPLE application so they can be reviewed and tested. It is not linked from the app and is noindex.
 */
const SAMPLE: GuildApplication = {
  id: 'sample-application',
  name: 'Sample venture (internal preview)',
  summary: 'Sample content for reviewing the Guild screens. Not a real application.',
  status: 'in-review',
  submittedAt: '2026-11-01T09:00:00Z',
  applicantName: 'Sample applicant',
  draft: {
    ...EMPTY_APPLICATION,
    name: 'Sample venture (internal preview)',
    summary: 'Sample content for reviewing the Guild screens. Not a real application.',
    areas: ['software'],
    problem:
      'Sample problem text, written only to show how a long answer wraps inside the review screen.',
    approach:
      'Sample approach text, written only to show how the review screen presents an applicant answer.',
    stage: 'idea',
    team: 'solo',
    support: ['feedback'],
    links: [],
    accurate: true,
    understandsReview: true,
  },
  confidentialNotes: [],
  history: [{ id: 'h1', at: '2026-11-01T09:00:00Z', status: 'submitted' }],
};

export default function GuildPreviewPage() {
  return (
    <main id="main" className={styles.page}>
      <p>
        Internal preview with SAMPLE content, shown as a Guild lead would see it. Real Guild routes
        show only permission states until roles exist.
      </p>
      <GuildApplicationReview app={SAMPLE} roles={['guild_lead']} />
      <GuildQueue apps={[]} roles={['guild_reviewer']} />
    </main>
  );
}
