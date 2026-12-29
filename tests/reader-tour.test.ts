import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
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
import { INTERFACE_LOCALES } from '../lib/interface-copy';
import {
  TOUR_REPLAY_EXTENSIONS,
  buildLocalOnlyReplayNote,
  getTourReplayExtensions,
} from '../components/reader-tour/replay-extensions';
import {
  DECLINED_CLOUD_EVENTS,
  FULL_COMPLETION_EVENTS,
} from './fixtures/reader-tour/scenarios';

const ROOT = path.resolve(import.meta.dirname, '..');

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

test('all 11 languages provide complete localized strings for every step and control', () => {
  const languages: TourLanguage[] = [...INTERFACE_LOCALES];
  assert.equal(languages.length, 11);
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

test('replay extensions cover due review and optional room preview in all 11 languages', () => {
  for (const lang of INTERFACE_LOCALES) {
    const ext = getTourReplayExtensions(lang);
    assert.strictEqual(ext, TOUR_REPLAY_EXTENSIONS[lang]);
    assert.ok(ext.heading.trim().length > 0);
    assert.ok(ext.localOnlySummary.trim().length > 0);
    assert.equal(buildLocalOnlyReplayNote(lang), ext.localOnlySummary);
    assert.deepEqual(
      ext.items.map((item) => item.id),
      ['due-review', 'optional-room-preview'],
    );
    for (const item of ext.items) {
      assert.ok(item.title.trim().length > 0);
      assert.ok(item.body.trim().length > 0);
      assert.ok(item.optionalNote.trim().length > 0);
    }
  }

  // English explicitly states optional / offline without requiring cloud use.
  const en = getTourReplayExtensions('en');
  assert.match(en.localOnlySummary, /optional/i);
  assert.match(en.localOnlySummary, /offline/i);
  assert.match(en.items[0].body, /before revealing/i);
  assert.match(en.items[1].optionalNote, /optional/i);

  // Regional tags resolve to their native language; unknown locale falls back safely to English.
  assert.strictEqual(getTourReplayExtensions('ta-IN'), TOUR_REPLAY_EXTENSIONS.ta);
  assert.strictEqual(getTourReplayExtensions('or-IN'), TOUR_REPLAY_EXTENSIONS.od);
  assert.strictEqual(getTourReplayExtensions('es-ES'), TOUR_REPLAY_EXTENSIONS.en);
});

test('ReaderTour renders replay extensions on skipped/complete and keeps active card focused', () => {
  const script = `
    import { createRequire } from 'node:module';
    import assert from 'node:assert/strict';
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';

    const require = createRequire(import.meta.url);
    require.extensions['.css'] = (mod) => {
      const proxy = new Proxy({}, { get: (_, k) => String(k) });
      mod.exports = { __esModule: true, default: proxy };
    };

    const { ReaderTour } = await import('./components/reader-tour/index.ts');

    const completeHtml = renderToStaticMarkup(
      React.createElement(ReaderTour, {
        checkpoint: { version: 1, step: 'complete', status: 'complete' },
        language: 'en',
        onEvent: () => {},
      }),
    );
    assert.ok(completeHtml.includes('data-tour-replay-extensions="true"'));
    assert.ok(completeHtml.includes('data-tour-extension="due-review"'));
    assert.ok(completeHtml.includes('data-tour-extension="optional-room-preview"'));
    assert.ok(completeHtml.includes('optional'));

    const skippedKnHtml = renderToStaticMarkup(
      React.createElement(ReaderTour, {
        checkpoint: { version: 1, step: 'select', status: 'skipped' },
        language: 'kn',
        inline: true,
        onEvent: () => {},
      }),
    );
    assert.ok(skippedKnHtml.includes('data-tour-replay-extensions="true"'));
    assert.ok(skippedKnHtml.includes('lang="kn"'));
    assert.ok(skippedKnHtml.includes('dir="auto"'));

    const compactCompleteHtml = renderToStaticMarkup(
      React.createElement(ReaderTour, {
        checkpoint: { version: 1, step: 'complete', status: 'complete' },
        language: 'hi',
        showReplayExtensions: false,
        onEvent: () => {},
      }),
    );
    assert.ok(!compactCompleteHtml.includes('data-tour-replay-extensions="true"'));

    const activeHtml = renderToStaticMarkup(
      React.createElement(ReaderTour, {
        checkpoint: { version: 1, step: 'select', status: 'active' },
        language: 'hi',
        onEvent: () => {},
      }),
    );
    assert.ok(activeHtml.includes('data-tour-status="active"'));
    assert.ok(!activeHtml.includes('data-tour-replay-extensions="true"'));
    console.log('OK');
  `;

  const out = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.equal(out.trim(), 'OK');
});
