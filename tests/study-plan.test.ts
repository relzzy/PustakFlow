import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStudyPlan,
  daysBetweenIso,
  isSemanticWorkId,
  localIsoDay,
  parsePlanDestinationParams,
  validateHoursPerDay,
} from '../lib/study-plan';
import {
  parseStudyPlanPrefs,
  resolveEffectiveExamState,
} from '../lib/study-plan-store';
import { computeScopedSchedule } from '../lib/integration/adapters';
import type { ConceptMastery, Entry } from '../lib/repository';

test('buildStudyPlan returns empty result when no documents exist', () => {
  const result = buildStudyPlan({
    documents: [],
    startDate: '2026-12-25',
    examDate: '2026-12-30',
    hoursPerDay: 2,
    examTomorrow: false,
  });
  assert.equal(result.days.length, 0);
  assert.equal(result.totalStudyMinutes, 0);
});

test('buildStudyPlan prioritizes real weak quiz topics before normal reading', () => {
  const result = buildStudyPlan({
    documents: [
      { id: 'd1', title: 'Statistics', kind: 'PDF', pageCount: 120, currentPage: 20 },
      { id: 'd2', title: 'Linear Algebra', kind: 'PDF', pageCount: 80, currentPage: 1 },
    ],
    weakTopics: [
      { docId: 'd2', concept: 'Eigenvalues', accuracy: 0.35 },
      { docId: 'd1', concept: 'Regression', accuracy: 0.65 },
    ],
    startDate: '2026-12-25',
    examDate: '2026-12-28',
    hoursPerDay: 2,
    examTomorrow: false,
  });

  assert.equal(result.totalDays, daysBetweenIso('2026-12-25', '2026-12-28'));
  const firstBlock = result.days[0].blocks[0];
  assert.equal(firstBlock.label, 'Revise: Eigenvalues');
  assert.equal(firstBlock.priority, 'high');
  assert.equal(result.days[0].blocks[2].label, 'Revise: Regression');
  assert.equal(result.days[0].blocks.at(-1)?.kind, 'recall');
});

test('buildStudyPlan compresses into one focused day in examTomorrow mode', () => {
  const result = buildStudyPlan({
    documents: [{ id: 'd1', title: 'AI Notes', kind: 'Notes' }],
    startDate: '2026-12-25',
    examDate: '2027-01-10',
    hoursPerDay: 3,
    examTomorrow: true,
  });

  assert.equal(result.emergency, true);
  assert.equal(result.totalDays, 1);
  assert.equal(result.days.length, 1);
  assert.ok(result.days[0].totalStudyMinutes >= 120);
  assert.equal(result.days[0].blocks.at(-1)?.label, 'Final self-test & key formulas');
});

test('buildStudyPlan clamps invalid hours safely and caps horizon at 30 days', () => {
  const result = buildStudyPlan({
    documents: [{ id: 'd1', title: 'Physics', kind: 'TXT' }],
    startDate: '2026-12-25',
    examDate: '2027-06-01',
    hoursPerDay: Number.NaN,
    examTomorrow: false,
  });
  assert.equal(result.totalDays, 30);
  assert.ok(result.days[0].totalStudyMinutes > 0);
});

test('QA-02: changing budget or switching to emergency sprint never pre-checks a new recap block', () => {
  const docs = [{ id: 'doc-notes', title: 'QA - Water cycle', kind: 'Notes' as const, wordCount: 27060 }]; // ~123 min
  const normal2h = buildStudyPlan({
    documents: docs,
    startDate: '2026-12-26',
    examDate: '2027-01-02',
    hoursPerDay: 2,
    examTomorrow: false,
  });
  const firstBlockId = normal2h.days[0].blocks[0].id;
  assert.equal(normal2h.days[0].blocks[0].minutes, 45);
  const completed = new Set([firstBlockId]);

  // Reduce to 0.5 hours -> 30-min block is different workload, must NOT inherit completion.
  const reduced30m = buildStudyPlan({
    documents: docs,
    startDate: '2026-12-26',
    examDate: '2027-01-02',
    hoursPerDay: 0.5,
    examTomorrow: false,
  });
  const total30m = reduced30m.days.reduce(
    (sum, d) => sum + d.blocks.filter((b) => b.kind !== 'break').length,
    0,
  );
  const done30m = reduced30m.days.reduce(
    (sum, d) => sum + d.blocks.filter((b) => b.kind !== 'break' && completed.has(b.id)).length,
    0,
  );
  assert.ok(total30m > 0);
  assert.equal(done30m, 0, '30-minute block must not inherit completion from 45-minute block');

  // Enable exam tomorrow -> rapid recap must start unchecked (0/1).
  const sprint = buildStudyPlan({
    documents: docs,
    startDate: '2026-12-26',
    examDate: '2027-01-02',
    hoursPerDay: 0.5,
    examTomorrow: true,
  });
  const sprintActionBlocks = sprint.days.flatMap((d) => d.blocks.filter((b) => b.kind !== 'break'));
  assert.equal(sprintActionBlocks.length, 1);
  assert.equal(
    sprintActionBlocks.filter((b) => completed.has(b.id)).length,
    0,
    'Emergency rapid recap must not start already completed',
  );

  // Restore original plan -> original checkmark is recovered!
  const restored = buildStudyPlan({
    documents: docs,
    startDate: '2026-12-26',
    examDate: '2027-01-02',
    hoursPerDay: 2,
    examTomorrow: false,
  });
  assert.equal(completed.has(restored.days[0].blocks[0].id), true);
});

test('QA-02: semantic IDs stay stable across library reordering, title rename, and reader position change', () => {
  const docA = { id: 'doc-a', title: 'QA - Water cycle', kind: 'PDF' as const, pageCount: 20, currentPage: 1 };
  const docB = { id: 'doc-b', title: 'QA plain text', kind: 'TXT' as const, wordCount: 5000 };

  const plan1 = buildStudyPlan({
    documents: [docA, docB],
    startDate: '2026-12-26',
    examDate: '2027-01-02',
    hoursPerDay: 2,
    examTomorrow: false,
  });

  // Reorder, rename docA, move reader position to page 4.
  const plan2 = buildStudyPlan({
    documents: [
      { ...docB, title: 'Renamed TXT' },
      { ...docA, title: 'Renamed Water Cycle', currentPage: 4 },
    ],
    startDate: '2026-12-26',
    examDate: '2027-01-02',
    hoursPerDay: 2,
    examTomorrow: false,
  });

  const ids1 = plan1.days.flatMap((d) => d.blocks.filter((b) => b.kind !== 'break').map((b) => b.id)).sort();
  const ids2 = plan2.days.flatMap((d) => d.blocks.filter((b) => b.kind !== 'break').map((b) => b.id)).sort();
  assert.deepEqual(ids1, ids2);
});

test('QA-02: recall blocks for different documents have distinct semantic IDs', () => {
  const p1 = buildStudyPlan({
    documents: [{ id: 'doc-1', title: 'One', kind: 'PDF', pageCount: 10 }],
    startDate: '2026-12-26',
    examDate: '2026-12-27',
    hoursPerDay: 2,
    examTomorrow: false,
  });
  const p2 = buildStudyPlan({
    documents: [{ id: 'doc-2', title: 'Two', kind: 'PDF', pageCount: 10 }],
    startDate: '2026-12-26',
    examDate: '2026-12-27',
    hoursPerDay: 2,
    examTomorrow: false,
  });
  const recall1 = p1.days[0].blocks.find((b) => b.kind === 'recall');
  const recall2 = p2.days[0].blocks.find((b) => b.kind === 'recall');
  assert.ok(recall1 && recall2);
  assert.notEqual(recall1.id, recall2.id, 'Recall IDs must distinguish different documents');
});

test('QA-01: 0.5-hour budget stays strictly within 30 minutes including breaks', () => {
  const plan = buildStudyPlan({
    documents: [{ id: 'doc-notes', title: 'QA - Water cycle', kind: 'Notes', wordCount: 27060 }],
    startDate: '2026-12-26',
    examDate: '2027-01-02',
    hoursPerDay: 0.5,
    examTomorrow: false,
  });
  for (const day of plan.days) {
    const totalWithBreaks = day.blocks.reduce((sum, b) => sum + b.minutes, 0);
    assert.ok(totalWithBreaks <= 30, `Day ${day.date} exceeded 30 min: ${totalWithBreaks}`);
  }
});

test('QA-01: computeScopedSchedule respects explicit selection, ignores new imports, and detects exhausted selection', () => {
  const notes: Entry = { id: 'doc-notes', hash: 'h1', title: 'QA - Water cycle', kind: 'Notes', created: 1 };
  const pdf: Entry = { id: 'doc-pdf', hash: 'h2', title: 'FlowQA', kind: 'PDF', created: 2, count: 4 };
  const txt: Entry = { id: 'doc-txt', hash: 'h3', title: 'QA plain text', kind: 'TXT', created: 3 };
  const mastery: ConceptMastery[] = [
    { docId: 'doc-pdf', concept: 'Cloud formation', hits: 0, misses: 2, lastSeen: 100 },
  ];

  // Select only notes, 0.5 hours
  const prefsOnlyNotes = {
    examDate: '2027-01-02',
    hoursPerDay: 0.5,
    examTomorrow: false,
    selectionMode: 'explicit' as const,
    selectedIds: ['doc-notes'],
    completedWorkIds: [],
  };
  const s1 = computeScopedSchedule({
    entries: [notes, pdf, txt],
    mastery,
    prefs: prefsOnlyNotes,
    todayIso: '2026-12-26',
  });
  assert.deepEqual(s1.activeIds, ['doc-notes']);
  assert.ok(s1.todayBlocks.every((b) => b.kind === 'break' || b.docId === 'doc-notes'));
  assert.ok((s1.todayDay?.totalScheduledMinutes ?? 0) <= 30);
  assert.equal(s1.plan.scheduledWeakConceptCount, 0);
  assert.equal(s1.outsideScopeWeakCount, 1);

  // Importing a new document must NOT expand explicit selection!
  const imported: Entry = { id: 'doc-new', hash: 'h4', title: 'New Import', kind: 'TXT', created: 4 };
  const sImported = computeScopedSchedule({
    entries: [notes, pdf, txt, imported],
    mastery,
    prefs: prefsOnlyNotes,
    todayIso: '2026-12-26',
  });
  assert.deepEqual(sImported.activeIds, ['doc-notes']);
  assert.equal(sImported.todayBlocks.some((b) => b.docId === 'doc-new'), false);

  // Removing all explicitly selected docs must report selectionExhausted instead of falling back!
  const sExhausted = computeScopedSchedule({
    entries: [pdf, txt],
    mastery,
    prefs: prefsOnlyNotes,
    todayIso: '2026-12-26',
  });
  assert.equal(sExhausted.selectionExhausted, true);
  assert.equal(sExhausted.activeIds.length, 0);
  assert.equal(sExhausted.todayBlocks.length, 0);
});

test('QA-02: idempotent v1->v2 migration preserves legacy IDs as inactive history', () => {
  const legacyRaw = JSON.stringify({
    examDate: '2027-01-02',
    hoursPerDay: 2,
    examTomorrow: false,
    selectedIds: ['doc-notes'],
    completedIds: ['2026-12-26-b0-doc-notes', '2026-12-26-recall'],
  });
  const first = parseStudyPlanPrefs(legacyRaw, '2026-12-26');
  assert.equal(first.migration.migratedFromV1, true);
  assert.equal(first.prefs.v, 2);
  assert.equal(first.prefs.selectionMode, 'explicit');
  assert.deepEqual(first.prefs.selectedIds, ['doc-notes']);
  assert.equal(first.prefs.completedWorkIds.length, 0);
  assert.deepEqual(first.prefs.legacyCompletedIds, ['2026-12-26-b0-doc-notes', '2026-12-26-recall']);

  // Second migration pass must be strictly idempotent.
  const second = parseStudyPlanPrefs(JSON.stringify(first.prefs), '2026-12-26');
  assert.equal(second.migration.migratedFromV1, false);
  assert.deepEqual(second.prefs, first.prefs);

  // Semantic IDs stay active.
  const sampleSemantic = 'sp2|2026-12-26|first-read|doc-notes|t:1-5@0-1000|r:def|m:45|n:1';
  assert.equal(isSemanticWorkId(sampleSemantic), true);
  const withSemantic = parseStudyPlanPrefs(
    JSON.stringify({ ...first.prefs, completedWorkIds: [sampleSemantic] }),
    '2026-12-26',
  );
  assert.deepEqual(withSemantic.prefs.completedWorkIds, [sampleSemantic]);
});

test('QA-03: emergency sprint targets tomorrow, preserves regular date, and expires after midnight', () => {
  const active = resolveEffectiveExamState(
    { examDate: '2027-01-02', examTomorrow: true, sprintDate: '2026-12-26' },
    '2026-12-26',
  );
  assert.equal(active.emergencyActive, true);
  assert.equal(active.sprintExpired, false);
  assert.equal(active.effectiveExamDate, '2026-12-27');

  // After midnight (2026-12-27), sprint must expire cleanly instead of rolling forward forever.
  const afterMidnight = resolveEffectiveExamState(
    { examDate: '2027-01-02', examTomorrow: true, sprintDate: '2026-12-26' },
    '2026-12-27',
  );
  assert.equal(afterMidnight.emergencyActive, false);
  assert.equal(afterMidnight.sprintExpired, true);
  assert.equal(afterMidnight.effectiveExamDate, '2027-01-02');
});

test('QA-04: horizon caps at 30 days with inclusive end date, full countdown, and same-day support', () => {
  const capped = buildStudyPlan({
    documents: [{ id: 'd1', title: 'Notes', kind: 'Notes', wordCount: 50000 }],
    startDate: '2026-12-26',
    examDate: '2027-06-26',
    hoursPerDay: 2,
    examTomorrow: false,
  });
  assert.equal(capped.totalDays, 30);
  assert.equal(capped.isHorizonCapped, true);
  assert.equal(capped.windowStartDate, '2026-12-26');
  assert.equal(capped.windowEndDate, '2027-01-24');
  assert.equal(capped.daysUntilExam, 182);

  const sameDay = buildStudyPlan({
    documents: [{ id: 'd1', title: 'Notes', kind: 'Notes', wordCount: 5000 }],
    startDate: '2026-12-26',
    examDate: '2026-12-26',
    hoursPerDay: 2,
    examTomorrow: false,
  });
  assert.equal(sameDay.totalDays, 1);
  assert.equal(sameDay.isSameDayExam, true);
  assert.equal(sameDay.daysUntilExam, 0);
});

test('QA-05: validateHoursPerDay enforces 0.5-12 in 0.5 steps and preserves classic 2h 7-day totals', () => {
  assert.equal(validateHoursPerDay('').ok, false);
  assert.equal(validateHoursPerDay('   ').ok, false);
  assert.equal(validateHoursPerDay(0).ok, false);
  assert.equal(validateHoursPerDay(15).ok, false);
  assert.equal(validateHoursPerDay(Number.NaN).ok, false);
  assert.equal(validateHoursPerDay(Infinity).ok, false);
  assert.equal(validateHoursPerDay(1.3).ok, false);
  assert.deepEqual(validateHoursPerDay(0.5), { ok: true, value: 0.5 });
  assert.deepEqual(validateHoursPerDay('2.5'), { ok: true, value: 2.5 });
  assert.deepEqual(validateHoursPerDay(12), { ok: true, value: 12 });

  // Classic 2-hour 7-day case with plenty of material: 45 + 40 reading, 20 recall, 15 break = 105 study/day -> 735 total.
  const bigDoc = { id: 'big', title: 'Full Text', kind: 'PDF' as const, pageCount: 600 };
  const plan = buildStudyPlan({
    documents: [bigDoc],
    startDate: '2026-12-26',
    examDate: '2027-01-02',
    hoursPerDay: 2,
    examTomorrow: false,
  });
  assert.equal(plan.totalDays, 7);
  assert.equal(plan.days[0].blocks.map((b) => `${b.kind}:${b.minutes}`).join(','), 'reading:45,break:15,reading:40,recall:20');
  assert.equal(plan.totalStudyMinutes, 735);
  assert.equal(plan.totalBreakMinutes, 105);
  assert.equal(plan.totalScheduledMinutes, 840);
  assert.equal(plan.totalUnallocatedMinutes, 0);
});

test('QA-06: real-work pacing avoids 595-min looping for 123-min notes and leaves short TXT unallocated', () => {
  // 123-min notes: ~27,060 words at 220 wpm.
  const notes123 = {
    id: 'notes-123',
    title: 'QA - Water cycle',
    kind: 'Notes' as const,
    wordCount: 27060,
    charCount: 150408,
  };
  const plan = buildStudyPlan({
    documents: [notes123],
    startDate: '2026-12-26',
    examDate: '2027-01-02',
    hoursPerDay: 2,
    examTomorrow: false,
  });
  const firstReadMinutes = plan.days
    .flatMap((d) => d.blocks)
    .filter((b) => b.activity === 'first-read')
    .reduce((sum, b) => sum + b.minutes, 0);
  assert.equal(firstReadMinutes, 123, 'First-read minutes must match the 123-minute document');
  assert.ok(plan.totalUnallocatedMinutes > 0, 'Remaining days must leave unused time unallocated');

  // 1-min TXT must NOT be padded!
  const shortTxt = { id: 'short-txt', title: 'QA plain text', kind: 'TXT' as const, wordCount: 120 };
  const shortPlan = buildStudyPlan({
    documents: [shortTxt],
    startDate: '2026-12-26',
    examDate: '2027-01-02',
    hoursPerDay: 2,
    examTomorrow: false,
  });
  const shortFirstRead = shortPlan.days
    .flatMap((d) => d.blocks)
    .filter((b) => b.activity === 'first-read')
    .reduce((sum, b) => sum + b.minutes, 0);
  assert.equal(shortFirstRead, 1);
  assert.ok(shortPlan.totalUnallocatedMinutes > 700);

  // Destination query validation
  assert.deepEqual(
    parsePlanDestinationParams(new URLSearchParams('page=2&endPage=4&from=plan')),
    { kind: 'pdf-page', startPage: 2, endPage: 4 },
  );
  assert.deepEqual(
    parsePlanDestinationParams(new URLSearchParams('start=100&end=500&pStart=2&pEnd=5&from=plan')),
    { kind: 'text-offset', startOffset: 100, endOffset: 500, startParagraph: 2, endParagraph: 5 },
  );
  assert.deepEqual(
    parsePlanDestinationParams(new URLSearchParams('page=-1')),
    { kind: 'invalid' },
  );
  assert.deepEqual(
    parsePlanDestinationParams(new URLSearchParams('start=50&end=10')),
    { kind: 'invalid' },
  );
  assert.deepEqual(
    parsePlanDestinationParams(new URLSearchParams('')),
    { kind: 'none' },
  );
});

test('localIsoDay formats local calendar day without UTC drift', () => {
  // Construct a local Date explicitly at 2026-12-27 00:15 local time.
  const d = new Date(2026, 11, 27, 0, 15, 0);
  assert.equal(localIsoDay(d), '2026-12-27');
});
