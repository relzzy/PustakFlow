import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTodayStudyBlocks,
  getActiveTourCheckpoint,
  lastOpenedStorageKey,
  nextTourCheckpoint,
  pathsEqual,
  toProfileState,
} from '../lib/integration/adapters';
import { INITIAL_TOUR_CHECKPOINT } from '../lib/reader-tour/steps';

test('lastOpenedStorageKey isolates guest and account pointers', () => {
  const guest = lastOpenedStorageKey('guest');
  const a = lastOpenedStorageKey('user:acct-a');
  const b = lastOpenedStorageKey('user:acct-b');
  assert.notEqual(guest, a);
  assert.notEqual(a, b);
  assert.match(a, /u_acct-a/);
});

test('toProfileState and pathsEqual map account contracts accurately', () => {
  assert.equal(toProfileState('pending'), 'pending');
  assert.equal(toProfileState('guest'), 'guest');
  assert.equal(toProfileState('signed-in'), 'signed-in');

  assert.equal(
    pathsEqual(
      [{ role: 'student', steps: ['school', 'cbse'] }],
      [{ role: 'student', steps: ['school', 'cbse'] }],
    ),
    true,
  );
  assert.equal(
    pathsEqual(
      [{ role: 'student', steps: ['school', 'cbse'] }],
      [{ role: 'student', steps: ['school', 'cisce'] }],
    ),
    false,
  );
});

test('tour checkpoint adapter falls back safely and advances on real events', () => {
  assert.deepEqual(getActiveTourCheckpoint(null), INITIAL_TOUR_CHECKPOINT);
  const afterImport = nextTourCheckpoint(null, 'imported');
  assert.equal(afterImport.step, 'select');
  assert.equal(afterImport.status, 'active');

  const localFinish = nextTourCheckpoint(afterImport, 'bookmarked');
  assert.equal(localFinish.step, 'complete');
  assert.equal(localFinish.status, 'complete');
});

test('buildTodayStudyBlocks returns empty array when no entries exist and excludes stale mastery', () => {
  assert.deepEqual(buildTodayStudyBlocks([], [], '2026-12-26'), []);

  const blocks = buildTodayStudyBlocks(
    [{ id: 'doc-1', hash: 'h1', title: 'Optics', kind: 'PDF', created: 100, count: 10 }],
    [
      { docId: 'doc-1', concept: 'Refraction', hits: 0, misses: 2, lastSeen: 200 },
      { docId: 'deleted-doc', concept: 'Ghost', hits: 0, misses: 5, lastSeen: 300 },
    ],
    '2026-12-26',
  );
  assert.ok(blocks.length > 0);
  assert.equal(blocks.some((b) => b.label.includes('Ghost')), false);
});
