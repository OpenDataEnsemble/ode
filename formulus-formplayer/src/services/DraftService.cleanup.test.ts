// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-11-20T12:00:00.000Z');
const scoped = (key: string, profile = 'profile-a') =>
  `ode:${profile}:formplayer:${key}`;

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  vi.resetModules();
});

async function draftService(profile = 'profile-a') {
  const { formplayerStorage } = await import('./ProfileStorage');
  formplayerStorage.initialize({ __odeProfileId: profile }, localStorage);
  return (await import('./DraftService')).draftService;
}

function legacyBlob(
  rows: Array<{
    id: string;
    updatedAt: string;
    createdAt?: string;
    name?: string;
  }>,
  profile = 'profile-a',
) {
  localStorage.setItem(
    scoped('formulus_drafts', profile),
    JSON.stringify(
      rows.map(row => ({
        id: row.id,
        formType: 'household',
        data: { name: row.name ?? row.id },
        createdAt: row.createdAt ?? row.updatedAt,
        updatedAt: row.updatedAt,
        observationId: null,
        draftSessionKey: `session-${row.id}`,
      })),
    ),
  );
}

const daysAgo = (days: number) =>
  new Date(NOW.getTime() - days * DAY).toISOString();

it('migrates the single drafts blob into one entry per draft', async () => {
  legacyBlob([
    { id: 'a', updatedAt: daysAgo(1) },
    { id: 'b', updatedAt: daysAgo(2) },
  ]);
  const drafts = await draftService();
  expect(drafts.getTotalDraftCount()).toBe(2);
  expect(localStorage.getItem(scoped('formulus_drafts'))).toBeNull();
  expect(localStorage.getItem(scoped('draft_v2:a'))).toContain('"name":"a"');
  expect(drafts.getDraft('b')?.data).toEqual({ name: 'b' });
});

it('rolls a failed migration back so it can retry later', async () => {
  const answers = { name: 'Original answer' };
  legacyBlob([{ id: 'a', updatedAt: daysAgo(1), ...answers }]);
  const legacyKey = scoped('formulus_drafts');
  const original = localStorage.getItem(legacyKey);
  expect(JSON.parse(original!)[0].data).toEqual(answers);
  const drafts = await draftService();
  const setItem = Storage.prototype.setItem;
  const spy = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(function (this: Storage, key, value) {
      if (key === scoped('drafts_index_v2')) {
        throw Object.assign(new Error('Storage is full'), {
          name: 'QuotaExceededError',
        });
      }
      setItem.call(this, key, value);
    });
  expect(() => drafts.getTotalDraftCount()).toThrow('Storage is full');
  expect(
    spy.mock.calls.filter(([key]) => key === scoped('drafts_index_v2')),
  ).toHaveLength(2);
  expect(localStorage.getItem(legacyKey)).toBe(original);
  expect(localStorage.getItem(scoped('draft_v2:a'))).toBeNull();
  spy.mockRestore();
  expect(drafts.getTotalDraftCount()).toBe(1);
  expect(drafts.getDraft('a')?.data).toEqual(answers);
});

it('removes drafts not edited within the max age, keeping recent ones', async () => {
  legacyBlob([
    { id: 'fresh', updatedAt: daysAgo(6) },
    { id: 'stale', updatedAt: daysAgo(8) },
  ]);
  const drafts = await draftService();
  expect(drafts.cleanupExpiredDrafts({ now: NOW })).toBe(1);
  expect(drafts.getDraft('fresh')).not.toBeNull();
  expect(drafts.getDraft('stale')).toBeNull();
  expect(localStorage.getItem(scoped('draft_v2:stale'))).toBeNull();
});

it('expires drafts at exactly seven days and leaves the other profile untouched', async () => {
  const cutoff = NOW.getTime() - 7 * DAY;
  legacyBlob([
    { id: 'before-cutoff', updatedAt: new Date(cutoff - 1).toISOString() },
    { id: 'at-cutoff', updatedAt: new Date(cutoff).toISOString() },
    {
      id: 'after-cutoff',
      createdAt: daysAgo(14),
      updatedAt: new Date(cutoff + 1).toISOString(),
    },
  ]);
  const otherAnswers = { name: 'Profile B answer' };
  legacyBlob(
    [{ id: 'at-cutoff', updatedAt: daysAgo(7), ...otherAnswers }],
    'profile-b',
  );
  const migratedProfile = await draftService('profile-b');
  const otherDraft = migratedProfile.getDraft('at-cutoff');
  expect(otherDraft?.data).toEqual(otherAnswers);
  expect(
    localStorage.getItem(scoped('formulus_drafts', 'profile-b')),
  ).toBeNull();
  vi.resetModules();
  const drafts = await draftService();
  expect(drafts.cleanupExpiredDrafts({ now: NOW })).toBe(2);
  expect(drafts.getDraft('before-cutoff')).toBeNull();
  expect(drafts.getDraft('at-cutoff')).toBeNull();
  expect(drafts.getDraft('after-cutoff')?.data).toEqual({
    name: 'after-cutoff',
  });

  vi.resetModules();
  const otherProfile = await draftService('profile-b');
  expect(otherProfile.getDraft('at-cutoff')).toEqual(otherDraft);
});

it('keeps drafts with future or invalid dates and drafts selected by keep', async () => {
  legacyBlob([
    { id: 'future', updatedAt: new Date(NOW.getTime() + DAY).toISOString() },
    { id: 'corrupt', updatedAt: 'not a date' },
    { id: 'opening', updatedAt: daysAgo(30) },
  ]);
  const drafts = await draftService();
  expect(
    drafts.cleanupExpiredDrafts({
      now: NOW,
      keep: draft => draft.id === 'opening',
    }),
  ).toBe(0);
  expect(drafts.getTotalDraftCount()).toBe(3);
});

it('honours a custom max age and treats non-positive values as disabled', async () => {
  legacyBlob([{ id: 'a', updatedAt: daysAgo(3) }]);
  const drafts = await draftService();
  expect(drafts.cleanupExpiredDrafts({ now: NOW, maxAgeDays: 0 })).toBe(0);
  expect(drafts.cleanupExpiredDrafts({ now: NOW, maxAgeDays: 2 })).toBe(1);
});

it('reports when each draft expires, counted from its last edit', async () => {
  const drafts = await draftService();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  drafts.saveDraft('household', { name: 'x' }, undefined, 'session-x');
  vi.useRealTimers();
  const [summary] = drafts.getDraftsForForm('household');
  expect(summary.expiresAt.getTime()).toBe(NOW.getTime() + 7 * DAY);
});

it('a draft that cannot be stored does not affect other drafts', async () => {
  const drafts = await draftService();
  drafts.saveDraft('household', { name: 'small' }, undefined, 'small');
  const setItem = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
    this: Storage,
    key,
    value,
  ) {
    if (String(value).includes('huge')) throw new Error('quota');
    setItem.call(this, key, value);
  });
  expect(() =>
    drafts.saveDraft('household', { name: 'huge' }, undefined, 'big'),
  ).toThrow('quota');
  vi.restoreAllMocks();
  expect(drafts.getTotalDraftCount()).toBe(1);
  expect(drafts.getDraftsForForm('household')[0].dataPreview).toContain(
    'small',
  );
});

it('discards only the selected new draft in the active profile', async () => {
  const rows = ['one', 'two'].map(id => ({
    id,
    updatedAt: new Date().toISOString(),
  }));
  legacyBlob(rows);
  legacyBlob(rows, 'profile-b');
  const service = await draftService();
  expect(
    service.deleteDraftForNewObservationSession('household', 'session-one'),
  ).toBe(1);
  expect(
    service.deleteDraftForNewObservationSession('household', 'session-one'),
  ).toBe(0);
  expect(
    service.deleteDraftForNewObservationSession('household', 'session-two'),
  ).toBe(1);
  vi.resetModules();
  expect(
    (await draftService('profile-b')).deleteDraftForNewObservationSession(
      'household',
      'session-one',
    ),
  ).toBe(1);
});
