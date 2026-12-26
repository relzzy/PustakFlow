import {
  DAY_MS,
  type ReviewAttempt,
  type ReviewAttemptKind,
  type ReviewCard,
  type ReviewResult,
} from '@/lib/recall';

export const WEEKLY_WINDOW_DAYS = 7;
export const WEEKLY_WINDOW_MS = WEEKLY_WINDOW_DAYS * DAY_MS;
export const WEEKLY_RECAP_PRIVACY_NOTE = 'Computed locally on this device · never uploaded' as const;

export type WeeklyHistoryStatus = 'empty' | 'insufficient' | 'short' | 'ready';

export type MissedConcept = {
  key: string;
  cardId: string;
  questionId: string;
  docId: string;
  docTitle: string | null;
  page: number;
  label: string;
  delayedMissCount: number;
  immediateMissCount: number;
  totalMissCount: number;
  lastMissedAt: number;
};

export type NextReviewSummary = {
  dueNowCount: number;
  earliestDueAt: number | null;
  nextScheduledAt: number | null;
  nextScheduledCount: number;
};

export type WeeklyRecapInput = {
  cards: readonly ReviewCard[];
  /** Injectable clock (UTC epoch ms). Defaults to Date.now(). */
  now?: number;
  /** Optional map of documentId -> human display title. */
  docTitles?: Record<string, string>;
  /** Optional allowlist of active document IDs; cards for removed docs are excluded. */
  activeDocIds?: readonly string[];
  /** Optional map of `${documentId}:${page}` or `documentId` -> active revision. */
  activeRevisions?: Record<string, string>;
};

export type WeeklyRecap = {
  windowDays: typeof WEEKLY_WINDOW_DAYS;
  windowStart: number;
  windowEnd: number;
  historyStatus: WeeklyHistoryStatus;
  observedSpanDays: number;
  earliestEventAt: number | null;
  activeCardCount: number;
  /** Exact numerator for first unaided delayed answers inside the 7-day window. */
  firstDelayedCorrect: number;
  /** Exact denominator for first unaided delayed answers inside the 7-day window. */
  firstDelayedTotal: number;
  /** Ratio in [0, 1], or null when firstDelayedTotal === 0 (never 0% without evidence). */
  firstDelayedRate: number | null;
  /** Honest label with explicit denominator. */
  firstDelayedLabel: string;
  /** Total delayed attempts inside the 7-day window (all stages). */
  delayedAttemptCount: number;
  delayedCorrectCount: number;
  /** Separate count for immediate retries inside the 7-day window (never mixed into delayed). */
  immediateRetryCount: number;
  immediateRetryCorrect: number;
  /** Missed concepts grouped cleanly from real missed attempts inside the 7-day window. */
  missedConcepts: MissedConcept[];
  /** Earliest due/upcoming review summary, or null when no active cards exist. */
  nextReview: NextReviewSummary | null;
  deduplicatedCardCount: number;
  deduplicatedAttemptCount: number;
  excludedRemovedDocCount: number;
  excludedOutdatedRevisionCount: number;
  excludedInvalidCardCount: number;
  computedLocally: true;
  uploaded: false;
  privacyNote: typeof WEEKLY_RECAP_PRIVACY_NOTE;
};

type ValidAttempt = {
  id: string;
  at: number;
  result: ReviewResult;
  kind: ReviewAttemptKind;
};

function isFiniteTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidCard(card: unknown): card is ReviewCard {
  if (!card || typeof card !== 'object') return false;
  const c = card as Partial<ReviewCard>;
  return (
    typeof c.id === 'string' &&
    c.id.trim().length > 0 &&
    typeof c.questionId === 'string' &&
    c.questionId.trim().length > 0 &&
    typeof c.documentId === 'string' &&
    c.documentId.trim().length > 0 &&
    typeof c.prompt === 'string' &&
    c.prompt.trim().length > 0 &&
    typeof c.revision === 'string' &&
    c.revision.trim().length > 0 &&
    typeof c.page === 'number' &&
    Number.isInteger(c.page) &&
    c.page >= 0 &&
    isFiniteTimestamp(c.dueAt) &&
    Array.isArray(c.attempts)
  );
}

function isValidAttempt(attempt: unknown): attempt is ReviewAttempt {
  if (!attempt || typeof attempt !== 'object') return false;
  const a = attempt as Partial<ReviewAttempt>;
  return (
    typeof a.id === 'string' &&
    a.id.trim().length > 0 &&
    isFiniteTimestamp(a.at) &&
    (a.result === 'correct' || a.result === 'incorrect') &&
    (a.kind === 'immediate' || a.kind === 'delayed')
  );
}

function utcDayKey(ts: number): number {
  return Math.floor(ts / DAY_MS);
}

function resolveActiveRevision(
  card: ReviewCard,
  activeRevisions: Record<string, string>,
): string | undefined {
  const pageKey = `${card.documentId}:${card.page}`;
  if (Object.hasOwn(activeRevisions, pageKey)) return activeRevisions[pageKey];
  if (Object.hasOwn(activeRevisions, card.documentId)) return activeRevisions[card.documentId];
  return undefined;
}

/**
 * Pure 100% local 7-day weekly recap built strictly from `@/lib/recall` ReviewCard events.
 * - Zero network requests, zero storage reads/writes, zero uploads.
 * - First delayed answers carry an exact numerator/denominator and return `null` rate when denominator is 0.
 * - Immediate retries are tracked separately and never pollute delayed recall metrics.
 * - Duplicate card and attempt events are deduplicated by immutable ID.
 * - Stale cards from removed docs or outdated revisions are excluded when filters are supplied.
 */
export function buildWeeklyRecap(input: WeeklyRecapInput): WeeklyRecap {
  const windowEnd = isFiniteTimestamp(input.now) ? input.now : Date.now();
  const windowStart = windowEnd - WEEKLY_WINDOW_MS;
  const activeDocSet = input.activeDocIds ? new Set(input.activeDocIds) : null;
  const activeRevisions = input.activeRevisions;
  const docTitles = input.docTitles;

  let excludedInvalidCardCount = 0;
  let excludedRemovedDocCount = 0;
  let excludedOutdatedRevisionCount = 0;
  let deduplicatedCardCount = 0;
  let deduplicatedAttemptCount = 0;

  const mergedCards = new Map<
    string,
    { card: ReviewCard; attemptsById: Map<string, ValidAttempt> }
  >();

  for (const rawCard of input.cards ?? []) {
    if (!isValidCard(rawCard)) {
      excludedInvalidCardCount += 1;
      continue;
    }

    if (activeDocSet && !activeDocSet.has(rawCard.documentId)) {
      excludedRemovedDocCount += 1;
      continue;
    }

    if (activeRevisions) {
      const expectedRev = resolveActiveRevision(rawCard, activeRevisions);
      if (typeof expectedRev === 'string' && expectedRev.length > 0 && expectedRev !== rawCard.revision) {
        excludedOutdatedRevisionCount += 1;
        continue;
      }
    }

    const existing = mergedCards.get(rawCard.id);
    const target =
      existing ??
      (() => {
        const created = { card: rawCard, attemptsById: new Map<string, ValidAttempt>() };
        mergedCards.set(rawCard.id, created);
        return created;
      })();

    if (existing) {
      deduplicatedCardCount += 1;
      const prevUpdated = isFiniteTimestamp(existing.card.updatedAt) ? existing.card.updatedAt : -Infinity;
      const nextUpdated = isFiniteTimestamp(rawCard.updatedAt) ? rawCard.updatedAt : -Infinity;
      if (nextUpdated >= prevUpdated) {
        existing.card = rawCard;
      }
    }

    for (const rawAttempt of rawCard.attempts) {
      if (!isValidAttempt(rawAttempt)) continue;
      if (target.attemptsById.has(rawAttempt.id)) {
        deduplicatedAttemptCount += 1;
        continue;
      }
      target.attemptsById.set(rawAttempt.id, {
        id: rawAttempt.id,
        at: rawAttempt.at,
        result: rawAttempt.result,
        kind: rawAttempt.kind,
      });
    }
  }

  let firstDelayedCorrect = 0;
  let firstDelayedTotal = 0;
  let delayedAttemptCount = 0;
  let delayedCorrectCount = 0;
  let immediateRetryCount = 0;
  let immediateRetryCorrect = 0;
  let earliestEventAt: number | null = null;

  const missedMap = new Map<string, MissedConcept>();

  let dueNowCount = 0;
  let earliestDueAt: number | null = null;
  const upcomingDueAts: number[] = [];

  for (const { card, attemptsById } of mergedCards.values()) {
    if (isFiniteTimestamp(card.createdAt)) {
      earliestEventAt =
        earliestEventAt === null ? card.createdAt : Math.min(earliestEventAt, card.createdAt);
    }

    if (card.dueAt <= windowEnd) {
      dueNowCount += 1;
    } else {
      upcomingDueAts.push(card.dueAt);
    }
    earliestDueAt = earliestDueAt === null ? card.dueAt : Math.min(earliestDueAt, card.dueAt);

    const sortedAttempts = Array.from(attemptsById.values()).sort(
      (a, b) => a.at - b.at || a.id.localeCompare(b.id),
    );

    let firstDelayedSeen = false;

    for (const attempt of sortedAttempts) {
      earliestEventAt =
        earliestEventAt === null ? attempt.at : Math.min(earliestEventAt, attempt.at);

      const inWindow = attempt.at >= windowStart && attempt.at <= windowEnd;

      if (attempt.kind === 'delayed') {
        if (!firstDelayedSeen) {
          firstDelayedSeen = true;
          if (inWindow) {
            firstDelayedTotal += 1;
            if (attempt.result === 'correct') firstDelayedCorrect += 1;
          }
        }
        if (inWindow) {
          delayedAttemptCount += 1;
          if (attempt.result === 'correct') delayedCorrectCount += 1;
        }
      } else if (inWindow) {
        immediateRetryCount += 1;
        if (attempt.result === 'correct') immediateRetryCorrect += 1;
      }

      if (inWindow && attempt.result === 'incorrect') {
        const key = `${card.documentId}::${card.questionId}`;
        const existingMiss = missedMap.get(key);
        const titleValue = docTitles?.[card.documentId];
        const docTitle =
          typeof titleValue === 'string' && titleValue.trim().length > 0
            ? titleValue.trim()
            : null;
        if (existingMiss) {
          if (attempt.kind === 'delayed') existingMiss.delayedMissCount += 1;
          else existingMiss.immediateMissCount += 1;
          existingMiss.totalMissCount += 1;
          if (attempt.at > existingMiss.lastMissedAt) {
            existingMiss.lastMissedAt = attempt.at;
          }
        } else {
          missedMap.set(key, {
            key,
            cardId: card.id,
            questionId: card.questionId,
            docId: card.documentId,
            docTitle,
            page: card.page,
            label: card.prompt.trim(),
            delayedMissCount: attempt.kind === 'delayed' ? 1 : 0,
            immediateMissCount: attempt.kind === 'immediate' ? 1 : 0,
            totalMissCount: 1,
            lastMissedAt: attempt.at,
          });
        }
      }
    }
  }

  const missedConcepts = Array.from(missedMap.values()).sort((a, b) => {
    if (a.delayedMissCount !== b.delayedMissCount) return b.delayedMissCount - a.delayedMissCount;
    if (a.totalMissCount !== b.totalMissCount) return b.totalMissCount - a.totalMissCount;
    if (a.lastMissedAt !== b.lastMissedAt) return b.lastMissedAt - a.lastMissedAt;
    return a.label.localeCompare(b.label);
  });

  const activeCardCount = mergedCards.size;
  let nextReview: NextReviewSummary | null = null;
  if (activeCardCount > 0) {
    upcomingDueAts.sort((a, b) => a - b);
    const nextScheduledAt = upcomingDueAts.length > 0 ? upcomingDueAts[0] : null;
    const nextScheduledCount =
      nextScheduledAt === null
        ? 0
        : upcomingDueAts.filter((ts) => utcDayKey(ts) === utcDayKey(nextScheduledAt)).length;
    nextReview = {
      dueNowCount,
      earliestDueAt,
      nextScheduledAt,
      nextScheduledCount,
    };
  }

  const observedSpanDays =
    earliestEventAt === null
      ? 0
      : Math.max(0, Math.floor((windowEnd - earliestEventAt) / DAY_MS));

  const firstDelayedRate =
    firstDelayedTotal > 0 ? firstDelayedCorrect / firstDelayedTotal : null;

  const firstDelayedLabel =
    firstDelayedTotal > 0
      ? `${firstDelayedCorrect} / ${firstDelayedTotal} first delayed ${
          firstDelayedTotal === 1 ? 'answer' : 'answers'
        } correct`
      : 'No delayed recall attempts in the last 7 days';

  const hasAnyWindowAttempt = delayedAttemptCount > 0 || immediateRetryCount > 0;
  const historyStatus: WeeklyHistoryStatus =
    activeCardCount === 0 && !hasAnyWindowAttempt
      ? 'empty'
      : firstDelayedTotal === 0
        ? 'insufficient'
        : observedSpanDays < WEEKLY_WINDOW_DAYS
          ? 'short'
          : 'ready';

  return {
    windowDays: WEEKLY_WINDOW_DAYS,
    windowStart,
    windowEnd,
    historyStatus,
    observedSpanDays,
    earliestEventAt,
    activeCardCount,
    firstDelayedCorrect,
    firstDelayedTotal,
    firstDelayedRate,
    firstDelayedLabel,
    delayedAttemptCount,
    delayedCorrectCount,
    immediateRetryCount,
    immediateRetryCorrect,
    missedConcepts,
    nextReview,
    deduplicatedCardCount,
    deduplicatedAttemptCount,
    excludedRemovedDocCount,
    excludedOutdatedRevisionCount,
    excludedInvalidCardCount,
    computedLocally: true,
    uploaded: false,
    privacyNote: WEEKLY_RECAP_PRIVACY_NOTE,
  };
}
