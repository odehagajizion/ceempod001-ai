// C2 onboarding (spec v1 §5) through the REAL local API and Auth service, with the installed SDK
// (@supabase/supabase-js, publishable key, real password sessions). Fixture accounts: ife.member (03) and
// kojo.member (04), used by no other API test. They are left completed (committed in this disposable stack).
import { createClient } from '@supabase/supabase-js';
import { describe, expect, test } from 'vitest';
import { LOCAL_ONLY_FIXTURE_PASSWORD } from '../../../scripts/db/seed-test-users.mjs';
import { API, PUBLISHABLE } from './setup.mjs';

const IFE = 'ife.member@example.test';
const KOJO = 'kojo.member@example.test';

async function signedIn(email) {
  const c = createClient(API, PUBLISHABLE, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await c.auth.signInWithPassword({
    email,
    password: LOCAL_ONLY_FIXTURE_PASSWORD,
  });
  if (error || !data.session) throw new Error('fixture sign-in failed');
  return { c, id: data.user.id };
}
const anon = () =>
  createClient(API, PUBLISHABLE, { auth: { persistSession: false, autoRefreshToken: false } });

describe('C2 onboarding through the real local API', () => {
  test('O-1 anonymous: cannot read answers or call the functions', async () => {
    const a = anon();
    const read = await a.from('onboarding_answers').select('*');
    expect(read.data ?? []).toEqual([]);
    const save = await a.rpc('save_onboarding_step', {
      p_step: 1,
      p_answers: { display_name: 'X' },
    });
    expect(save.error).not.toBeNull();
    const done = await a.rpc('complete_onboarding', {
      p_conduct_version: 'draft-1',
      p_time_zone: 'UTC',
    });
    expect(done.error).not.toBeNull();
  });

  test('O-2 member: saves steps 1 and 2, then resumes from another session', async () => {
    const first = await signedIn(IFE);
    const s1 = await first.c.rpc('save_onboarding_step', {
      p_step: 1,
      p_answers: { display_name: 'Ife', country: 'GH', intents: ['join_pod'] },
    });
    expect(s1.error).toBeNull();
    const s2 = await first.c.rpc('save_onboarding_step', {
      p_step: 2,
      p_answers: { experience: 'comfortable' },
    });
    expect(s2.error).toBeNull();

    const second = await signedIn(IFE); // a new session, as on another device
    const row = await second.c
      .from('onboarding_answers')
      .select('last_saved_step, country, experience, intents')
      .single();
    expect(row.error).toBeNull();
    expect(row.data).toEqual({
      last_saved_step: 2,
      country: 'GH',
      experience: 'comfortable',
      intents: ['join_pod'],
    });
    const profile = await second.c.from('profiles').select('display_name').single();
    expect(profile.data?.display_name).toBe('Ife');
  });

  test('O-3 a non-WAT zone is accepted; an unknown zone and a value outside the lists are refused', async () => {
    const { c } = await signedIn(IFE);
    const bad = await c.rpc('save_onboarding_step', {
      p_step: 4,
      p_answers: { time_zone: 'Etc/Nowhere' },
    });
    expect(bad.error?.code).toBe('22023');
    const outside = await c.rpc('save_onboarding_step', {
      p_step: 3,
      p_answers: { skills: ['hacking'] },
    });
    expect(outside.error?.code).toBe('23514');
    const ok = await c.rpc('save_onboarding_step', {
      p_step: 4,
      p_answers: {
        time_zone: 'America/Sao_Paulo',
        hours: '8_12',
        free_times: ['weekday_evenings'],
      },
    });
    expect(ok.error).toBeNull();
    const m = await c.from('members').select('time_zone, onboarding_completed_at').single();
    expect(m.data).toEqual({ time_zone: 'America/Sao_Paulo', onboarding_completed_at: null });
  });

  test('O-4 another member sees none of it', async () => {
    const { c } = await signedIn(KOJO);
    const read = await c.from('onboarding_answers').select('member_id');
    expect(read.error).toBeNull();
    expect(read.data).toEqual([]);
  });

  test('O-5 completion: needs the current conduct version; writes two audit events; once only', async () => {
    const { c } = await signedIn(IFE);
    const wrong = await c.rpc('complete_onboarding', {
      p_conduct_version: 'draft-0',
      p_time_zone: null,
    });
    expect(wrong.error?.code).toBe('22023');
    const done = await c.rpc('complete_onboarding', {
      p_conduct_version: 'draft-1',
      p_time_zone: null,
    });
    expect(done.error).toBeNull();
    expect(typeof done.data).toBe('string');
    const log = await c
      .from('access_log_entries')
      .select('action, actor')
      .in('action', ['onboarding.completed', 'conduct.accepted'])
      .order('action');
    expect(log.data).toEqual([
      { action: 'conduct.accepted', actor: 'you' },
      { action: 'onboarding.completed', actor: 'you' },
    ]);
    const again = await c.rpc('complete_onboarding', {
      p_conduct_version: 'draft-1',
      p_time_zone: null,
    });
    expect(again.error?.code).toBe('55000');
    const save = await c.rpc('save_onboarding_step', {
      p_step: 2,
      p_answers: { experience: 'experienced' },
    });
    expect(save.error?.code).toBe('55000');
  });

  test('O-6 completion with step 4 skipped uses the given zone; direct writes are refused', async () => {
    const { c } = await signedIn(KOJO);
    expect(
      (await c.rpc('save_onboarding_step', { p_step: 1, p_answers: { display_name: 'Kojo' } }))
        .error,
    ).toBeNull();
    const direct = await c.from('conduct_acceptances').insert({ version: 'draft-1' });
    expect(direct.error).not.toBeNull();
    const done = await c.rpc('complete_onboarding', {
      p_conduct_version: 'draft-1',
      p_time_zone: 'Pacific/Auckland',
    });
    expect(done.error).toBeNull();
    const m = await c.from('members').select('time_zone').single();
    expect(m.data?.time_zone).toBe('Pacific/Auckland');
    const acc = await c.from('conduct_acceptances').select('version');
    expect(acc.data).toEqual([{ version: 'draft-1' }]);
  });
});
