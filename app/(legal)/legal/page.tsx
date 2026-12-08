import type { Metadata } from 'next';
import { PolicyCentre } from '@/features/legal/LegalScreens';
import { POLICY_LIST, currentVersion } from '@/lib/legal/policies';
import { ROUTES } from '@/lib/routes';

const published = POLICY_LIST.some((p) => currentVersion(p));
export const metadata: Metadata = {
  title: ROUTES.legal.title,
  // Indexed once a policy is published; until then the page only says nothing is published.
  robots: published ? undefined : { index: false, follow: true },
};

/** The policy centre (L1): every Ceempod policy, its version and effective date. Public. */
export default function Page() {
  return <PolicyCentre />;
}
