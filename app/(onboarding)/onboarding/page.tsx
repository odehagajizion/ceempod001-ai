import type { Metadata } from 'next';
import { OnboardingFlow } from '@/features/onboarding/OnboardingFlow';
import { ROUTES } from '@/lib/routes';

export const metadata: Metadata = { title: ROUTES.onboarding.title };

export default function Page() {
  return <OnboardingFlow />;
}
