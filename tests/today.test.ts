import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConceptMastery, Entry } from '@/lib/repository';
import {
  cleanExcerpt,
  deriveCurrentReading,
  deriveReadingProgress,
  deriveStudyPlanSummary,
  deriveTodayView,
  deriveWeakConcepts,
  MAX_VISIBLE_BLOCKS,
  MAX_VISIBLE_WEAK_CONCEPTS,
} from '@/lib/today';
import {
  buildLargeLibrary,
  buildManyBlocks,
  longHindiTitle,
  longKannadaTitle,
  notesEntry,
  orderedBlocks,
  pdfNoPosition,
  pdfWithProgress,
  txtEntry,
  validMastery,
} from './fixtures/today/fixtures';

test('deriveTodayView handles empty library honestly with stale mastery excluded', () => {
  const result = deriveTodayView({
    entries: [],
    mastery: validMastery,
    blocks: [],
    lastOpenedId: 'doc-removed-999',
  });

  assert.equal(result.hasBooks, false);
  assert.equal(result.documentCount, 0);
  assert.equal(result.currentReading, null);
  assert.equal(result.plan.totalCount, 0);
  assert.equal(result.weakConcepts.state, 'no-books');
  assert.equal(result.weakConcepts.items.length, 0);
  assert.equal(result.weakConcepts.excludedStaleCount, validMastery.length);
});

test('deriveCurrentReading prefers valid lastOpenedId over newer entries', () => {
  const result = deriveCurrentReading([pdfWithProgress, pdfNoPosition, notesEntry], pdfWithProgress.id);
  assert.ok(result);
  assert.equal(result.entry.id, pdfWithProgress.id);
  assert.equal(result.source, 'last-opened');
  assert.equal(result.statusLabel, 'Last opened');
  assert.equal(result.actionLabel, 'Continue reading');
  assert.equal(result.metaLabel, 'PDF · Page 12 of 40');
  assert.deepEqual(result.progress, {
    currentPage: 12,
    pageCount: 40,
    percent: 30,
    label: 'Page 12 of 40',
  });
});

test('deriveCurrentReading falls back truthfully to Recently added when lastOpenedId is absent or invalid', () => {
  const absent = deriveCurrentReading([pdfWithProgress, pdfNoPosition, notesEntry]);
  const invalid = deriveCurrentReading(
    [pdfWithProgress, pdfNoPosition, notesEntry],
    'removed-doc-id',
  );

  for (const current of [absent, invalid]) {
    assert.ok(current);
    assert.equal(current.entry.id, pdfNoPosition.id);
    assert.equal(current.source, 'recently-added');
    assert.equal(current.statusLabel, 'Recently added');
    assert.equal(current.actionLabel, 'Open reading');
    assert.equal(current.statusLabel.toLowerCase().includes('last read'), false);
    assert.equal(current.statusLabel.toLowerCase().includes('last opened'), false);
    assert.equal(current.progress, null);
    assert.equal(current.metaLabel, 'PDF · 128 pages');
  }
});

test('deriveCurrentReading preserves deterministic first-seen order on tied or non-finite created timestamps', () => {
  const first: Entry = { ...txtEntry, id: 'tie-1', created: Number.NaN };
  const second: Entry = { ...txtEntry, id: 'tie-2', created: Number.NaN };
  const chosen = deriveCurrentReading([first, second]);
  assert.equal(chosen?.entry.id, 'tie-1');
  assert.equal(chosen?.statusLabel, 'Recently added');
});

test('deriveReadingProgress strictly hides unsupported percentages for Notes and untracked entries', () => {
  assert.equal(deriveReadingProgress(notesEntry), null);

  const malformedNotes: Entry = {
    ...notesEntry,
    count: 10,
    position: { page: 5, offset: 100 },
  };
  assert.equal(deriveReadingProgress(malformedNotes), null);
  assert.equal(deriveReadingProgress(pdfNoPosition), null);
  assert.equal(deriveReadingProgress(txtEntry), null);

  const outOfRangePdf: Entry = {
    ...pdfWithProgress,
    count: 20,
    position: { page: 99, offset: 0.9 },
  };
  assert.deepEqual(deriveReadingProgress(outOfRangePdf), {
    currentPage: 20,
    pageCount: 20,
    percent: 100,
    label: 'Page 20 of 20',
  });
});

test('deriveWeakConcepts excludes stale mastery and zero-attempt records and reports real counts', () => {
  const summary = deriveWeakConcepts([pdfWithProgress, pdfNoPosition, notesEntry], validMastery);

  assert.equal(summary.state, 'has-weak');
  assert.equal(summary.excludedStaleCount, 1);
  assert.equal(summary.attemptedConceptCount, 3);
  assert.equal(summary.totalQuizAnswers, 12); // 5 + 5 + 2 (zero-attempt & stale excluded)
  assert.equal(summary.totalWeakCount, 2);
  assert.equal(summary.hiddenCount, 0);

  // Sorted weakest first: 0% (0/2) before 20% (1/5)
  assert.equal(summary.items[0].concept, 'ऊष्मा संतुलन');
  assert.equal(summary.items[0].docId, notesEntry.id);
  assert.equal(summary.items[0].accuracyPercent, 0);
  assert.equal(summary.items[0].hasAdaptNote, false);
  assert.equal(summary.items[0].reason, '2 missed out of 2 quiz answers (0 correct · 0%)');

  assert.equal(summary.items[1].concept, 'Entropy production');
  assert.equal(summary.items[1].docId, pdfWithProgress.id);
  assert.equal(summary.items[1].accuracyPercent, 20);
  assert.equal(summary.items[1].hasAdaptNote, true);
  assert.equal(summary.items[1].reason, '4 missed out of 5 quiz answers (1 correct · 20%)');
});

test('deriveWeakConcepts handles singular quiz answer and none-weak/no-attempts states accurately', () => {
  const singleMiss: ConceptMastery[] = [
    { docId: pdfWithProgress.id, concept: 'Carnot cycle', hits: 0, misses: 1, lastSeen: 10 },
    { docId: pdfWithProgress.id, concept: '   ', hits: 0, misses: 3, lastSeen: 11 },
    { docId: pdfWithProgress.id, concept: 'Bad numbers', hits: Number.NaN, misses: -2, lastSeen: 12 },
  ];
  const missSummary = deriveWeakConcepts([pdfWithProgress], singleMiss);
  assert.equal(missSummary.state, 'has-weak');
  assert.equal(missSummary.items[0].reason, '1 missed out of 1 quiz answer (0 correct · 0%)');

  const onlyStale: ConceptMastery[] = [
    { docId: 'deleted-doc', concept: 'Ghost concept', hits: 0, misses: 9, lastSeen: 10 },
  ];
  const noAttemptSummary = deriveWeakConcepts([pdfWithProgress], onlyStale);
  assert.equal(noAttemptSummary.state, 'no-attempts');
  assert.equal(noAttemptSummary.excludedStaleCount, 1);

  const strongOnly: ConceptMastery[] = [
    { docId: pdfWithProgress.id, concept: 'First law', hits: 4, misses: 1, lastSeen: 20 },
  ];
  const strongSummary = deriveWeakConcepts([pdfWithProgress], strongOnly);
  assert.equal(strongSummary.state, 'none-weak');
  assert.equal(strongSummary.attemptedConceptCount, 1);
  assert.equal(strongSummary.totalQuizAnswers, 5);
});

test('deriveWeakConcepts caps visible items while keeping exact total count', () => {
  const manyWeak: ConceptMastery[] = Array.from({ length: 8 }, (_, index) => ({
    docId: pdfWithProgress.id,
    concept: `Weak topic ${index + 1}`,
    hits: 1,
    misses: index + 2,
    lastSeen: 1000 + index,
  }));
  const summary = deriveWeakConcepts([pdfWithProgress], manyWeak);
  assert.equal(summary.totalWeakCount, 8);
  assert.equal(summary.items.length, MAX_VISIBLE_WEAK_CONCEPTS);
  assert.equal(summary.hiddenCount, 8 - MAX_VISIBLE_WEAK_CONCEPTS);
});

test('deriveStudyPlanSummary preserves exact supplied order and flags removed doc references', () => {
  const summary = deriveStudyPlanSummary([pdfWithProgress, pdfNoPosition], orderedBlocks);
  assert.equal(summary.totalCount, 4);
  assert.equal(summary.studyBlockCount, 3);
  assert.equal(summary.breakBlockCount, 1);
  assert.deepEqual(
    summary.orderedBlocks.map((item) => item.block.id),
    orderedBlocks.map((block) => block.id),
  );
  assert.equal(summary.orderedBlocks[0].isPriority, true);
  assert.equal(summary.orderedBlocks[0].hasValidDoc, true);
  assert.equal(summary.orderedBlocks[1].isBreak, true);
  assert.equal(summary.orderedBlocks[1].hasValidDoc, false);
  assert.equal(summary.orderedBlocks[2].hasValidDoc, true);
  assert.equal(summary.orderedBlocks[3].hasValidDoc, false);

  const invalidMinutes = deriveStudyPlanSummary([pdfWithProgress], [
    { ...orderedBlocks[0], minutes: Number.NaN },
  ]);
  assert.equal(invalidMinutes.orderedBlocks[0].displayMinutes, null);
});

test('deriveStudyPlanSummary caps visible blocks without reordering', () => {
  const blocks = buildManyBlocks(14, pdfWithProgress.id);
  const summary = deriveStudyPlanSummary([pdfWithProgress], blocks);
  assert.equal(summary.totalCount, 14);
  assert.equal(summary.visibleBlocks.length, MAX_VISIBLE_BLOCKS);
  assert.equal(summary.hiddenCount, 14 - MAX_VISIBLE_BLOCKS);
  assert.deepEqual(
    summary.visibleBlocks.map((item) => item.block.id),
    blocks.slice(0, MAX_VISIBLE_BLOCKS).map((b) => b.id),
  );
});

test('cleanExcerpt handles whitespace, empty values, and long Kannada/Hindi titles gracefully', () => {
  assert.equal(cleanExcerpt(undefined), null);
  assert.equal(cleanExcerpt('   \n\t  '), null);
  const short = cleanExcerpt('  Hello   world  ');
  assert.equal(short, 'Hello world');

  const kn = cleanExcerpt(`${longKannadaTitle} ${longKannadaTitle}`, 90);
  assert.ok(kn && kn.endsWith('…'));
  const hi = cleanExcerpt(`${longHindiTitle} ${longHindiTitle}`, 90);
  assert.ok(hi && hi.endsWith('…'));
});

test('deriveTodayView scales cleanly for large mixed-language libraries', () => {
  const entries = buildLargeLibrary(250);
  const blocks = buildManyBlocks(20, entries[249].id);
  const mastery: ConceptMastery[] = Array.from({ length: 40 }, (_, i) => ({
    docId: entries[i % entries.length].id,
    concept: `Concept ${i}`,
    hits: i % 3 === 0 ? 1 : 4,
    misses: i % 3 === 0 ? 3 : 1,
    lastSeen: 1000 + i,
  }));

  const view = deriveTodayView({
    entries,
    mastery,
    blocks,
    lastOpenedId: 'missing-id',
  });

  assert.equal(view.hasBooks, true);
  assert.equal(view.documentCount, 250);
  assert.equal(view.currentReading?.entry.id, entries[249].id);
  assert.equal(view.currentReading?.statusLabel, 'Recently added');
  assert.equal(view.plan.visibleBlocks.length, MAX_VISIBLE_BLOCKS);
  assert.equal(view.weakConcepts.items.length, MAX_VISIBLE_WEAK_CONCEPTS);
});
