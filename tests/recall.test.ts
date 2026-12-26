import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_MS,
  REVIEW_INTERVALS_DAYS,
  createReviewCard,
  createReviewStore,
  dueCards,
  recallStats,
  reviewCardId,
  scheduleReview,
  type ReviewCard,
  type ReviewQuestionInput,
  type ReviewStorage,
} from '../lib/recall/index';

const BASE = Date.UTC(2026, 11, 26, 9, 0, 0);

const baseInput: ReviewQuestionInput = {
  questionId: 'q1',
  prompt: 'Heat flows from ___ to ___ objects.',
  answer: 'warm to cool',
  evidence: {
    blockId: 'p12-b0',
    quote: 'Heat flows from warm to cool objects.',
    start: 120,
    end: 158,
  },
  documentId: 'doc-1',
  page: 12,
  revision: 'local-1',
};

function createFakeStorage() {
  const map = new Map<string, string>();
  const storage: ReviewStorage = {
    async getItem(key) {
      return map.get(key) ?? null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
    async removeItem(key) {
      map.delete(key);
    },
  };
  return { map, storage };
}

test('createReviewCard keeps exact question, answer, evidence offsets and starts due tomorrow', () => {
  const card = createReviewCard(baseInput, BASE);
  assert.equal(card.id, reviewCardId(baseInput));
  assert.equal(card.questionId, 'q1');
  assert.equal(card.prompt, baseInput.prompt);
  assert.equal(card.answer, baseInput.answer);
  assert.deepEqual(card.evidence, baseInput.evidence);
  assert.equal(card.documentId, 'doc-1');
  assert.equal(card.page, 12);
  assert.equal(card.revision, 'local-1');
  assert.equal(card.dueAt, BASE + DAY_MS);
  assert.equal(card.createdAt, BASE);
  assert.equal(card.updatedAt, BASE);
  assert.equal(card.lastResult, null);
  assert.deepEqual(card.attemptIds, []);
  assert.deepEqual(card.attempts, []);
  assert.equal(card.stage, 0);
  assert.equal(card.lapses, 0);
  assert.equal(card.immediateRetries, 0);
  assert.equal(card.delayedAttempts, 0);
  assert.equal(card.correctDelayed, 0);
});

test('createReviewCard rejects missing fields, bad offsets and invalid timestamps', () => {
  assert.throws(() => createReviewCard({ ...baseInput, prompt: '   ' }, BASE), /prompt/);
  assert.throws(() => createReviewCard({ ...baseInput, answer: '' }, BASE), /answer/);
  assert.throws(() => createReviewCard({ ...baseInput, page: -1 }, BASE), /page/);
  assert.throws(
    () =>
      createReviewCard(
        { ...baseInput, evidence: { ...baseInput.evidence, end: baseInput.evidence.start } },
        BASE,
      ),
    /evidence\.end/,
  );
  assert.throws(() => createReviewCard(baseInput, Number.NaN), /timestamp/);
});

test('scheduleReview offers tomorrow, then 3 and 7 days after successes, next day on a miss', () => {
  assert.deepEqual([...REVIEW_INTERVALS_DAYS], [1, 3, 7, 7]);
  const card = createReviewCard(baseInput, BASE);
  const first = scheduleReview(card, 'correct', card.dueAt);
  assert.equal(first.stage, 1);
  assert.equal(first.dueAt, card.dueAt + 3 * DAY_MS);
  assert.equal(first.lastResult, 'correct');
  assert.equal(card.stage, 0, 'scheduleReview does not mutate the input card');

  const second = scheduleReview(first, 'correct', first.dueAt);
  assert.equal(second.stage, 2);
  assert.equal(second.dueAt, first.dueAt + 7 * DAY_MS);

  const third = scheduleReview(second, 'correct', second.dueAt);
  assert.equal(third.stage, 3);
  assert.equal(third.dueAt, second.dueAt + 7 * DAY_MS);

  const fourth = scheduleReview(third, 'correct', third.dueAt);
  assert.equal(fourth.stage, 3);
  assert.equal(fourth.dueAt, third.dueAt + 7 * DAY_MS);

  const missed = scheduleReview(third, 'incorrect', third.dueAt);
  assert.equal(missed.stage, 0);
  assert.equal(missed.dueAt, third.dueAt + DAY_MS);
  assert.equal(missed.lastResult, 'incorrect');
});

test('dueCards includes cards at their due instant and sorts by due time then id', () => {
  const a = createReviewCard(baseInput, BASE);
  const b = createReviewCard({ ...baseInput, questionId: 'q2' }, BASE + 1000);
  const c = createReviewCard({ ...baseInput, questionId: 'q3' }, BASE - DAY_MS);
  const input = [a, b, c];
  assert.deepEqual(dueCards(input, BASE + DAY_MS - 1).map((card) => card.questionId), ['q3']);
  assert.deepEqual(dueCards(input, BASE + DAY_MS).map((card) => card.questionId), ['q3', 'q1']);
  assert.deepEqual(dueCards(input, BASE + DAY_MS + 1000).map((card) => card.questionId), [
    'q3',
    'q1',
    'q2',
  ]);
  assert.deepEqual(input.map((card) => card.questionId), ['q1', 'q2', 'q3']);
});

test('store uses an injectable clock and separates immediate retries from delayed answers', async () => {
  let now = BASE;
  const store = createReviewStore({ namespace: 'user-a', memoryOnly: true, clock: () => now });
  const saved = await store.save(baseInput);
  assert.equal(saved.dueAt, BASE + DAY_MS);
  assert.deepEqual(await store.listDue(), []);

  // Immediate retry before the card is due: recorded separately, schedule unchanged.
  now = BASE + 1000;
  const retry = await store.grade(saved.id, 'incorrect', { attemptId: 'retry-1' });
  assert.equal(retry.lastResult, null);
  assert.equal(retry.dueAt, saved.dueAt);
  assert.equal(retry.stage, 0);
  assert.equal(retry.immediateRetries, 1);
  assert.equal(retry.delayedAttempts, 0);
  assert.equal(retry.attempts[0].kind, 'immediate');
  assert.deepEqual(retry.attemptIds, ['retry-1']);

  const duplicate = await store.grade(saved.id, 'correct', { attemptId: 'retry-1' });
  assert.deepEqual(duplicate, retry, 'duplicate grade with the same attempt ID is a no-op');

  const retryCorrect = await store.grade(saved.id, 'correct', { attemptId: 'retry-2' });
  assert.equal(retryCorrect.lastResult, null);
  assert.equal(retryCorrect.immediateRetries, 2);
  assert.equal(retryCorrect.dueAt, saved.dueAt);

  // First unaided delayed answer at the due instant advances the schedule.
  now = saved.dueAt;
  const delayed = await store.grade(saved.id, 'correct', { attemptId: 'delayed-1' });
  assert.equal(delayed.lastResult, 'correct');
  assert.equal(delayed.stage, 1);
  assert.equal(delayed.dueAt, now + 3 * DAY_MS);
  assert.equal(delayed.delayedAttempts, 1);
  assert.equal(delayed.correctDelayed, 1);
  assert.equal(delayed.attempts.at(-1)?.kind, 'delayed');
  assert.deepEqual(delayed.attemptIds, ['retry-1', 'retry-2', 'delayed-1']);

  const duplicateDelayed = await store.grade(saved.id, 'incorrect', { attemptId: 'delayed-1' });
  assert.deepEqual(duplicateDelayed, delayed);

  await assert.rejects(
    () => store.grade(saved.id, 'correct', { attemptId: 'too-early', mode: 'delayed' }),
    /not due yet/,
  );
});

test('delayed misses return the card to tomorrow and lapses are counted', async () => {
  let now = BASE;
  const store = createReviewStore({ namespace: 'misses', memoryOnly: true, clock: () => now });
  const card = await store.save(baseInput);
  now = card.dueAt;
  const first = await store.grade(card.id, 'correct', { attemptId: 'd1' });
  assert.equal(first.stage, 1);
  now = first.dueAt;
  const missed = await store.grade(card.id, 'incorrect', { attemptId: 'd2' });
  assert.equal(missed.stage, 0);
  assert.equal(missed.dueAt, now + DAY_MS);
  assert.equal(missed.lastResult, 'incorrect');
  assert.equal(missed.lapses, 1);
  assert.equal(missed.delayedAttempts, 2);
  assert.equal(missed.correctDelayed, 1);
});

test('duplicate saves are safe, including concurrent saves and changed content', async () => {
  const store = createReviewStore({ namespace: 'dupes', memoryOnly: true, clock: () => BASE });
  const [first, second] = await Promise.all([store.save(baseInput), store.save(baseInput)]);
  assert.equal(first.id, second.id);
  assert.deepEqual(first, second);
  assert.equal((await store.listAll()).length, 1);

  const changedPrompt = await store.save({ ...baseInput, prompt: 'Different prompt' });
  assert.equal(changedPrompt.prompt, baseInput.prompt, 'duplicate save keeps the existing card');
  assert.equal((await store.listAll()).length, 1);

  const newRevision = await store.save({ ...baseInput, revision: 'local-2' });
  assert.notEqual(newRevision.id, first.id);
  assert.equal((await store.listAll()).length, 2);
});

test('concurrent duplicate grades advance the schedule only once', async () => {
  let now = BASE;
  const store = createReviewStore({ namespace: 'concurrent', memoryOnly: true, clock: () => now });
  const card = await store.save(baseInput);
  now = card.dueAt;
  const [a, b] = await Promise.all([
    store.grade(card.id, 'correct', { attemptId: 'same-attempt' }),
    store.grade(card.id, 'correct', { attemptId: 'same-attempt' }),
  ]);
  assert.deepEqual(a, b);
  assert.equal(a.stage, 1);
  assert.equal(a.delayedAttempts, 1);
  assert.equal(a.attemptIds.length, 1);
  const stored = await store.get(card.id);
  assert.equal(stored?.stage, 1);
  assert.equal(stored?.attemptIds.length, 1);
});

test('invalidate removes edited revisions and purge removes deleted documents', async () => {
  const store = createReviewStore({ namespace: 'invalidate', memoryOnly: true, clock: () => BASE });
  const doc1Page1 = await store.save(baseInput);
  const doc1Page2 = await store.save({ ...baseInput, questionId: 'q2', page: 2 });
  const doc2Page1 = await store.save({
    ...baseInput,
    questionId: 'q3',
    documentId: 'doc-2',
    page: 1,
  });

  const removedOldRevision = await store.invalidate({
    documentId: 'doc-1',
    page: 12,
    revision: 'local-2',
  });
  assert.equal(removedOldRevision, 1);
  assert.equal(await store.get(doc1Page1.id), undefined);
  assert.ok(await store.get(doc1Page2.id));
  assert.ok(await store.get(doc2Page1.id));

  const removedPage = await store.invalidate({ documentId: 'doc-1', page: 2 });
  assert.equal(removedPage, 1);
  assert.equal(await store.get(doc1Page2.id), undefined);

  const purgedDocument = await store.invalidate({ documentId: 'doc-2' });
  assert.equal(purgedDocument, 1);
  assert.equal((await store.listAll()).length, 0);
});

test('remove and clear only affect the scoped store', async () => {
  const store = createReviewStore({ namespace: 'remove', memoryOnly: true, clock: () => BASE });
  const card = await store.save(baseInput);
  assert.equal(await store.remove(card.id), true);
  assert.equal(await store.remove(card.id), false);
  assert.equal((await store.listAll()).length, 0);
  await store.save(baseInput);
  await store.clear();
  assert.equal((await store.listAll()).length, 0);
});

test('reload, offline storage and two users stay isolated by namespace', async () => {
  const { map, storage } = createFakeStorage();
  const userA = createReviewStore({ namespace: 'user-a', storage, clock: () => BASE });
  const saved = await userA.save(baseInput);
  assert.equal(map.size, 1);

  // Reload: a new store instance reads the same namespace from local storage.
  const reloaded = createReviewStore({ namespace: 'user-a', storage, clock: () => BASE });
  assert.equal((await reloaded.listAll()).length, 1);
  assert.equal((await reloaded.get(saved.id))?.prompt, baseInput.prompt);
  assert.equal((await reloaded.listDue(BASE + DAY_MS)).length, 1);

  // Two users share the storage adapter but not cards.
  const userB = createReviewStore({ namespace: 'user-b', storage, clock: () => BASE });
  assert.equal((await userB.listAll()).length, 0);
  await userB.save({ ...baseInput, questionId: 'q-user-b' });
  assert.equal((await userA.listAll()).length, 1);
  assert.equal((await userB.listAll()).length, 1);

  await userA.clear();
  assert.equal((await userA.listAll()).length, 0);
  assert.equal((await userB.listAll()).length, 1);
});

test('memory-only stores do not persist across instances or write to injected storage', async () => {
  const { map, storage } = createFakeStorage();
  const temporary = createReviewStore({
    namespace: 'temporary',
    memoryOnly: true,
    storage,
    clock: () => BASE,
  });
  assert.equal(temporary.memoryOnly, true);
  await temporary.save(baseInput);
  assert.equal(map.size, 0);
  const nextSession = createReviewStore({
    namespace: 'temporary',
    memoryOnly: true,
    storage,
    clock: () => BASE,
  });
  assert.equal((await nextSession.listAll()).length, 0);
});

test('malformed stored data is ignored safely', async () => {
  const { storage } = createFakeStorage();
  await storage.setItem('pustakflow.recall.v1.broken', '{not json');
  const broken = createReviewStore({ namespace: 'broken', storage, clock: () => BASE });
  assert.deepEqual(await broken.listAll(), []);

  await storage.setItem(
    'pustakflow.recall.v1.partial',
    JSON.stringify({ version: 1, cards: { bad: { id: 'bad' } } }),
  );
  const partial = createReviewStore({ namespace: 'partial', storage, clock: () => BASE });
  assert.deepEqual(await partial.listAll(), []);
});

test('midnight and timezone changes do not shift stored due instants', async () => {
  const nearMidnight = Date.UTC(2026, 11, 26, 23, 59, 30);
  const originalTz = process.env.TZ;
  try {
    process.env.TZ = 'Asia/Kolkata';
    const card = createReviewCard(baseInput, nearMidnight);
    assert.equal(card.dueAt, nearMidnight + DAY_MS);
    assert.equal(card.dueAt - nearMidnight, DAY_MS);

    process.env.TZ = 'America/Los_Angeles';
    const store = createReviewStore({
      namespace: 'tz',
      memoryOnly: true,
      clock: () => nearMidnight,
    });
    const saved = await store.save(baseInput);
    assert.equal(saved.dueAt, nearMidnight + DAY_MS);
    assert.deepEqual(await store.listDue(saved.dueAt - 1), []);
    assert.equal((await store.listDue(saved.dueAt)).length, 1);

    const scheduled = scheduleReview(saved, 'correct', saved.dueAt);
    assert.equal(scheduled.dueAt, saved.dueAt + 3 * DAY_MS);
  } finally {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  }
});

test('recallStats reports counts and denominators without a fabricated retention percentage', async () => {
  let now = BASE;
  const store = createReviewStore({ namespace: 'stats', memoryOnly: true, clock: () => now });
  const newCard = await store.save(baseInput);
  const reviewedCard = await store.save({ ...baseInput, questionId: 'q2' });
  const lapsedCard = await store.save({ ...baseInput, questionId: 'q3' });

  // Immediate retry on a new card is not counted as delayed recall.
  await store.grade(newCard.id, 'correct', { attemptId: 'imm-1' });

  // First unaided delayed answer for reviewedCard is correct.
  now = reviewedCard.dueAt;
  await store.grade(reviewedCard.id, 'correct', { attemptId: 'del-1' });

  // lapsedCard misses its first delayed answer, then gets an immediate retry correct.
  now = lapsedCard.dueAt;
  await store.grade(lapsedCard.id, 'incorrect', { attemptId: 'del-2' });
  await store.grade(lapsedCard.id, 'correct', { attemptId: 'imm-2' });

  const cards = await store.listAll();
  const stats = recallStats(cards, now);
  assert.equal(stats.totalCards, 3);
  assert.equal(stats.newCards, 1);
  assert.equal(stats.reviewedCards, 2);
  assert.equal(stats.lapsedCards, 1);
  assert.equal(stats.delayedAttempts, 2);
  assert.equal(stats.delayedCorrect, 1);
  assert.equal(stats.firstDelayedCorrect, 1);
  assert.equal(stats.immediateRetries, 2);
  assert.equal(stats.immediateCorrect, 2);
  assert.equal(stats.dueCards, 1);
  assert.equal('retention' in stats, false);
  assert.equal('percentage' in stats, false);
  assert.deepEqual(await store.stats(now), stats);
});

test('grade rejects missing cards and invalid results', async () => {
  const store = createReviewStore({ namespace: 'errors', memoryOnly: true, clock: () => BASE });
  await assert.rejects(() => store.grade('missing', 'correct'), /not found/);
  const card = await store.save(baseInput);
  await assert.rejects(
    () => store.grade(card.id, 'maybe' as ReviewCard['lastResult'] as 'correct'),
    /result/,
  );
});
