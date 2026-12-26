import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { DAY_MS, createReviewCard, type ReviewCard } from '@/lib/recall';
import {
  buildWeeklyRecap,
  WEEKLY_RECAP_PRIVACY_NOTE,
  WEEKLY_WINDOW_DAYS,
} from '@/lib/insights';

const NOW = Date.UTC(2026, 11, 26, 12, 0, 0);

function makeCard(
  id: string,
  overrides: Partial<ReviewCard> = {},
): ReviewCard {
  const base = createReviewCard(
    {
      questionId: `q-${id}`,
      prompt: `Explain concept ${id}?`,
      answer: `Answer ${id}.`,
      evidence: { blockId: 'b1', quote: 'Quoted evidence.', start: 0, end: 16 },
      documentId: 'doc-1',
      page: 2,
      revision: 'rev-1',
    },
    NOW - 10 * DAY_MS,
  );
  return {
    ...base,
    id,
    questionId: `q-${id}`,
    ...overrides,
  };
}

test('buildWeeklyRecap returns honest empty state and null rate with zero cards', () => {
  const recap = buildWeeklyRecap({ cards: [], now: NOW });
  assert.equal(recap.windowDays, WEEKLY_WINDOW_DAYS);
  assert.equal(recap.windowEnd, NOW);
  assert.equal(recap.windowStart, NOW - 7 * DAY_MS);
  assert.equal(recap.historyStatus, 'empty');
  assert.equal(recap.activeCardCount, 0);
  assert.equal(recap.firstDelayedCorrect, 0);
  assert.equal(recap.firstDelayedTotal, 0);
  assert.equal(recap.firstDelayedRate, null);
  assert.equal(recap.immediateRetryCount, 0);
  assert.deepEqual(recap.missedConcepts, []);
  assert.equal(recap.nextReview, null);
  assert.equal(recap.computedLocally, true);
  assert.equal(recap.uploaded, false);
  assert.equal(recap.privacyNote, WEEKLY_RECAP_PRIVACY_NOTE);
});

test('buildWeeklyRecap separates immediate retries and never emits 0% without delayed evidence', () => {
  const card = makeCard('c1', {
    createdAt: NOW - 2 * DAY_MS,
    dueAt: NOW + DAY_MS,
    attempts: [
      { id: 'imm-1', at: NOW - DAY_MS, result: 'incorrect', kind: 'immediate' },
      { id: 'imm-2', at: NOW - DAY_MS + 60_000, result: 'correct', kind: 'immediate' },
    ],
  });

  const recap = buildWeeklyRecap({ cards: [card], now: NOW });
  assert.equal(recap.historyStatus, 'insufficient');
  assert.equal(recap.firstDelayedTotal, 0);
  assert.equal(recap.firstDelayedCorrect, 0);
  assert.equal(recap.firstDelayedRate, null);
  assert.equal(recap.delayedAttemptCount, 0);
  assert.equal(recap.immediateRetryCount, 2);
  assert.equal(recap.immediateRetryCorrect, 1);
  assert.equal(recap.missedConcepts.length, 1);
  assert.equal(recap.missedConcepts[0].delayedMissCount, 0);
  assert.equal(recap.missedConcepts[0].immediateMissCount, 1);
});

test('buildWeeklyRecap computes exact first delayed denominator, deduplicates events, and respects 7-day window', () => {
  const c1 = makeCard('c1', {
    dueAt: NOW - DAY_MS,
    attempts: [
      // First delayed inside window: correct
      { id: 'd1', at: NOW - 5 * DAY_MS, result: 'correct', kind: 'delayed' },
      // Duplicate of d1 must be deduplicated
      { id: 'd1', at: NOW - 5 * DAY_MS, result: 'correct', kind: 'delayed' },
      // Second delayed inside window: incorrect (counts in delayedAttemptCount, NOT firstDelayedTotal)
      { id: 'd2', at: NOW - 2 * DAY_MS, result: 'incorrect', kind: 'delayed' },
    ],
  });

  const c2 = makeCard('c2', {
    dueAt: NOW + 2 * DAY_MS,
    attempts: [
      // First delayed inside window: incorrect
      { id: 'd3', at: NOW - 3 * DAY_MS, result: 'incorrect', kind: 'delayed' },
      // Immediate retry right after: correct (must NOT pollute delayed rate)
      { id: 'i1', at: NOW - 3 * DAY_MS + 30_000, result: 'correct', kind: 'immediate' },
    ],
  });

  const c3 = makeCard('c3', {
    dueAt: NOW + 2 * DAY_MS,
    attempts: [
      // First delayed inside window: correct
      { id: 'd4', at: NOW - DAY_MS, result: 'correct', kind: 'delayed' },
    ],
  });

  const cOldFirst = makeCard('c-old', {
    createdAt: NOW - 15 * DAY_MS,
    dueAt: NOW + 4 * DAY_MS,
    attempts: [
      // First delayed was BEFORE the 7-day window
      { id: 'old-d1', at: NOW - 9 * DAY_MS, result: 'correct', kind: 'delayed' },
      // Later delayed inside window is NOT its first delayed attempt
      { id: 'in-d2', at: NOW - 1 * DAY_MS, result: 'incorrect', kind: 'delayed' },
    ],
  });

  // Duplicate card copy carrying duplicate attempt id d1 plus same updatedAt
  const c1Duplicate = {
    ...c1,
    attempts: [{ id: 'd1', at: NOW - 5 * DAY_MS, result: 'correct' as const, kind: 'delayed' as const }],
  };

  const recap = buildWeeklyRecap({
    cards: [c1, c1Duplicate, c2, c3, cOldFirst],
    now: NOW,
    docTitles: { 'doc-1': 'Thermal Physics' },
  });

  assert.equal(recap.historyStatus, 'ready');
  assert.equal(recap.activeCardCount, 4);
  assert.equal(recap.firstDelayedCorrect, 2);
  assert.equal(recap.firstDelayedTotal, 3);
  assert.equal(recap.firstDelayedRate, 2 / 3);
  assert.equal(recap.firstDelayedLabel, '2 / 3 first delayed answers correct');
  assert.equal(recap.delayedAttemptCount, 5);
  assert.equal(recap.delayedCorrectCount, 2);
  assert.equal(recap.immediateRetryCount, 1);
  assert.equal(recap.immediateRetryCorrect, 1);
  assert.equal(recap.deduplicatedCardCount, 1);
  assert.equal(recap.deduplicatedAttemptCount, 2);
  assert.equal(recap.missedConcepts.length, 3);
  assert.equal(recap.missedConcepts[0].docTitle, 'Thermal Physics');
  assert.equal(recap.missedConcepts[0].delayedMissCount, 1);

  assert.ok(recap.nextReview);
  assert.equal(recap.nextReview.dueNowCount, 1);
  assert.equal(recap.nextReview.nextScheduledAt, NOW + 2 * DAY_MS);
  assert.equal(recap.nextReview.nextScheduledCount, 2);
});

test('buildWeeklyRecap detects short history and excludes removed docs, outdated revisions, and malformed cards', () => {
  const shortCard = makeCard('short', {
    documentId: 'active-doc',
    revision: 'rev-2',
    createdAt: NOW - 3 * DAY_MS,
    dueAt: NOW + DAY_MS,
    attempts: [{ id: 's1', at: NOW - 2 * DAY_MS, result: 'correct', kind: 'delayed' }],
  });
  const removedDocCard = makeCard('removed', { documentId: 'deleted-doc', revision: 'rev-1' });
  const staleRevCard = makeCard('stale', { documentId: 'active-doc', page: 2, revision: 'rev-1' });
  const invalidCard = { id: '', prompt: '' } as unknown as ReviewCard;

  const recap = buildWeeklyRecap({
    cards: [shortCard, removedDocCard, staleRevCard, invalidCard],
    now: NOW,
    activeDocIds: ['active-doc'],
    activeRevisions: { 'active-doc:2': 'rev-2' },
  });

  assert.equal(recap.historyStatus, 'short');
  assert.equal(recap.observedSpanDays, 3);
  assert.equal(recap.activeCardCount, 1);
  assert.equal(recap.excludedRemovedDocCount, 1);
  assert.equal(recap.excludedOutdatedRevisionCount, 1);
  assert.equal(recap.excludedInvalidCardCount, 1);
});

test('WeeklyRecapView renders cleanly via real React renderToStaticMarkup SSR', () => {
  const cwd = path.resolve(process.cwd());
  const css = fs.readFileSync(
    path.join(cwd, 'components/weekly-recap/weekly-recap-view.module.css'),
    'utf8',
  );
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /overflow-wrap:\s*anywhere/);

  const script = String.raw`
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const STUB_URL = 'virtual:pustakflow-css-module';
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.module.css')) {
      return { url: STUB_URL, format: 'module', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === STUB_URL) {
      return {
        format: 'module',
        source: 'export default new Proxy({}, { get: (_, prop) => String(prop) });',
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

const { DAY_MS, createReviewCard } = await import('@/lib/recall');
const { WeeklyRecapView, buildWeeklyRecap } = await import('@/components/weekly-recap');

const NOW = Date.UTC(2026, 11, 26, 12, 0, 0);

function makeCard(id, overrides = {}) {
  const base = createReviewCard(
    {
      questionId: 'q-' + id,
      prompt: 'Explain concept ' + id + '?',
      answer: 'Answer ' + id + '.',
      evidence: { blockId: 'b1', quote: 'Quoted evidence.', start: 0, end: 16 },
      documentId: 'doc-1',
      page: 2,
      revision: 'rev-1',
    },
    NOW - 10 * DAY_MS,
  );
  return { ...base, id, questionId: 'q-' + id, ...overrides };
}

function assertNoNestedInteractiveElements(html) {
  const tagPattern = /<\/?(button|a)\b[^>]*>/gi;
  const stack = [];
  for (const match of html.matchAll(tagPattern)) {
    const raw = match[0];
    const tag = match[1].toLowerCase();
    if (raw.startsWith('</')) {
      const top = stack.pop();
      assert.equal(top, tag, 'Mismatched closing tag </' + tag + '>');
    } else {
      assert.equal(stack.length, 0, 'Nested interactive <' + tag + '> inside <' + stack[stack.length - 1] + '>');
      stack.push(tag);
    }
  }
  assert.equal(stack.length, 0, 'Unclosed interactive tags');
}

// 1) Empty state
const emptyRecap = buildWeeklyRecap({ cards: [], now: NOW });
const emptyHtml = renderToStaticMarkup(React.createElement(WeeklyRecapView, { recap: emptyRecap }));
assert.match(emptyHtml, /Computed locally on this device · never uploaded/);
assert.match(emptyHtml, /No review cards yet/);
assert.doesNotMatch(emptyHtml, /\b0%/);
assertNoNestedInteractiveElements(emptyHtml);

// 2) Zero delayed evidence with immediate retries only -> NEVER shows 0%
const zeroEvRecap = buildWeeklyRecap({
  cards: [
    makeCard('z1', {
      createdAt: NOW - DAY_MS,
      dueAt: NOW + DAY_MS,
      attempts: [{ id: 'zi1', at: NOW - 10_000, result: 'incorrect', kind: 'immediate' }],
    }),
  ],
  now: NOW,
});
const zeroEvHtml = renderToStaticMarkup(React.createElement(WeeklyRecapView, { recap: zeroEvRecap }));
assert.doesNotMatch(zeroEvHtml, /\b0%/);
assert.match(zeroEvHtml, /No delayed recall attempts yet \(0 \/ 0\)/);
assert.match(zeroEvHtml, /Separate from delayed recall/);
assertNoNestedInteractiveElements(zeroEvHtml);

// 3) Populated with Kannada & Devanagari long titles + interactive callbacks
const knTitle = 'ಉಷ್ಣ ವಾಹಕತೆ ಮತ್ತು ವಿಕಿರಣದ ಮೂಲಭೂತ ತತ್ವಗಳ ದೀರ್ಘ ಅಧ್ಯಾಯ ಶೀರ್ಷಿಕೆ';
const hiTitle = 'ऊष्मा चालन और विकिरण के मूल सिद्धांतों की विस्तृत समीक्षा';
const populatedRecap = buildWeeklyRecap({
  cards: [
    makeCard('kn1', {
      documentId: 'doc-kn',
      prompt: knTitle,
      dueAt: NOW - 1_000,
      attempts: [
        { id: 'ka1', at: NOW - 2 * DAY_MS, result: 'incorrect', kind: 'delayed' },
        { id: 'ka2', at: NOW - DAY_MS, result: 'correct', kind: 'immediate' },
      ],
    }),
    makeCard('hi1', {
      documentId: 'doc-hi',
      prompt: hiTitle,
      dueAt: NOW + 3 * DAY_MS,
      attempts: [{ id: 'ha1', at: NOW - DAY_MS, result: 'correct', kind: 'delayed' }],
    }),
  ],
  now: NOW,
  docTitles: { 'doc-kn': 'ಕನ್ನಡ ಭೌತಶಾಸ್ತ್ರ', 'doc-hi': 'भौतिक विज्ञान' },
});

const populatedHtml = renderToStaticMarkup(
  React.createElement(WeeklyRecapView, {
    recap: populatedRecap,
    onOpenConcept: () => {},
    onStartReview: () => {},
  }),
);
assert.match(populatedHtml, /50%/);
assert.match(populatedHtml, /1 \/ 2 first delayed answers correct/);
assert.match(populatedHtml, /1 \/ 1 right · Separate from delayed recall/);
assert.ok(populatedHtml.includes(knTitle));
assert.ok(populatedHtml.includes('ಕನ್ನಡ ಭೌತಶಾಸ್ತ್ರ'));
assert.match(populatedHtml, /Start review/);
assert.match(populatedHtml, /Computed locally on this device · never uploaded/);
assertNoNestedInteractiveElements(populatedHtml);

// 4) Static mode (no callbacks)
const staticHtml = renderToStaticMarkup(React.createElement(WeeklyRecapView, { recap: populatedRecap }));
assertNoNestedInteractiveElements(staticHtml);
`;

  execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], {
    cwd,
    stdio: 'pipe',
  });
});

test('static safety check: zero console logging, network calls, or storage access in insights and weekly-recap', () => {
  const files = [
    'lib/insights/index.ts',
    'components/weekly-recap/weekly-recap-view.tsx',
    'components/weekly-recap/index.ts',
  ];
  for (const rel of files) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.doesNotMatch(content, /\bconsole\.(log|info|warn|error|debug)\s*\(/, `Found console call in ${rel}`);
    assert.doesNotMatch(content, /\bfetch\s*\(/, `Found fetch() in ${rel}`);
    assert.doesNotMatch(content, /\bXMLHttpRequest\b/, `Found XHR in ${rel}`);
    assert.doesNotMatch(content, /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/, `Found storage access in ${rel}`);
  }
});
