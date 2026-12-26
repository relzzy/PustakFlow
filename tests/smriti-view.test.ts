import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canSaveReview,
  isResultFresh,
  needsExpansionPreview,
  selectDisplayResult,
  validCitations,
} from '../lib/smriti-view/guards';
import {
  SMRITI_ACTIONS,
  SMRITI_LANGUAGE_LABELS,
  type SmritiResult,
  type SmritiScope,
} from '../lib/smriti-view/types';

const scope: SmritiScope = {
  docId: 'doc-1',
  label: 'Selected text',
  excerpt: 'Heat flows spontaneously from a warmer object to a cooler object.',
  revision: 'rev-2',
  page: 12,
};

const freshResult: SmritiResult = {
  id: 'res-1',
  docId: 'doc-1',
  revision: 'rev-2',
  action: 'explain',
  language: 'en',
  title: 'Direction of heat flow',
  summary: 'Energy moves from warmer regions toward cooler ones.',
  citations: [{ blockId: 'p12-b0', quote: 'Heat flows spontaneously', start: 0, end: 24, page: 12 }],
};

test('isResultFresh rejects stale revisions and mismatched documents', () => {
  assert.equal(isResultFresh(freshResult, scope), true);
  assert.equal(isResultFresh({ ...freshResult, revision: 'rev-1' }, scope), false);
  assert.equal(isResultFresh({ ...freshResult, docId: 'doc-2' }, scope), false);
  assert.equal(isResultFresh(null, scope), false);
});

test('selectDisplayResult preserves last verified result on failure for same revision', () => {
  const preserved = selectDisplayResult(null, freshResult, scope);
  assert.equal(preserved.preserved, true);
  assert.equal(preserved.result?.id, 'res-1');

  const stalePreserved = selectDisplayResult(null, { ...freshResult, revision: 'rev-1' }, scope);
  assert.equal(stalePreserved.preserved, false);
  assert.equal(stalePreserved.result, null);
});

test('needsExpansionPreview flags short or ambiguous excerpts for fresh preview', () => {
  assert.equal(needsExpansionPreview(scope), false);
  assert.equal(needsExpansionPreview({ ...scope, excerpt: 'Too short' }), true);
  assert.equal(needsExpansionPreview({ ...scope, ambiguous: true }), true);
  assert.equal(needsExpansionPreview({ ...scope, tooShort: true }), true);
});

test('canSaveReview blocks duplicate saves, stale revisions, and insufficient evidence', () => {
  assert.equal(canSaveReview(scope, freshResult, 'idle'), true);
  assert.equal(canSaveReview(scope, freshResult, 'error'), true);
  assert.equal(canSaveReview(scope, freshResult, 'saving'), false);
  assert.equal(canSaveReview(scope, freshResult, 'saved'), false);
  assert.equal(canSaveReview(scope, { ...freshResult, revision: 'rev-1' }, 'idle'), false);
  assert.equal(canSaveReview(scope, { ...freshResult, insufficientEvidence: true }, 'idle'), false);
  assert.equal(
    canSaveReview(
      scope,
      {
        ...freshResult,
        citations: [],
        correction: {
          missedPrompt: 'Direction',
          simpleExplanation: 'Warm moves to cool.',
          analogy: 'Hot coffee cools in a room.',
          takeaway: 'Spontaneous flow goes down temperature.',
        },
      },
      'idle',
    ),
    true,
  );
});

test('validCitations filters malformed spans and exposes required actions & languages', () => {
  const filtered = validCitations([
    { blockId: 'p1-b0', quote: 'Valid quote', start: 0, end: 11 },
    { blockId: '', quote: 'Missing block', start: 0, end: 5 },
    { blockId: 'p1-b1', quote: 'Reversed range', start: 10, end: 5 },
  ]);
  assert.equal(filtered.length, 1);
  assert.deepEqual(
    SMRITI_ACTIONS.map((a) => a.id),
    ['explain', 'diagram', 'quiz', 'translate', 'listen'],
  );
  assert.ok(SMRITI_LANGUAGE_LABELS.en && SMRITI_LANGUAGE_LABELS.kn && SMRITI_LANGUAGE_LABELS.hi);
});
