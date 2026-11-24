import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PolicyPage } from '@/features/legal/LegalScreens';
import { currentVersion, findVersion, policyBySlug } from '@/lib/legal/policies';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ version?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const policy = policyBySlug((await params).slug);
  if (!policy) return {};
  return {
    title: policy.title,
    robots: currentVersion(policy) ? undefined : { index: false, follow: true },
  };
}

/**
 * One policy (L1): /legal/terms, /legal/privacy, /legal/age-eligibility, /legal/data-retention and
 * /legal/community-safety. Public. ?version=1.0 opens an earlier or upcoming version; drafts are never reachable.
 * Any other slug or version is 404.
 */
export default async function Page({ params, searchParams }: Props) {
  const policy = policyBySlug((await params).slug);
  if (!policy) notFound();
  const asked = (await searchParams).version;
  const version = asked === undefined ? null : findVersion(policy, asked);
  if (asked !== undefined && !version) notFound();
  return <PolicyPage policy={policy} version={version} />;
}
