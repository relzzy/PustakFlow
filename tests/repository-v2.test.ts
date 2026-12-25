import { test } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { randomUUID } from 'node:crypto';
import * as store from '../lib/repository';
import { version } from '../lib/source';
import type { VerifiedLesson } from '../lib/lesson';

const sampleLesson: VerifiedLesson = {
  title: 'Test Lesson',
  summary: 'Summary text.',
  sections: [
    {
      heading: 'Idea',
      explanation: 'Explanation text.',
      citations: [{ blockId: 'p1-b0', quote: 'Source quote', start: 0, end: 12 }],
    },
  ],
  terms: [],
  table: null,
  equations: [],
  diagram: {
    kind: 'flowchart',
    nodes: [
      {
        id: 'n1',
        label: 'Step 1',
        summary: 'First step.',
        citation: { blockId: 'p1-b0', quote: 'Source', start: 0, end: 6 },
      },
      {
        id: 'n2',
        label: 'Step 2',
        summary: 'Second step.',
        citation: { blockId: 'p1-b0', quote: 'quote', start: 7, end: 12 },
      },
    ],
    edges: [{ id: 'e1', from: 'n1', to: 'n2', label: null }],
  },
};

test('IndexedDB v2 caches lessons, invalidates on correction, tracks mastery, and cleans up on erase', async () => {
  const id = randomUUID();
  await store.insert(
    { id, hash: id, title: 'Stats', kind: 'PDF', created: Date.now() },
    new Blob(['pdf']),
    new AbortController().signal,
  );
  const page = { number: 1, local: version('Source quote', 1, 'local-1') };
  await store.writePage(id, page, 'local');

  // Cache lesson & verify hit.
  await store.cachedLesson(id, 1, 'lesson-key', 'local-1', {
    lesson: sampleLesson,
    model: 'deepseekv4.1-flash-1214',
    mode: 'visual',
    language: 'en',
    revision: 'local-1',
    createdAt: Date.now(),
  });
  const hit = await store.cachedLesson(id, 1, 'lesson-key', 'local-1');
  assert.equal(hit?.lesson.title, 'Test Lesson');

  // Page correction invalidates cached lesson & fences stale writes.
  await store.writePage(
    id,
    { ...page, correction: version('Updated text', 1, 'rev-2') },
    'correction',
  );
  assert.equal(await store.cachedLesson(id, 1, 'lesson-key', 'rev-2'), undefined);
  assert.equal(
    await store.cachedLesson(id, 1, 'lesson-key', 'local-1', {
      lesson: sampleLesson,
      model: 'm',
      mode: 'visual',
      language: 'en',
      revision: 'local-1',
      createdAt: Date.now(),
    }),
    undefined,
  );

  // Record quiz attempts & mastery updates.
  await store.recordAttempt(id, {
    id: 'a1',
    page: 1,
    concept: 'Regression',
    questionId: 'q1',
    correct: false,
    chosenIndex: 2,
    ts: Date.now(),
  });
  const updated = await store.recordAttempt(id, {
    id: 'a2',
    page: 1,
    concept: 'Regression',
    questionId: 'q2',
    correct: true,
    chosenIndex: 0,
    ts: Date.now(),
  });
  assert.equal(updated?.hits, 1);
  assert.equal(updated?.misses, 1);

  await store.saveAdaptNote(id, 'Regression', {
    simpleExplanation: 'A line showing average trend.',
    analogy: 'Like fitting a ruler through scattered dots.',
    takeaway: 'Trend line minimizes squared gaps.',
    quote: 'Source',
    blockId: 'p1-b0',
    page: 1,
    revision: 'rev-2',
  });
  const list = await store.listMastery(id);
  assert.equal(list.length, 1);
  assert.equal(list[0].adaptNote?.takeaway, 'Trend line minimizes squared gaps.');

  // Atomic erase cleans up lessons, attempts, and mastery.
  await store.erase(id);
  assert.deepEqual(await store.listMastery(id), []);
  assert.equal(
    await store.recordAttempt(id, {
      id: 'late',
      page: 1,
      concept: 'Regression',
      questionId: 'q3',
      correct: true,
      chosenIndex: 0,
      ts: Date.now(),
    }),
    undefined,
  );
});
