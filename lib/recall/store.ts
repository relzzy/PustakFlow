import {
  createReviewCard,
  dueCards,
  recallStats,
  reviewCardId,
  scheduleReview,
  validateQuestionInput,
} from './schedule';
import type {
  GradeReviewOptions,
  InvalidateFilter,
  ReviewAttempt,
  ReviewCard,
  ReviewQuestionInput,
  ReviewResult,
  ReviewStorage,
  ReviewStore,
  ReviewStoreOptions,
  SaveReviewOptions,
} from './types';

type StoredState = {
  version: 1;
  cards: Record<string, ReviewCard>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isReviewAttempt(value: unknown): value is ReviewAttempt {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.at === 'number' &&
    Number.isFinite(value.at) &&
    (value.result === 'correct' || value.result === 'incorrect') &&
    (value.kind === 'immediate' || value.kind === 'delayed')
  );
}

function isReviewCard(value: unknown): value is ReviewCard {
  if (!isRecord(value)) return false;
  if (
    typeof value.id !== 'string' ||
    typeof value.questionId !== 'string' ||
    typeof value.prompt !== 'string' ||
    typeof value.answer !== 'string' ||
    typeof value.documentId !== 'string' ||
    typeof value.page !== 'number' ||
    typeof value.revision !== 'string' ||
    typeof value.dueAt !== 'number' ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number' ||
    !(value.lastResult === null || value.lastResult === 'correct' || value.lastResult === 'incorrect') ||
    !Array.isArray(value.attemptIds) ||
    !value.attemptIds.every((id) => typeof id === 'string') ||
    !Array.isArray(value.attempts) ||
    !value.attempts.every(isReviewAttempt) ||
    typeof value.stage !== 'number' ||
    !Number.isInteger(value.stage) ||
    value.stage < 0 ||
    value.stage > 3 ||
    typeof value.lapses !== 'number' ||
    typeof value.immediateRetries !== 'number' ||
    typeof value.delayedAttempts !== 'number' ||
    typeof value.correctDelayed !== 'number'
  ) {
    return false;
  }
  if (!isRecord(value.evidence)) return false;
  return (
    typeof value.evidence.blockId === 'string' &&
    typeof value.evidence.quote === 'string' &&
    typeof value.evidence.start === 'number' &&
    typeof value.evidence.end === 'number'
  );
}

function parseState(raw: string | null): StoredState {
  if (!raw) return { version: 1, cards: {} };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.cards)) {
      return { version: 1, cards: {} };
    }
    const cards: Record<string, ReviewCard> = {};
    for (const [id, card] of Object.entries(parsed.cards)) {
      if (isReviewCard(card) && card.id === id) cards[id] = card;
    }
    return { version: 1, cards };
  } catch {
    return { version: 1, cards: {} };
  }
}

function serializeState(state: StoredState): string {
  return JSON.stringify(state);
}

function defaultStorage(): ReviewStorage | undefined {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* Storage can be blocked by browser privacy settings. */
  }
  return undefined;
}

function resolveNow(clock: () => number, override?: number): number {
  const value = override ?? clock();
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('clock must return a finite epoch timestamp');
  }
  return value;
}

function newAttemptId(now: number): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID();
  return `attempt-${now}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createReviewStore(options: ReviewStoreOptions): ReviewStore {
  if (!options || typeof options.namespace !== 'string' || options.namespace.trim().length === 0) {
    throw new Error('ReviewStore requires a non-empty namespace');
  }
  const namespace = options.namespace;
  const clock = options.clock ?? (() => Date.now());
  const injectedStorage = options.memoryOnly ? undefined : (options.storage ?? defaultStorage());
  const useMemory = options.memoryOnly === true || !injectedStorage;
  const storageKey = `pustakflow.recall.v1.${encodeURIComponent(namespace)}`;
  let memoryRaw: string | null = null;
  let tail: Promise<unknown> = Promise.resolve();

  function serialize<T>(task: () => Promise<T>): Promise<T> {
    const run = tail.then(task, task);
    tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async function readRaw(): Promise<string | null> {
    if (useMemory) return memoryRaw;
    return await injectedStorage!.getItem(storageKey);
  }

  async function writeRaw(raw: string): Promise<void> {
    if (useMemory) {
      memoryRaw = raw;
      return;
    }
    await injectedStorage!.setItem(storageKey, raw);
  }

  async function clearRaw(): Promise<void> {
    if (useMemory) {
      memoryRaw = null;
      return;
    }
    await injectedStorage!.removeItem(storageKey);
  }

  async function readState(): Promise<StoredState> {
    return parseState(await readRaw());
  }

  async function writeState(state: StoredState): Promise<void> {
    await writeRaw(serializeState(state));
  }

  return {
    namespace,
    memoryOnly: useMemory,

    save(input: ReviewQuestionInput, saveOptions?: SaveReviewOptions): Promise<ReviewCard> {
      return serialize(async () => {
        validateQuestionInput(input);
        const now = resolveNow(clock, saveOptions?.now);
        const state = await readState();
        const id = reviewCardId(input);
        const existing = state.cards[id];
        if (existing) return existing;
        const card = createReviewCard(input, now);
        state.cards[id] = card;
        await writeState(state);
        return card;
      });
    },

    get(cardId: string): Promise<ReviewCard | undefined> {
      return serialize(async () => {
        const state = await readState();
        return state.cards[cardId];
      });
    },

    listAll(): Promise<ReviewCard[]> {
      return serialize(async () => {
        const state = await readState();
        return Object.values(state.cards).sort(
          (a, b) => a.dueAt - b.dueAt || a.id.localeCompare(b.id),
        );
      });
    },

    listDue(now?: number): Promise<ReviewCard[]> {
      return serialize(async () => {
        const state = await readState();
        return dueCards(Object.values(state.cards), resolveNow(clock, now));
      });
    },

    grade(
      cardId: string,
      result: ReviewResult,
      gradeOptions?: GradeReviewOptions,
    ): Promise<ReviewCard> {
      return serialize(async () => {
        if (result !== 'correct' && result !== 'incorrect') {
          throw new Error('result must be correct or incorrect');
        }
        const now = resolveNow(clock, gradeOptions?.at);
        const state = await readState();
        const card = state.cards[cardId];
        if (!card) throw new Error(`Review card not found: ${cardId}`);
        const attemptId = gradeOptions?.attemptId ?? newAttemptId(now);
        if (typeof attemptId !== 'string' || attemptId.trim().length === 0) {
          throw new Error('attemptId must be a non-empty string');
        }
        if (card.attemptIds.includes(attemptId)) return card;
        const isDue = now >= card.dueAt;
        const mode = gradeOptions?.mode ?? (isDue ? 'delayed' : 'immediate');
        if (mode !== 'immediate' && mode !== 'delayed') {
          throw new Error('mode must be immediate or delayed');
        }
        if (mode === 'delayed' && !isDue) {
          throw new Error('Review card is not due yet');
        }
        const attempt: ReviewAttempt = { id: attemptId, at: now, result, kind: mode };
        let updated: ReviewCard;
        if (mode === 'delayed') {
          const scheduled = scheduleReview(card, result, now);
          updated = {
            ...scheduled,
            attemptIds: [...card.attemptIds, attemptId],
            attempts: [...card.attempts, attempt],
            delayedAttempts: card.delayedAttempts + 1,
            correctDelayed: card.correctDelayed + (result === 'correct' ? 1 : 0),
            lapses: card.lapses + (result === 'incorrect' ? 1 : 0),
          };
        } else {
          updated = {
            ...card,
            attemptIds: [...card.attemptIds, attemptId],
            attempts: [...card.attempts, attempt],
            immediateRetries: card.immediateRetries + 1,
            updatedAt: now,
          };
        }
        state.cards[cardId] = updated;
        await writeState(state);
        return updated;
      });
    },

    invalidate(filter: InvalidateFilter): Promise<number> {
      return serialize(async () => {
        if (!filter || typeof filter.documentId !== 'string' || !filter.documentId.trim()) {
          throw new Error('documentId is required');
        }
        if (
          filter.page !== undefined &&
          (typeof filter.page !== 'number' || !Number.isInteger(filter.page) || filter.page < 0)
        ) {
          throw new Error('page must be a non-negative integer');
        }
        const state = await readState();
        let removed = 0;
        for (const [id, card] of Object.entries(state.cards)) {
          if (card.documentId !== filter.documentId) continue;
          if (filter.page !== undefined && card.page !== filter.page) continue;
          const shouldRemove =
            filter.revision === undefined ? true : card.revision !== filter.revision;
          if (shouldRemove) {
            delete state.cards[id];
            removed += 1;
          }
        }
        if (removed > 0) await writeState(state);
        return removed;
      });
    },

    remove(cardId: string): Promise<boolean> {
      return serialize(async () => {
        const state = await readState();
        if (!state.cards[cardId]) return false;
        delete state.cards[cardId];
        await writeState(state);
        return true;
      });
    },

    clear(): Promise<void> {
      return serialize(async () => {
        await clearRaw();
      });
    },

    stats(now?: number): Promise<ReturnType<typeof recallStats>> {
      return serialize(async () => {
        const state = await readState();
        return recallStats(Object.values(state.cards), resolveNow(clock, now));
      });
    },
  };
}
