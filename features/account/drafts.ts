'use client';

import { createSessionDraft } from '@/components/patterns/useSessionDraft';
import { parsePreferences, type Preferences } from '@/lib/communication';

/** In-app notification preferences. This browser tab only. */
export const usePreferencesDraft = createSessionDraft<Preferences>(
  'ceempod:notification-prefs:v1',
  parsePreferences,
);
