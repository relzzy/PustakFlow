import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  actionLabel,
  actionToLessonMode,
  buildWholeDocPassage,
  pageFromBlockId,
} from '../lib/whole-doc-study';
import { lessonBlockIdPattern } from '../lib/lesson';

test('actionToLessonMode maps each separate whole-document option accurately', () => {
  assert.equal(actionToLessonMode('visual'), 'visual');
  assert.equal(actionToLessonMode('explanation'), 'simplified');
  assert.equal(actionToLessonMode('exam'), 'exam');
  assert.equal(actionLabel('visual'), 'Visual diagram');
  assert.equal(actionLabel('explanation'), 'Explanation');
  assert.equal(actionLabel('exam'), 'Exam ready');
  assert.equal(actionLabel('quiz'), 'Quiz');
});

test('buildWholeDocPassage includes full short documents verbatim with valid block IDs', () => {
  const result = buildWholeDocPassage({
    docId: 'doc-short',
    revision: 'whole-pdf-3',
    pages: [
      { page: 1, blockId: 'p1-b0', text: 'Unit 1 Database Keys overview.' },
      { page: 2, blockId: 'p2-b0', text: '   ' },
      { page: 3, blockId: 'p3-b0', text: 'Primary key uniquely identifies rows.' },
    ],
  });

  assert.equal(result.passage.truncated, false);
  assert.equal(result.passage.parts.length, 2);
  assert.deepEqual(result.pagesCovered, [1, 3]);
  assert.equal(result.totalPages, 3);
  for (const part of result.passage.parts) {
    assert.match(part.id, lessonBlockIdPattern);
  }
  assert.equal(pageFromBlockId('p3-b0', result.pageByBlockId), 3);
});

test('buildWholeDocPassage samples evenly across large PDFs within 3,200 chars / 24 blocks', () => {
  const pages = Array.from({ length: 16 }, (_, idx) => ({
    page: idx + 1,
    blockId: `p${idx + 1}-b0`,
    text: `Page ${idx + 1} content: ` + 'database keys candidate super foreign primary '.repeat(45),
  }));

  const result = buildWholeDocPassage({
    docId: 'doc-16',
    revision: 'whole-pdf-16',
    pages,
  });

  assert.equal(result.passage.truncated, true);
  assert.ok(result.sampledChars <= 3200, `Expected <= 3200 chars, got ${result.sampledChars}`);
  assert.ok(result.passage.parts.length <= 24);
  assert.equal(result.pagesCovered[0], 1, 'Must cover start of PDF');
  assert.equal(result.pagesCovered.at(-1), 16, 'Must cover end of PDF');
  assert.ok(result.pagesCovered.some((p) => p >= 6 && p <= 11), 'Must cover middle of PDF');
  for (const part of result.passage.parts) {
    assert.match(part.id, lessonBlockIdPattern);
  }
});

test('buildWholeDocPassage handles empty scanned PDFs honestly', () => {
  const result = buildWholeDocPassage({
    docId: 'doc-empty',
    revision: 'whole-pdf-2',
    pages: [
      { page: 1, blockId: 'p1-b0', text: '' },
      { page: 2, blockId: 'p2-b0', text: '   \n  ' },
    ],
  });
  assert.equal(result.passage.parts.length, 0);
  assert.ok(result.passage.error);
});

test('pageFromBlockId parses PDF block IDs safely', () => {
  assert.equal(pageFromBlockId('p12-b0'), 12);
  assert.equal(pageFromBlockId('s100-b0'), undefined);
  assert.equal(pageFromBlockId('invalid'), undefined);
});
