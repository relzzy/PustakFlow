import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildStudyPlan, daysBetweenIso } from '../lib/study-plan';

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
