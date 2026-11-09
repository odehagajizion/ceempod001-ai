'use client';

import { createSessionDraft } from '@/components/patterns/useSessionDraft';
import { parsePreferences, type Preferences } from '@/lib/communication';
import { parseProfile, type Profile } from '@/lib/profile';

/** Profile and visibility, shared by /profile and /settings/privacy. This browser tab only. */
export const useProfileDraft = createSessionDraft<Profile>('ceempod:profile:v1', parseProfile);

/** In-app notification preferences. This browser tab only. */
export const usePreferencesDraft = createSessionDraft<Preferences>(
  'ceempod:notification-prefs:v1',
  parsePreferences,
);
