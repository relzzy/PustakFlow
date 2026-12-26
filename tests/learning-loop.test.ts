import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY_MS, type ReviewStorage } from '../lib/recall';
import {
  buildSharedDueProjection,
  getFeatureSwitches,
  openScopedReviewStore,
  purgeDocumentReviewCards,
  saveQuizQuestionForReview,
} from '../lib/integration/review-store';
import type { Entry } from '../lib/repository';

function createMemoryStorage(): ReviewStorage {
  const map = new Map<string, string>();
  return {
    getItem(k) {
      return map.get(k) ?? null;
    },
    setItem(k, v) {
      map.set(k, v);
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

const sampleDoc: Entry = {
  id: 'doc-physics',
  hash: 'h-physics',
  title: 'Thermodynamics',
  kind: 'PDF',
  created: 1_700_000_000_000,
  count: 20,
  position: { page: 5, offset: 0.2 },
};

test('end-to-end offline learning loop: miss -> save -> reload -> due -> delayed recall', async () => {
  const storage = createMemoryStorage();
  let now = Date.UTC(2026, 11, 26, 22, 0, 0); // 2 hours before UTC midnight
  const scope = 'user:acct-a';

  const store1 = openScopedReviewStore(scope, { storage, clock: () => now });
  const saved = await saveQuizQuestionForReview(store1, {
    documentId: sampleDoc.id,
    page: 5,
    revision: 'rev-1',
    questionId: 'q-heat',
    prompt: 'Which way does heat flow spontaneously?',
    answer: 'From warmer to cooler objects.',
    evidence: {
      blockId: 'p5-b0',
      quote: 'Heat flows from warm to cool objects.',
      start: 0,
      end: 37,
    },
    now,
  });

  // Duplicate save is idempotent.
  const duplicate = await saveQuizQuestionForReview(store1, {
    documentId: sampleDoc.id,
    page: 5,
    revision: 'rev-1',
    questionId: 'q-heat',
    prompt: 'Which way does heat flow spontaneously?',
    answer: 'From warmer to cooler objects.',
    evidence: {
      blockId: 'p5-b0',
      quote: 'Heat flows from warm to cool objects.',
      start: 0,
      end: 37,
    },
    now,
  });
  assert.equal(duplicate.id, saved.id);

  // Immediate retry stays separate from delayed recall and does not change dueAt.
  const retried = await store1.grade(saved.id, 'correct', {
    at: now + 60_000,
    attemptId: 'imm-1',
    mode: 'immediate',
  });
  assert.equal(retried.dueAt, saved.dueAt);
  assert.equal(retried.immediateRetries, 1);
  assert.equal(retried.delayedAttempts, 0);

  // Simulate offline reload with a brand new store instance over the same storage.
  const store2 = openScopedReviewStore(scope, { storage, clock: () => now });
  const beforeDue = buildSharedDueProjection({
    entries: [sampleDoc],
    mastery: [],
    blocks: [],
    cards: await store2.listAll(),
    now: now + 3 * 3600_000, // next calendar day, but < 24h elapsed
  });
  assert.equal(beforeDue.dueCards.length, 0);

  // Advance clock past fixed 24h interval -> card becomes due in shared projection.
  now += DAY_MS;
  const dueNow = buildSharedDueProjection({
    entries: [sampleDoc],
    mastery: [],
    blocks: [],
    cards: await store2.listAll(),
    now,
  });
  assert.equal(dueNow.dueCards.length, 1);

  // First unaided delayed answer succeeds -> advances interval to 3 days.
  const graded = await store2.grade(saved.id, 'correct', {
    at: now,
    attemptId: 'del-1',
    mode: 'delayed',
  });
  assert.equal(graded.delayedAttempts, 1);
  assert.equal(graded.correctDelayed, 1);
  assert.equal(graded.dueAt, now + 3 * DAY_MS);

  // Different account scope sees ZERO cards from acct-a.
  const storeB = openScopedReviewStore('user:acct-b', { storage, clock: () => now });
  assert.deepEqual(await storeB.listAll(), []);
});

test('revision invalidation, document deletion purge, memory fallback, and feature flags', async () => {
  const storage = createMemoryStorage();
  const now = Date.UTC(2026, 11, 26, 10, 0, 0);
  const scope = 'guest';

  const store = openScopedReviewStore(scope, { storage, clock: () => now });
  await saveQuizQuestionForReview(store, {
    documentId: 'doc-1',
    page: 2,
    revision: 'rev-1',
    questionId: 'q1',
    prompt: 'What is velocity?',
    answer: 'Rate of change of displacement.',
    evidence: { blockId: 'p2-b0', quote: 'velocity is rate', start: 0, end: 16 },
    now,
  });

  // Projection flags stale revision when document text changes.
  const staleProjection = buildSharedDueProjection({
    entries: [{ id: 'doc-1', hash: 'h1', title: 'Motion', kind: 'PDF', created: 1, count: 5 }],
    mastery: [],
    blocks: [],
    cards: await store.listAll(),
    now: now + DAY_MS,
    activeRevisions: { 'doc-1': 'rev-2' },
  });
  assert.equal(staleProjection.staleCards.length, 1);
  assert.equal(staleProjection.dueCards.length, 0);

  // Purging deleted document removes its linked review cards cleanly.
  const purged = await purgeDocumentReviewCards(scope, 'doc-1', { storage });
  assert.equal(purged, 1);
  assert.deepEqual(await store.listAll(), []);

  // Memory-only store works when storage is blocked.
  const memStore = openScopedReviewStore('guest', { memoryOnly: true, clock: () => now });
  assert.equal(memStore.memoryOnly, true);
  await saveQuizQuestionForReview(memStore, {
    documentId: 'tmp-1',
    page: 0,
    revision: 'local-1',
    questionId: 'q-tmp',
    prompt: 'Temp prompt',
    answer: 'Temp answer',
    evidence: { blockId: 'b0', quote: 'Temp quote', start: 0, end: 10 },
    now,
  });
  assert.equal((await memStore.listAll()).length, 1);

  // Guided actions remain on when free-form chat & Rooms are disabled.
  const flags = getFeatureSwitches({});
  assert.equal(flags.guidedActionsEnabled, true);
  assert.equal(flags.freeFormChatEnabled, false);
  assert.equal(flags.roomsEnabled, false);
});
