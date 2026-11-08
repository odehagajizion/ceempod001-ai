import type { Metadata } from 'next';
import { AuthPanel } from '@/features/account/AuthPanel';
import { ROUTES } from '@/lib/routes';

export const metadata: Metadata = { title: ROUTES.signUp.title };

export default function Page() {
  return <AuthPanel mode="sign-up" />;
}
