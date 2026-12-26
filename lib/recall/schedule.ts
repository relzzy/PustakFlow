import type {
  RecallStats,
  ReviewCard,
  ReviewQuestionInput,
  ReviewResult,
  ReviewStage,
} from './types';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const REVIEW_INTERVALS_DAYS = [1, 3, 7, 7] as const;

function assertTimestamp(value: number, name = 'now'): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${name} must be a finite epoch timestamp`);
  }
}

function assertNonEmptyString(value: unknown, name: string): asserts value is string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${name} must be a non-empty string`);
  }
}

function assertNonNegativeInteger(value: unknown, name: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be a non-negative integer`);
  }
}

export function validateQuestionInput(input: ReviewQuestionInput): void {
  if (!input || typeof input !== 'object') {
    throw new Error('Review question input is required');
  }
  assertNonEmptyString(input.questionId, 'questionId');
  assertNonEmptyString(input.prompt, 'prompt');
  assertNonEmptyString(input.answer, 'answer');
  assertNonEmptyString(input.documentId, 'documentId');
  assertNonEmptyString(input.revision, 'revision');
  assertNonNegativeInteger(input.page, 'page');
  if (!input.evidence || typeof input.evidence !== 'object') {
    throw new Error('evidence is required');
  }
  assertNonEmptyString(input.evidence.blockId, 'evidence.blockId');
  assertNonEmptyString(input.evidence.quote, 'evidence.quote');
  assertNonNegativeInteger(input.evidence.start, 'evidence.start');
  assertNonNegativeInteger(input.evidence.end, 'evidence.end');
  if (input.evidence.end <= input.evidence.start) {
    throw new Error('evidence.end must be greater than evidence.start');
  }
}

export function reviewCardId(
  input: Pick<ReviewQuestionInput, 'documentId' | 'page' | 'revision' | 'questionId'>,
): string {
  return ['review', input.documentId, String(input.page), input.revision, input.questionId]
    .map((part) => encodeURIComponent(part))
    .join(':');
}

export function createReviewCard(input: ReviewQuestionInput, now: number): ReviewCard {
  validateQuestionInput(input);
  assertTimestamp(now);
  return {
    id: reviewCardId(input),
    questionId: input.questionId,
    prompt: input.prompt,
    answer: input.answer,
    evidence: { ...input.evidence },
    documentId: input.documentId,
    page: input.page,
    revision: input.revision,
    dueAt: now + REVIEW_INTERVALS_DAYS[0] * DAY_MS,
    createdAt: now,
    updatedAt: now,
    lastResult: null,
    attemptIds: [],
    attempts: [],
    stage: 0,
    lapses: 0,
    immediateRetries: 0,
    delayedAttempts: 0,
    correctDelayed: 0,
  };
}

export function scheduleReview(card: ReviewCard, result: ReviewResult, now: number): ReviewCard {
  assertTimestamp(now);
  if (result !== 'correct' && result !== 'incorrect') {
    throw new Error('result must be correct or incorrect');
  }
  const nextStage: ReviewStage =
    result === 'correct' ? (Math.min(card.stage + 1, 3) as ReviewStage) : 0;
  const intervalDays = REVIEW_INTERVALS_DAYS[nextStage];
  return {
    ...card,
    stage: nextStage,
    dueAt: now + intervalDays * DAY_MS,
    lastResult: result,
    updatedAt: now,
  };
}

export function dueCards(cards: ReviewCard[], now: number): ReviewCard[] {
  assertTimestamp(now);
  return cards
    .filter((card) => Number.isFinite(card.dueAt) && card.dueAt <= now)
    .sort((a, b) => a.dueAt - b.dueAt || a.id.localeCompare(b.id));
}

export function recallStats(cards: ReviewCard[], now: number): RecallStats {
  assertTimestamp(now);
  let newCards = 0;
  let reviewedCards = 0;
  let lapsedCards = 0;
  let delayedAttempts = 0;
  let delayedCorrect = 0;
  let firstDelayedCorrect = 0;
  let immediateRetries = 0;
  let immediateCorrect = 0;

  for (const card of cards) {
    const delayed = card.attempts.filter((attempt) => attempt.kind === 'delayed');
    const immediate = card.attempts.filter((attempt) => attempt.kind === 'immediate');
    if (delayed.length === 0) newCards += 1;
    else reviewedCards += 1;
    if (card.lastResult === 'incorrect') lapsedCards += 1;
    delayedAttempts += delayed.length;
    delayedCorrect += delayed.filter((attempt) => attempt.result === 'correct').length;
    if (delayed[0]?.result === 'correct') firstDelayedCorrect += 1;
    immediateRetries += immediate.length;
    immediateCorrect += immediate.filter((attempt) => attempt.result === 'correct').length;
  }

  return {
    totalCards: cards.length,
    dueCards: dueCards(cards, now).length,
    newCards,
    reviewedCards,
    lapsedCards,
    delayedAttempts,
    delayedCorrect,
    firstDelayedCorrect,
    immediateRetries,
    immediateCorrect,
  };
}
