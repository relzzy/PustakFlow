import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY_MS, createReviewCard, type ReviewCard } from '@/lib/recall';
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
  projectReviewPlan,
  resolveClockMs,
  summarizeHonestRecall,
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

const CLOCK_BASE = Date.UTC(2026, 11, 26, 9, 0, 0);
const CLOCK_DUE = CLOCK_BASE + DAY_MS;

function makeTestCard(
  overrides: Partial<{
    questionId: string;
    prompt: string;
    answer: string;
    documentId: string;
    page: number;
    revision: string;
  }> = {},
  createdAt = CLOCK_BASE,
): ReviewCard {
  return createReviewCard(
    {
      questionId: overrides.questionId ?? 'q1',
      prompt: overrides.prompt ?? 'What drives spontaneous heat flow?',
      answer: overrides.answer ?? 'Temperature difference from hotter to colder body.',
      evidence: {
        blockId: 'b1',
        quote: 'Heat flows spontaneously from a hotter body to a colder body.',
        start: 0,
        end: 64,
      },
      documentId: overrides.documentId ?? pdfWithProgress.id,
      page: overrides.page ?? 12,
      revision: overrides.revision ?? 'rev-1',
    },
    createdAt,
  );
}

test('resolveClockMs supports epoch ms and ISO strings deterministically', () => {
  assert.equal(resolveClockMs(CLOCK_DUE), CLOCK_DUE);
  assert.equal(resolveClockMs(new Date(CLOCK_DUE).toISOString()), CLOCK_DUE);
});

test('projectReviewPlan handles empty data and zero recall evidence without fake percentages', () => {
  const result = projectReviewPlan({
    entries: [],
    mastery: [],
    cards: [],
    blocks: [],
    now: CLOCK_DUE,
  });

  assert.equal(result.totalUniqueCount, 0);
  assert.equal(result.overflowCount, 0);
  assert.equal(result.staleCardCount, 0);
  assert.equal(result.recall.delayedAccuracy, null);
  assert.equal(result.recall.hasDelayedEvidence, false);
  assert.equal(result.recall.delayedLabel, 'No delayed recall attempts yet');
  assert.equal(result.recall.delayedLabel.includes('%'), false);
  assert.equal(result.recall.firstDelayedLabel, 'No reviewed cards yet');
});

test('projectReviewPlan filters stale cards, removed-doc mastery, and removed-doc blocks', () => {
  const validCard = makeTestCard({ questionId: 'q-valid', documentId: pdfWithProgress.id, page: 12, revision: 'rev-1' });
  const removedDocCard = makeTestCard({ questionId: 'q-removed', documentId: 'doc-removed-999' });
  const outdatedRevCard = makeTestCard({ questionId: 'q-old-rev', documentId: pdfWithProgress.id, page: 12, revision: 'rev-old' });
  const invalidCard = { id: '', prompt: '', answer: '', documentId: pdfWithProgress.id, page: -1, dueAt: NaN } as unknown as ReviewCard;

  const result = projectReviewPlan({
    entries: [pdfWithProgress, notesEntry],
    mastery: validMastery,
    cards: [validCard, removedDocCard, outdatedRevCard, invalidCard],
    blocks: orderedBlocks,
    activeRevisions: { [`${pdfWithProgress.id}:12`]: 'rev-1' },
    now: CLOCK_DUE,
  });

  assert.equal(result.dueCards.length, 1);
  assert.equal(result.dueCards[0].id, validCard.id);
  assert.equal(result.staleCardCount, 3);
  assert.deepEqual(
    result.staleCards.map((item) => item.reason).sort(),
    ['invalid-card', 'removed-document', 'revision-mismatch'],
  );
  // validMastery has 2 records whose docId is not in [pdfWithProgress, notesEntry]: doc-pdf-2 and doc-removed-999
  assert.equal(result.excludedStaleMasteryCount, 2);
  // orderedBlocks has b-kannada (doc-pdf-2 not in entries) and b-deleted-doc (doc-removed-999)
  assert.equal(result.excludedStaleBlockCount, 2);
});

test('projectReviewPlan orders exam-tomorrow items first, then due recall, weak concepts, and remaining blocks', () => {
  const normalDue = makeTestCard({ questionId: 'q-normal', documentId: pdfWithProgress.id, prompt: 'Normal card' }, CLOCK_BASE - DAY_MS);
  const examDue = makeTestCard({ questionId: 'q-exam', documentId: notesEntry.id, prompt: 'Exam card' }, CLOCK_BASE);

  const result = projectReviewPlan({
    entries: [pdfWithProgress, notesEntry],
    mastery: validMastery,
    cards: [normalDue, examDue],
    blocks: [
      {
        id: 'blk-normal',
        dayIndex: 0,
        date: '2026-12-26',
        label: 'Read chapter 3',
        docId: pdfWithProgress.id,
        kind: 'reading',
        minutes: 30,
        detail: 'Normal reading',
        priority: 'normal',
      },
      {
        id: 'blk-exam',
        dayIndex: 0,
        date: '2026-12-26',
        label: 'Rapid recap notes',
        docId: notesEntry.id,
        kind: 'recall',
        minutes: 20,
        detail: 'Exam tomorrow recap',
        priority: 'high',
      },
      {
        id: 'blk-break',
        dayIndex: 0,
        date: '2026-12-26',
        label: 'Short break',
        kind: 'break',
        minutes: 10,
        detail: 'Stretch',
        priority: 'normal',
      },
    ],
    now: CLOCK_DUE,
    examTomorrowDocIds: [notesEntry.id],
  });

  const order = result.scheduledItems.map((item) => `${item.priority}:${item.kind}:${item.title}`);
  assert.equal(order[0], 'exam-tomorrow:due-card:Exam card');
  assert.equal(order[1], 'exam-tomorrow:weak-concept:Revise: ऊष्मा संतुलन');
  assert.equal(order[2], 'exam-tomorrow:study-block:Rapid recap notes');
  assert.equal(order[3], 'due-recall:due-card:Normal card');
  assert.equal(order[4], 'weak-concept:weak-concept:Revise: Entropy production');
  assert.equal(order[5], 'scheduled-block:study-block:Read chapter 3');
  assert.equal(order[6], 'scheduled-block:study-block:Short break');
});

test('projectReviewPlan deduplicates duplicate cards/weak topics and enforces dailyCapacity with overflowCount', () => {
  const card1 = makeTestCard({ questionId: 'q-dup', documentId: pdfWithProgress.id, revision: 'rev-1', prompt: 'Unique question 1' });
  const card1Dup = makeTestCard({ questionId: 'q-dup', documentId: pdfWithProgress.id, revision: 'rev-2', prompt: 'Unique question 1' });
  const card2 = makeTestCard({ questionId: 'q-2', documentId: pdfWithProgress.id, prompt: 'Unique question 2' });
  const cardsSnapshot = [card1, card1Dup, card2];

  const dupBlock = {
    id: 'b-dup-weak',
    dayIndex: 0,
    date: '2026-12-26',
    label: 'Revise: Entropy production',
    docId: pdfWithProgress.id,
    kind: 'review' as const,
    minutes: 25,
    detail: 'Duplicates weak concept',
    priority: 'high' as const,
  };

  const result = projectReviewPlan({
    entries: [pdfWithProgress],
    mastery: validMastery.filter((m) => m.docId === pdfWithProgress.id),
    cards: cardsSnapshot,
    blocks: [dupBlock],
    now: CLOCK_DUE,
    dailyCapacity: 2,
  });

  // 2 unique cards + 1 weak concept = 3 unique total (card1Dup & dupBlock collapsed)
  assert.equal(result.deduplicatedCount, 2);
  assert.equal(result.totalUniqueCount, 3);
  assert.equal(result.dailyCapacity, 2);
  assert.equal(result.scheduledItems.length, 2);
  assert.equal(result.overflowCount, 1);
  assert.equal(result.overflowItems.length, 1);
  assert.equal(result.overflowItems[0].kind, 'weak-concept');
  assert.equal(cardsSnapshot.length, 3);
});

test('summarizeHonestRecall computes accurate counts and separates immediate retries', () => {
  const summary = summarizeHonestRecall({
    totalCards: 4,
    dueCards: 1,
    newCards: 1,
    reviewedCards: 3,
    lapsedCards: 1,
    delayedAttempts: 4,
    delayedCorrect: 3,
    firstDelayedCorrect: 2,
    immediateRetries: 2,
    immediateCorrect: 2,
  });

  assert.equal(summary.hasDelayedEvidence, true);
  assert.equal(summary.delayedAccuracy, 0.75);
  assert.equal(summary.delayedLabel, '3 / 4 delayed recall answers correct');
  assert.equal(summary.firstDelayedLabel, '2 / 3 cards right on first delayed try');
  assert.equal(summary.immediateRetryLabel, '2 / 2 immediate retries (separate from delayed recall)');
});
