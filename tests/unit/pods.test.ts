// Unit tests for the Pods model (UI-1B). Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_POD_DRAFT,
  NO_FILTERS,
  activeFilterCount,
  filterPods,
  formationComplete,
  getMyPods,
  getOpenPods,
  getPod,
  openPlaces,
  openSeats,
  previewPod,
  roleCoverage,
  validateFormation,
  type PodDraft,
  type PodListing,
} from '../../lib/pods.ts';

const listing = (o: Partial<PodListing>): PodListing => ({
  id: 'p',
  name: 'Pod',
  purpose: 'A purpose',
  areas: ['software'],
  weeklyTime: '3-6',
  rhythm: 'weekly',
  memberCount: 3,
  size: 4,
  ...o,
});
const ready: PodDraft = {
  name: 'Accessible maps',
  purpose: 'Build a map app that works well with screen readers.',
  areas: ['software', 'design'],
  size: 4,
  weeklyTime: '3-6',
  rhythm: 'weekly',
  needs: ['coordinator', 'builder', 'designer'],
  myRoles: ['coordinator'],
};

test('loaders never return Pods without a data source', async () => {
  const out = { signedIn: false, roles: [] };
  const inn = { signedIn: true, roles: [] };
  assert.deepEqual(await getOpenPods(out), { kind: 'not-connected' });
  assert.deepEqual(await getMyPods(out), { kind: 'signed-out' });
  assert.deepEqual(await getMyPods(inn), { kind: 'not-connected' });
  assert.deepEqual(await getPod(inn, 'design-pod-1'), { kind: 'not-connected' });
  assert.deepEqual(await getPod(out, 'design-pod-1'), { kind: 'signed-out' });
});

test('malformed Pod ids are not found before any other check', async () => {
  for (const id of ['', '../etc', 'UPPER', 'a b', 'x'.repeat(65), '-lead'])
    assert.deepEqual(await getPod({ signedIn: true, roles: [] }, id), { kind: 'not-found' }, id);
});

test('discovery filters by area, time, open seats and text; unknown values are ignored', () => {
  const a = listing({
    id: 'a',
    name: 'Maps',
    areas: ['software'],
    weeklyTime: '3-6',
    memberCount: 4,
    size: 4,
  });
  const b = listing({
    id: 'b',
    name: 'Brand kit',
    purpose: 'Design a brand',
    areas: ['design'],
    weeklyTime: 'gt10',
    memberCount: 2,
  });
  const all = [a, b];
  assert.deepEqual(
    filterPods(all, NO_FILTERS).map((p) => p.id),
    ['a', 'b'],
  );
  assert.deepEqual(
    filterPods(all, { ...NO_FILTERS, area: 'design' }).map((p) => p.id),
    ['b'],
  );
  assert.deepEqual(
    filterPods(all, { ...NO_FILTERS, weeklyTime: '3-6' }).map((p) => p.id),
    ['a'],
  );
  assert.deepEqual(
    filterPods(all, { ...NO_FILTERS, openOnly: true }).map((p) => p.id),
    ['b'],
  );
  assert.deepEqual(
    filterPods(all, { ...NO_FILTERS, query: '  BRAND ' }).map((p) => p.id),
    ['b'],
  );
  assert.deepEqual(
    filterPods(all, { ...NO_FILTERS, area: 'not-an-area', weeklyTime: 'x' }).map((p) => p.id),
    ['a', 'b'],
  );
  assert.equal(
    activeFilterCount({ area: 'design', weeklyTime: 'bogus', openOnly: true, query: ' ' }),
    2,
  );
  assert.equal(openSeats({ size: 4, memberCount: 6 }), 0);
});

test('formation: purpose step', () => {
  assert.deepEqual(Object.keys(validateFormation('purpose', EMPTY_POD_DRAFT)).sort(), [
    'areas',
    'name',
    'purpose',
  ]);
  assert.ok(validateFormation('purpose', { ...ready, name: 'ab' }).name);
  assert.ok(validateFormation('purpose', { ...ready, purpose: 'too short' }).purpose);
  assert.ok(
    validateFormation('purpose', { ...ready, areas: ['software', 'design', 'product', 'content'] })
      .areas,
  );
  assert.ok(validateFormation('purpose', { ...ready, areas: ['evil'] }).areas);
  assert.deepEqual(validateFormation('purpose', ready), {});
});

test('formation: shape step keeps Pods between 3 and 6 people', () => {
  for (const size of [2, 7, 3.5, Number.NaN])
    assert.ok(validateFormation('shape', { ...ready, size }).size, String(size));
  assert.ok(validateFormation('shape', { ...ready, rhythm: '' }).rhythm);
  assert.deepEqual(validateFormation('shape', { ...ready, size: 3 }), {});
});

test('formation: roles step', () => {
  assert.ok(
    validateFormation('roles', { ...ready, needs: ['builder'], myRoles: ['builder'] }).needs,
    'coordinator required',
  );
  assert.ok(
    validateFormation('roles', {
      ...ready,
      size: 3,
      needs: ['coordinator', 'builder', 'designer', 'researcher'],
    }).needs,
    'more needs than people',
  );
  assert.ok(validateFormation('roles', { ...ready, myRoles: [] }).myRoles);
  assert.ok(
    validateFormation('roles', { ...ready, myRoles: ['researcher'] }).myRoles,
    'must be a needed role',
  );
  assert.deepEqual(validateFormation('roles', ready), {});
  assert.equal(formationComplete(ready), true);
  assert.equal(formationComplete(EMPTY_POD_DRAFT), false);
});

test('the formation preview contains only what the person entered', () => {
  const p = previewPod({ ...ready, name: '  Accessible maps  ' }, 'Ada');
  assert.equal(p.name, 'Accessible maps');
  assert.equal(p.members.length, 1);
  assert.deepEqual(p.members[0], {
    id: 'you',
    name: 'Ada',
    participation: '',
    responsibilities: ['coordinator'],
    isYou: true,
  });
  assert.equal(p.project, undefined);
  assert.equal(openPlaces(p), 3);
  assert.deepEqual(roleCoverage(p), [
    { role: 'coordinator', label: 'Coordinator', holders: ['Ada'] },
    { role: 'builder', label: 'Builder', holders: [] },
    { role: 'designer', label: 'Designer', holders: [] },
  ]);
});
