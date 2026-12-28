import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WHOLE_DOC_PAGES_PER_BATCH,
  actionLabel,
  actionToLessonMode,
  buildWholeDocBatchRanges,
  buildWholeDocPassage,
  nextBatchCtaLabel,
  pageFromBlockId,
} from '../lib/whole-doc-study';
import { lessonBlockIdPattern, lessonMaxBlocks, lessonMaxInput } from '../lib/lesson';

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

test('buildWholeDocPassage includes a full 16-page PDF verbatim under the 50-page batch budget', () => {
  const pages = Array.from({ length: 16 }, (_, idx) => ({
    page: idx + 1,
    blockId: `p${idx + 1}-b0`,
    text: `Page ${idx + 1} content: ` + 'database keys candidate super foreign primary '.repeat(45),
  }));

  const result = buildWholeDocPassage({
    docId: 'doc-16',
    revision: 'pdf-p1-16-of-16',
    pages,
    totalDocPages: 16,
    startPage: 1,
    endPage: 16,
  });

  assert.equal(result.passage.truncated, false);
  assert.equal(result.passage.parts.length, 16);
  assert.equal(result.pagesCovered.length, 16);
  assert.equal(result.hasMorePages, false);
  assert.equal(result.nextRange, undefined);
  assert.equal(result.prevRange, undefined);
  assert.ok(result.sampledChars <= lessonMaxInput);
  for (const part of result.passage.parts) {
    assert.match(part.id, lessonBlockIdPattern);
  }
});

test('buildWholeDocPassage includes all 38 pages (~58k chars) verbatim without skipping pages', () => {
  const chunk = 'feature engineering selection extraction polynomial interaction pca '.repeat(22);
  const pages = Array.from({ length: 38 }, (_, idx) => ({
    page: idx + 1,
    blockId: `p${idx + 1}-b0`,
    text: `Page ${idx + 1}: ${chunk}`,
  }));

  const result = buildWholeDocPassage({
    docId: 'doc-38',
    revision: 'pdf-p1-38-of-38',
    pages,
    totalDocPages: 38,
    startPage: 1,
    endPage: 38,
  });

  assert.ok(result.totalChars > 55000 && result.totalChars < 65000, `Got ${result.totalChars} chars`);
  assert.equal(result.passage.truncated, false);
  assert.equal(result.pagesCovered.length, 38);
  assert.equal(result.pagesCovered[0], 1);
  assert.equal(result.pagesCovered.at(-1), 38);
  assert.equal(result.ranges.length, 1);
  assert.equal(result.hasMorePages, false);
});

test('buildWholeDocBatchRanges splits 120-page PDFs into 50-page batches with clear CTA labels', () => {
  assert.equal(WHOLE_DOC_PAGES_PER_BATCH, 50);
  const ranges = buildWholeDocBatchRanges(120);
  assert.deepEqual(
    ranges.map((r) => [r.startPage, r.endPage, r.label]),
    [
      [1, 50, '1–50'],
      [51, 100, '51–100'],
      [101, 120, '101–120'],
    ],
  );

  assert.equal(
    nextBatchCtaLabel('visual', ranges[1]),
    'Visual diagram for pages 51–100 (next 50 pages)',
  );
  assert.equal(
    nextBatchCtaLabel('explanation', ranges[1]),
    'Explain pages 51–100 (next 50 pages)',
  );
  assert.equal(
    nextBatchCtaLabel('exam', ranges[1]),
    'Exam ready for pages 51–100 (next 50 pages)',
  );
  assert.equal(
    nextBatchCtaLabel('quiz', ranges[2]),
    'Quiz on pages 101–120 (remaining 20 pages)',
  );

  const makeSlice = (start: number, end: number) =>
    Array.from({ length: end - start + 1 }, (_, i) => ({
      page: start + i,
      blockId: `p${start + i}-b0`,
      text: `Content for page ${start + i}.`,
    }));

  const batch1 = buildWholeDocPassage({
    docId: 'doc-120',
    revision: 'pdf-p1-50-of-120',
    pages: makeSlice(1, 50),
    totalDocPages: 120,
    startPage: 1,
    endPage: 50,
  });
  assert.equal(batch1.batchIndex, 0);
  assert.equal(batch1.hasMorePages, true);
  assert.equal(batch1.prevRange, undefined);
  assert.deepEqual(batch1.nextRange, ranges[1]);

  const batch2 = buildWholeDocPassage({
    docId: 'doc-120',
    revision: 'pdf-p51-100-of-120',
    pages: makeSlice(51, 100),
    totalDocPages: 120,
    startPage: 51,
    endPage: 100,
  });
  assert.equal(batch2.batchIndex, 1);
  assert.equal(batch2.hasMorePages, true);
  assert.deepEqual(batch2.prevRange, ranges[0]);
  assert.deepEqual(batch2.nextRange, ranges[2]);

  const batch3 = buildWholeDocPassage({
    docId: 'doc-120',
    revision: 'pdf-p101-120-of-120',
    pages: makeSlice(101, 120),
    totalDocPages: 120,
    startPage: 101,
    endPage: 120,
  });
  assert.equal(batch3.batchIndex, 2);
  assert.equal(batch3.hasMorePages, false);
  assert.deepEqual(batch3.prevRange, ranges[1]);
  assert.equal(batch3.nextRange, undefined);
});

test('buildWholeDocPassage trims a dense 50-page batch over 90,000 chars while representing all 50 pages', () => {
  const dense = 'normalization bcnf functional dependency decomposition join '.repeat(45);
  const pages = Array.from({ length: 50 }, (_, idx) => ({
    page: idx + 1,
    blockId: `p${idx + 1}-b0`,
    text: `Page ${idx + 1}: ${dense}`,
  }));

  const result = buildWholeDocPassage({
    docId: 'doc-dense-50',
    revision: 'pdf-p1-50-of-50',
    pages,
    totalDocPages: 50,
    startPage: 1,
    endPage: 50,
  });

  assert.ok(result.totalChars > lessonMaxInput);
  assert.equal(result.passage.truncated, true);
  assert.ok(result.sampledChars <= lessonMaxInput, `Expected <= ${lessonMaxInput}, got ${result.sampledChars}`);
  assert.ok(result.passage.parts.length <= lessonMaxBlocks);
  assert.equal(result.pagesCovered.length, 50, 'All 50 pages should stay represented');
  assert.equal(result.pagesCovered[0], 1);
  assert.equal(result.pagesCovered.at(-1), 50);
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
