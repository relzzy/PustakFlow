import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_TOUR_CHECKPOINT,
  TOUR_STEPS,
  TOUR_VERSION,
  advanceTour,
  normalizeCheckpoint,
  stepIndex,
  type TourCheckpoint,
  type TourLanguage,
} from '../lib/reader-tour/steps';
import { TOUR_COPY, getTourCopy } from '../lib/reader-tour/copy';
import { LOCAL_FINISH_ANCHOR, TOUR_HOST_ANCHORS } from '../lib/reader-tour/anchors';
import {
  DECLINED_CLOUD_EVENTS,
  FULL_COMPLETION_EVENTS,
} from './fixtures/reader-tour/scenarios';

test('first run advances strictly on real completion events to complete', () => {
  let state: TourCheckpoint = INITIAL_TOUR_CHECKPOINT;
  const seenSteps = [state.step];
  for (const event of FULL_COMPLETION_EVENTS) {
    state = advanceTour(state, event);
    seenSteps.push(state.step);
  }
  assert.deepEqual(seenSteps, ['import', 'select', 'preview', 'source', 'quiz', 'complete']);
  assert.equal(state.status, 'complete');
  assert.equal(state.version, TOUR_VERSION);
  assert.equal(stepIndex('import'), 1);
  assert.equal(stepIndex('quiz'), 5);
});

test('declining cloud processing completes cleanly with a local bookmark', () => {
  let state: TourCheckpoint = INITIAL_TOUR_CHECKPOINT;
  for (const event of DECLINED_CLOUD_EVENTS) {
    state = advanceTour(state, event);
  }
  assert.equal(state.step, 'complete');
  assert.equal(state.status, 'complete');

  // Cannot complete before opening a document.
  const beforeImport = advanceTour(INITIAL_TOUR_CHECKPOINT, 'bookmarked');
  assert.equal(beforeImport.step, 'import');
  assert.equal(beforeImport.status, 'active');

  // Also works from preview, source, and quiz.
  for (const step of ['preview', 'source', 'quiz'] as const) {
    const finished = advanceTour({ version: TOUR_VERSION, step, status: 'active' }, 'bookmarked');
    assert.equal(finished.step, 'complete');
    assert.equal(finished.status, 'complete');
  }
});

test('repeat and out-of-order events are idempotent no-ops', () => {
  const wrongOrder = advanceTour(INITIAL_TOUR_CHECKPOINT, 'answered');
  assert.deepEqual(wrongOrder, INITIAL_TOUR_CHECKPOINT);

  const afterImport = advanceTour(INITIAL_TOUR_CHECKPOINT, 'imported');
  const repeatedImport = advanceTour(afterImport, 'imported');
  assert.deepEqual(repeatedImport, afterImport);
});

test('skip preserves step, back clamps at import, and replay resets from any state', () => {
  const atSelect = advanceTour(INITIAL_TOUR_CHECKPOINT, 'imported');
  const skipped = advanceTour(atSelect, 'skip');
  assert.equal(skipped.status, 'skipped');
  assert.equal(skipped.step, 'select');

  // Completion events do not advance while skipped.
  assert.deepEqual(advanceTour(skipped, 'selected'), skipped);

  // Back from skipped returns active at previous step.
  const backed = advanceTour(skipped, 'back');
  assert.deepEqual(backed, { version: TOUR_VERSION, step: 'import', status: 'active' });

  // Back clamps at import.
  assert.deepEqual(advanceTour(backed, 'back'), INITIAL_TOUR_CHECKPOINT);

  // Replay resets from complete and skipped.
  const replayed = advanceTour(
    { version: TOUR_VERSION, step: 'complete', status: 'complete' },
    'replay',
  );
  assert.deepEqual(replayed, INITIAL_TOUR_CHECKPOINT);
  assert.deepEqual(advanceTour(skipped, 'replay'), INITIAL_TOUR_CHECKPOINT);
});

test('reload normalizes unknown steps and mismatched versions safely', () => {
  assert.deepEqual(
    normalizeCheckpoint({ version: 99, step: 'preview', status: 'active' }),
    INITIAL_TOUR_CHECKPOINT,
  );
  assert.deepEqual(
    normalizeCheckpoint({ version: TOUR_VERSION, step: 'unknown-step', status: 'active' }),
    INITIAL_TOUR_CHECKPOINT,
  );
  assert.deepEqual(
    normalizeCheckpoint({ version: TOUR_VERSION, step: 'source', status: 'active' }),
    { version: TOUR_VERSION, step: 'source', status: 'active' },
  );
});

test('all languages provide complete localized strings for every step and control', () => {
  const languages: TourLanguage[] = ['en', 'kn', 'hi'];
  for (const lang of languages) {
    const copy = getTourCopy(lang);
    assert.strictEqual(copy, TOUR_COPY[lang]);
    assert.ok(copy.regionLabel.trim().length > 0);
    assert.ok(copy.progressLabel(1, 5).trim().length > 0);
    assert.ok(copy.skippedTitle.trim().length > 0);
    assert.ok(copy.skippedBody.trim().length > 0);
    assert.ok(copy.actions.back.trim().length > 0);
    assert.ok(copy.actions.skip.trim().length > 0);
    assert.ok(copy.actions.replay.trim().length > 0);
    assert.ok(copy.actions.localBookmark.trim().length > 0);
    for (const step of [...TOUR_STEPS, 'complete'] as const) {
      assert.ok(copy.steps[step].title.trim().length > 0);
      assert.ok(copy.steps[step].body.trim().length > 0);
      assert.ok(copy.steps[step].fallback.trim().length > 0);
    }
  }
});

test('host anchor map covers every active step plus local bookmark finish', () => {
  assert.equal(TOUR_HOST_ANCHORS.length, TOUR_STEPS.length);
  for (const step of TOUR_STEPS) {
    const anchor = TOUR_HOST_ANCHORS.find((a) => a.step === step);
    assert.ok(anchor, `Missing anchor for ${step}`);
    assert.ok(anchor.anchorSelector.startsWith('[data-tour-anchor='));
    assert.ok(anchor.hostFile.length > 0);
  }
  assert.equal(LOCAL_FINISH_ANCHOR.event, 'bookmarked');
});
