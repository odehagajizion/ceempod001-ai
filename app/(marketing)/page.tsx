import type { Metadata } from 'next';
import { LandingPage } from '@/features/marketing/landing/LandingPage';
import { SITE } from '@/lib/site';

export const metadata: Metadata = { title: { absolute: SITE.landingTitle } };

export default function HomePage() {
  return <LandingPage />;
}
