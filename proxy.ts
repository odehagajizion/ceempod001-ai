import type { NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/proxy';

/** Session refresh and optimistic sign-in redirects (batch C1). Access checks live in lib/viewer.ts. */
export function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Pages and route handlers only: not build assets, fonts or images.
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|fonts/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|txt|xml)$).*)',
  ],
};
