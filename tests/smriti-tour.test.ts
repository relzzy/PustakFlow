import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INTERFACE_LOCALES } from '../lib/interface-copy';
import {
  deskStep,
  deskSteps,
  availableStep,
  dialogue,
  guideCheckpoint,
  nextDeskCheckpoint,
} from '../lib/reader-tour/desk';
import { advanceTour, INITIAL_TOUR_CHECKPOINT } from '../lib/reader-tour/steps';
import { normalizeTourCheckpoint } from '../lib/auth/scope';

test('new readers meet Smriti and reach Rooms through Profile, then their own library', () => {
  let checkpoint = null;
  for (const step of ['smriti', 'today', 'plan', 'profile', 'rooms', 'library', 'add'] as const) {
    assert.equal(deskStep(checkpoint), step);
    checkpoint = normalizeTourCheckpoint(JSON.parse(JSON.stringify(nextDeskCheckpoint(step))));
    assert.ok(checkpoint);
  }
  assert.deepEqual(checkpoint, INITIAL_TOUR_CHECKPOINT);
  assert.equal(deskStep(checkpoint), undefined);
  assert.equal(advanceTour(checkpoint, 'imported').step, 'select');
});
test('skip, completed tours and existing reader progress do not start a new desk tour', () => {
  for (const step of deskSteps) {
    for (const status of ['complete', 'skipped'] as const)
      assert.equal(deskStep({ ...guideCheckpoint(step), status }), undefined);
  }
  for (const step of ['import', 'select', 'preview', 'source', 'quiz', 'complete', 'unknown'])
    assert.equal(deskStep({ ...INITIAL_TOUR_CHECKPOINT, step }), undefined);
  assert.equal(deskStep(guideCheckpoint('smriti')), 'smriti');
});
test('restore after manual navigation leads back to a reachable control', () => {
  assert.equal(availableStep('rooms', '/today'), 'profile');
  assert.equal(availableStep('rooms', '/profile'), 'rooms');
  assert.equal(availableStep('add', '/rooms'), 'library');
  assert.equal(availableStep('add', '/'), 'add');
});
test('every supported language has dialogue, wait, and a skip label for the whole tour', () => {
  for (const lang of INTERFACE_LOCALES) {
    for (const step of [...deskSteps, 'select'] as const) {
      assert.ok(dialogue[lang][step].every((line) => line.trim().length > 0));
    }
    assert.ok(dialogue[lang].skip.length > 0);
    assert.ok(dialogue[lang].wait.length > 0);
  }
});
