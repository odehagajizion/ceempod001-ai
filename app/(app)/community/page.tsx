import type { Metadata } from 'next';
import { PlaceholderPage } from '@/components/placeholder/PlaceholderPage';
import { ROUTES } from '@/lib/routes';

export const metadata: Metadata = { title: ROUTES.community.title };

export default function Page() {
  return <PlaceholderPage route="community" />;
}
