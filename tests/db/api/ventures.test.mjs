// E1 + H3 (spec v1) through the REAL local API and Auth service, with the installed SDK (publishable key, real
// password sessions). The applicant is danjuma.safetylead (08), whose only other use is the MFA test (which leaves
// it without a factor; applying needs no Guild role). It finishes onboarding here, because applying needs member access
// (20261217130000). The application is left submitted in this disposable stack.
import { createClient } from '@supabase/supabase-js';
import { describe, expect, test } from 'vitest';
import { LOCAL_ONLY_FIXTURE_PASSWORD } from '../../../scripts/db/seed-test-users.mjs';
import { API, PUBLISHABLE } from './setup.mjs';

const APPLICANT = 'danjuma.safetylead@example.test';
const OTHER = 'tunde.founder@example.test';
const client = () =>
  createClient(API, PUBLISHABLE, { auth: { persistSession: false, autoRefreshToken: false } });
async function signedIn(email) {
  const c = client();
  const { error } = await c.auth.signInWithPassword({
    email,
    password: LOCAL_ONLY_FIXTURE_PASSWORD,
  });
  if (error) throw new Error('fixture sign-in failed');
  return c;
}
const proposal = {
  name: 'Water point map',
  summary: 'A shared map of working water points, updated by the people who use them.',
  areas: ['data-ai'],
  problem: 'People walk long distances to water points that turn out to be broken or dry.',
  approach: 'Start with one ward: a simple report form and a weekly check with two volunteers.',
  stage: 'idea',
  team: 'solo',
  support: ['teammates', 'technical'],
  links: [],
};

describe('E1 + H3 ventures through the real local API', () => {
  test('V-A1 anonymous: no function answers', async () => {
    const a = client();
    expect((await a.rpc('get_my_ventures')).error).not.toBeNull();
    expect((await a.rpc('submit_venture', { p_proposal: proposal })).error).not.toBeNull();
    expect((await a.rpc('get_venture_queue')).error).not.toBeNull();
  });

  test('V-A2 applicant: sends one application, sees it without notes, and cannot see the Guild side', async () => {
    const c = await signedIn(APPLICANT);
    // P1 step 2: signed in is not enough. Calling the API directly before onboarding is finished is refused.
    const early = await c.rpc('submit_venture', { p_proposal: proposal });
    expect(early.error?.code).toBe('55000');
    expect((await c.rpc('get_my_ventures')).data).toEqual([]);
    const saved = await c.rpc('save_onboarding_step', {
      p_step: 1,
      p_answers: { display_name: 'Danjuma' },
    });
    expect(saved.error).toBeNull();
    const finished = await c.rpc('complete_onboarding', {
      p_conduct_version: 'draft-1',
      p_time_zone: 'Africa/Lagos',
    });
    expect(finished.error).toBeNull();
    const sent = await c.rpc('submit_venture', { p_proposal: proposal });
    expect(sent.error).toBeNull();
    const again = await c.rpc('submit_venture', { p_proposal: proposal });
    expect(again.error?.code).toBe('55000');
    const mine = await c.rpc('get_my_ventures');
    expect(mine.error).toBeNull();
    expect(mine.data).toHaveLength(1);
    expect(mine.data[0].status).toBe('submitted');
    expect(mine.data[0]).not.toHaveProperty('notes');
    expect(mine.data[0].proposal.name).toBe('Water point map');
    expect((await c.rpc('get_venture_queue')).error?.code).toBe('42501');
    expect((await c.rpc('get_venture_application', { p_application: sent.data })).error?.code).toBe(
      '42501',
    );
  });

  test('V-A3 another member sees none of it', async () => {
    const c = await signedIn(OTHER);
    const mine = await c.rpc('get_my_ventures');
    expect(mine.error).toBeNull();
    expect(mine.data).toEqual([]);
  });
});
