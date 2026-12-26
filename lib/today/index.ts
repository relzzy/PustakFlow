import {
  dueCards as selectDueRecallCards,
  recallStats as computeRecallStats,
  type RecallStats,
  type ReviewCard,
} from '@/lib/recall';
import type { ConceptMastery, Entry } from '@/lib/repository';
import type { StudyBlock } from '@/lib/study-plan';

export const WEAK_ACCURACY_THRESHOLD = 0.6;
export const MAX_VISIBLE_BLOCKS = 6;
export const MAX_VISIBLE_WEAK_CONCEPTS = 5;

export type ReadingSource = 'last-opened' | 'recently-added';

export type ReadingProgress = {
  currentPage: number;
  pageCount: number;
  percent: number;
  label: string;
};

export type CurrentReading = {
  entry: Entry;
  source: ReadingSource;
  statusLabel: string;
  actionLabel: string;
  metaLabel: string;
  excerpt: string | null;
  progress: ReadingProgress | null;
};

export type WeakConceptItem = {
  docId: string;
  docTitle: string;
  concept: string;
  hits: number;
  misses: number;
  attempts: number;
  accuracy: number;
  accuracyPercent: number;
  hasAdaptNote: boolean;
  reason: string;
};

export type WeakConceptState = 'no-books' | 'no-attempts' | 'none-weak' | 'has-weak';

export type WeakConceptSummary = {
  state: WeakConceptState;
  items: WeakConceptItem[];
  hiddenCount: number;
  totalWeakCount: number;
  attemptedConceptCount: number;
  totalQuizAnswers: number;
  excludedStaleCount: number;
};

export type TodayStudyBlock = {
  block: StudyBlock;
  hasValidDoc: boolean;
  displayMinutes: number | null;
  isBreak: boolean;
  isPriority: boolean;
};

export type TodayPlanSummary = {
  totalCount: number;
  studyBlockCount: number;
  breakBlockCount: number;
  orderedBlocks: TodayStudyBlock[];
  visibleBlocks: TodayStudyBlock[];
  hiddenCount: number;
};

export type TodayDerivationInput = {
  entries: Entry[];
  mastery: ConceptMastery[];
  blocks: StudyBlock[];
  lastOpenedId?: string;
};

export type TodayDerivedView = {
  hasBooks: boolean;
  documentCount: number;
  currentReading: CurrentReading | null;
  plan: TodayPlanSummary;
  weakConcepts: WeakConceptSummary;
};

export type StaleCardReason = 'removed-document' | 'revision-mismatch' | 'invalid-card';

export type StaleReviewCard = {
  card: ReviewCard;
  reason: StaleCardReason;
  activeRevision?: string;
};

export type HonestRecallSummary = {
  stats: RecallStats;
  /** Delayed recall ratio in [0, 1], or null when delayedAttempts === 0. */
  delayedAccuracy: number | null;
  /** Count string with explicit denominator. Never shows 0% with zero evidence. */
  delayedLabel: string;
  /** First unaided delayed pass count with denominator over reviewedCards. */
  firstDelayedLabel: string;
  /** True only when at least one delayed attempt exists. */
  hasDelayedEvidence: boolean;
  /** Separate summary for immediate retries so they are never mixed into delayed recall. */
  immediateRetryLabel: string;
};

export type ProjectedPlanItemKind = 'due-card' | 'weak-concept' | 'study-block';

export type ProjectedPlanPriority =
  | 'exam-tomorrow'
  | 'due-recall'
  | 'weak-concept'
  | 'scheduled-block';

export type ProjectedPlanItem = {
  id: string;
  dedupeKey: string;
  kind: ProjectedPlanItemKind;
  title: string;
  detail: string;
  docId?: string;
  docTitle?: string;
  examTomorrow: boolean;
  priority: ProjectedPlanPriority;
  card?: ReviewCard;
  weakConcept?: WeakConceptItem;
  block?: StudyBlock;
  hasValidDoc: boolean;
  isBreak: boolean;
  minutes: number | null;
};

export type ReviewPlanProjectionInput = {
  entries: Entry[];
  mastery: ConceptMastery[];
  cards?: ReviewCard[];
  blocks?: StudyBlock[];
  /** Optional active revision map keyed by `${documentId}:${page}` or `documentId`. */
  activeRevisions?: Record<string, string>;
  /** Injectable clock matching @/lib/recall (UTC epoch ms) or ISO date-time string. */
  now?: number | string;
  /** Optional max unique scheduled items for the day. Non-positive/non-finite means uncapped. */
  dailyCapacity?: number;
  /** Document IDs whose exam is tomorrow; prioritized ahead of normal items. */
  examTomorrowDocIds?: string[];
};

export type ReviewPlanProjection = {
  now: number;
  dailyCapacity: number | null;
  examTomorrowDocIds: string[];
  scheduledItems: ProjectedPlanItem[];
  overflowItems: ProjectedPlanItem[];
  totalUniqueCount: number;
  overflowCount: number;
  deduplicatedCount: number;
  dueCards: ReviewCard[];
  staleCards: StaleReviewCard[];
  staleCardCount: number;
  excludedStaleMasteryCount: number;
  excludedStaleBlockCount: number;
  weakConcepts: WeakConceptSummary;
  recall: HonestRecallSummary;
};

function toNonNegativeInt(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

function toTimestamp(value: number): number {
  return Number.isFinite(value) ? value : -Infinity;
}

export function resolveClockMs(now?: number | string): number {
  if (typeof now === 'number' && Number.isFinite(now)) return now;
  if (typeof now === 'string') {
    const parsed = Date.parse(now);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

function normalizeCapacity(value?: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const floored = Math.floor(value);
  return floored > 0 ? floored : null;
}

function normalizeTopicKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function stripBlockPrefix(label: string): string {
  return label.replace(/^(revise|review|recall|rapid recap|study)\s*:\s*/i, '').trim();
}

function graphemeLength(text: string): string[] {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    return Array.from(
      new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text),
      (part) => part.segment,
    );
  }
  return Array.from(text);
}

export function cleanExcerpt(text: string | undefined, maxChars = 220): string | null {
  if (typeof text !== 'string') return null;
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return null;
  if (normalized.length <= maxChars) return normalized;

  const slice = normalized.slice(0, maxChars);
  const lastSpace = slice.lastIndexOf(' ');
  if (lastSpace > Math.floor(maxChars * 0.65)) {
    return slice.slice(0, lastSpace).trimEnd() + '…';
  }
  const graphemes = graphemeLength(normalized);
  if (graphemes.length <= maxChars) return normalized;
  return graphemes.slice(0, maxChars - 1).join('').trimEnd() + '…';
}

/**
 * Returns tracked page progress only for non-Notes entries with a valid positive
 * integer page count and tracked page position. Never invents percentages for notes
 * or entries without page metadata.
 */
export function deriveReadingProgress(entry: Entry): ReadingProgress | null {
  if (entry.kind === 'Notes') return null;
  const pageCount = entry.count;
  const trackedPage = entry.position?.page;
  if (
    typeof pageCount !== 'number' ||
    !Number.isInteger(pageCount) ||
    pageCount <= 0 ||
    typeof trackedPage !== 'number' ||
    !Number.isInteger(trackedPage) ||
    trackedPage < 1
  ) {
    return null;
  }
  const currentPage = Math.min(pageCount, Math.max(1, trackedPage));
  const percent = Math.min(100, Math.max(0, Math.round((currentPage / pageCount) * 100)));
  return {
    currentPage,
    pageCount,
    percent,
    label: `Page ${currentPage} of ${pageCount}`,
  };
}

export function formatEntryMeta(entry: Entry, progress: ReadingProgress | null): string {
  const parts: string[] = [];
  if (entry.temporary) parts.push('Temporary');
  parts.push(entry.kind);
  if (progress) {
    parts.push(progress.label);
  } else if (
    entry.kind !== 'Notes' &&
    typeof entry.count === 'number' &&
    Number.isInteger(entry.count) &&
    entry.count > 0
  ) {
    parts.push(entry.count === 1 ? '1 page' : `${entry.count} pages`);
  }
  return parts.join(' · ');
}

/**
 * Picks the current reading entry truthfully:
 * - Uses `lastOpenedId` only when it matches an existing entry in `entries`.
 * - Otherwise falls back to the entry with the latest `created` timestamp and
 *   labels it "Recently added" (never "Last read" or "Last opened").
 */
export function deriveCurrentReading(
  entries: Entry[],
  lastOpenedId?: string,
): CurrentReading | null {
  if (entries.length === 0) return null;

  const matched =
    typeof lastOpenedId === 'string' && lastOpenedId.length > 0
      ? entries.find((entry) => entry.id === lastOpenedId)
      : undefined;

  if (matched) {
    const progress = deriveReadingProgress(matched);
    return {
      entry: matched,
      source: 'last-opened',
      statusLabel: 'Last opened',
      actionLabel: 'Continue reading',
      metaLabel: formatEntryMeta(matched, progress),
      excerpt: cleanExcerpt(matched.excerpt),
      progress,
    };
  }

  let latest = entries[0];
  let latestCreated = toTimestamp(latest.created);
  for (let i = 1; i < entries.length; i++) {
    const candidate = entries[i];
    const created = toTimestamp(candidate.created);
    if (created > latestCreated) {
      latest = candidate;
      latestCreated = created;
    }
  }

  const progress = deriveReadingProgress(latest);
  return {
    entry: latest,
    source: 'recently-added',
    statusLabel: 'Recently added',
    actionLabel: 'Open reading',
    metaLabel: formatEntryMeta(latest, progress),
    excerpt: cleanExcerpt(latest.excerpt),
    progress,
  };
}

function collectWeakConcepts(
  entries: Entry[],
  mastery: ConceptMastery[],
): {
  summary: WeakConceptSummary;
  allSortedWeak: WeakConceptItem[];
} {
  const entryMap = new Map(entries.map((entry) => [entry.id, entry]));
  let excludedStaleCount = 0;

  if (entries.length === 0) {
    for (const record of mastery) {
      if (!entryMap.has(record.docId)) excludedStaleCount++;
    }
    return {
      summary: {
        state: 'no-books',
        items: [],
        hiddenCount: 0,
        totalWeakCount: 0,
        attemptedConceptCount: 0,
        totalQuizAnswers: 0,
        excludedStaleCount,
      },
      allSortedWeak: [],
    };
  }

  const weakRecords: Array<{ item: WeakConceptItem; lastSeen: number }> = [];
  let attemptedConceptCount = 0;
  let totalQuizAnswers = 0;

  for (const record of mastery) {
    const entry = entryMap.get(record.docId);
    if (!entry) {
      excludedStaleCount++;
      continue;
    }
    const concept = record.concept.trim();
    if (!concept) continue;

    const hits = toNonNegativeInt(record.hits);
    const misses = toNonNegativeInt(record.misses);
    const attempts = hits + misses;
    if (attempts === 0) continue;

    attemptedConceptCount++;
    totalQuizAnswers += attempts;

    const accuracy = hits / attempts;
    if (accuracy < WEAK_ACCURACY_THRESHOLD) {
      const accuracyPercent = Math.round(accuracy * 100);
      const answerNoun = attempts === 1 ? 'answer' : 'answers';
      weakRecords.push({
        lastSeen: Number.isFinite(record.lastSeen) ? record.lastSeen : 0,
        item: {
          docId: entry.id,
          docTitle: entry.title,
          concept,
          hits,
          misses,
          attempts,
          accuracy,
          accuracyPercent,
          hasAdaptNote: Boolean(record.adaptNote),
          reason: `${misses} missed out of ${attempts} quiz ${answerNoun} (${hits} correct · ${accuracyPercent}%)`,
        },
      });
    }
  }

  weakRecords.sort((a, b) => {
    if (a.item.accuracy !== b.item.accuracy) return a.item.accuracy - b.item.accuracy;
    if (a.item.misses !== b.item.misses) return b.item.misses - a.item.misses;
    if (a.lastSeen !== b.lastSeen) return b.lastSeen - a.lastSeen;
    return a.item.concept.localeCompare(b.item.concept);
  });

  const sortedItems = weakRecords.map((entry) => entry.item);
  const state: WeakConceptState =
    attemptedConceptCount === 0
      ? 'no-attempts'
      : sortedItems.length === 0
        ? 'none-weak'
        : 'has-weak';

  return {
    allSortedWeak: sortedItems,
    summary: {
      state,
      items: sortedItems.slice(0, MAX_VISIBLE_WEAK_CONCEPTS),
      hiddenCount: Math.max(0, sortedItems.length - MAX_VISIBLE_WEAK_CONCEPTS),
      totalWeakCount: sortedItems.length,
      attemptedConceptCount,
      totalQuizAnswers,
      excludedStaleCount,
    },
  };
}

/**
 * Summarizes weak concepts strictly from real quiz attempt counts belonging to
 * documents currently present in `entries`. Stale mastery for removed documents
 * and zero-attempt records are excluded.
 */
export function deriveWeakConcepts(
  entries: Entry[],
  mastery: ConceptMastery[],
): WeakConceptSummary {
  return collectWeakConcepts(entries, mastery).summary;
}

/**
 * Preserves the exact supplied `blocks` order and marks whether each block
 * points to an existing document in `entries`.
 */
export function deriveStudyPlanSummary(entries: Entry[], blocks: StudyBlock[]): TodayPlanSummary {
  const entryIds = new Set(entries.map((entry) => entry.id));
  let studyBlockCount = 0;
  let breakBlockCount = 0;

  const orderedBlocks: TodayStudyBlock[] = blocks.map((block) => {
    const isBreak = block.kind === 'break';
    if (isBreak) breakBlockCount++;
    else studyBlockCount++;

    const displayMinutes =
      typeof block.minutes === 'number' && Number.isFinite(block.minutes) && block.minutes > 0
        ? Math.round(block.minutes)
        : null;

    return {
      block,
      hasValidDoc: Boolean(block.docId && entryIds.has(block.docId)),
      displayMinutes,
      isBreak,
      isPriority: block.priority === 'high' && !isBreak,
    };
  });

  return {
    totalCount: orderedBlocks.length,
    studyBlockCount,
    breakBlockCount,
    orderedBlocks,
    visibleBlocks: orderedBlocks.slice(0, MAX_VISIBLE_BLOCKS),
    hiddenCount: Math.max(0, orderedBlocks.length - MAX_VISIBLE_BLOCKS),
  };
}

export function deriveTodayView(input: TodayDerivationInput): TodayDerivedView {
  return {
    hasBooks: input.entries.length > 0,
    documentCount: input.entries.length,
    currentReading: deriveCurrentReading(input.entries, input.lastOpenedId),
    plan: deriveStudyPlanSummary(input.entries, input.blocks),
    weakConcepts: deriveWeakConcepts(input.entries, input.mastery),
  };
}

/**
 * Formats RecallStats honestly with explicit denominators. Never emits "0%"
 * or any invented percentage when `delayedAttempts === 0`.
 */
export function summarizeHonestRecall(stats: RecallStats): HonestRecallSummary {
  const delayedAttempts = toNonNegativeInt(stats.delayedAttempts);
  const delayedCorrect = Math.min(delayedAttempts, toNonNegativeInt(stats.delayedCorrect));
  const reviewedCards = toNonNegativeInt(stats.reviewedCards);
  const firstDelayedCorrect = Math.min(reviewedCards, toNonNegativeInt(stats.firstDelayedCorrect));
  const immediateRetries = toNonNegativeInt(stats.immediateRetries);
  const immediateCorrect = Math.min(immediateRetries, toNonNegativeInt(stats.immediateCorrect));

  const hasDelayedEvidence = delayedAttempts > 0;
  const delayedAccuracy = hasDelayedEvidence ? delayedCorrect / delayedAttempts : null;
  const delayedLabel = hasDelayedEvidence
    ? `${delayedCorrect} / ${delayedAttempts} delayed recall ${
        delayedAttempts === 1 ? 'answer' : 'answers'
      } correct`
    : 'No delayed recall attempts yet';

  const firstDelayedLabel =
    reviewedCards > 0
      ? `${firstDelayedCorrect} / ${reviewedCards} ${
          reviewedCards === 1 ? 'card' : 'cards'
        } right on first delayed try`
      : 'No reviewed cards yet';

  const immediateRetryLabel =
    immediateRetries === 0
      ? '0 immediate retries'
      : `${immediateCorrect} / ${immediateRetries} immediate ${
          immediateRetries === 1 ? 'retry' : 'retries'
        } (separate from delayed recall)`;

  return {
    stats: {
      ...stats,
      delayedAttempts,
      delayedCorrect,
      reviewedCards,
      firstDelayedCorrect,
      immediateRetries,
      immediateCorrect,
    },
    delayedAccuracy,
    delayedLabel,
    firstDelayedLabel,
    hasDelayedEvidence,
    immediateRetryLabel,
  };
}

function classifyCardStaleness(
  card: ReviewCard,
  entryMap: Map<string, Entry>,
  activeRevisions?: Record<string, string>,
): { reason: StaleCardReason; activeRevision?: string } | null {
  if (
    !card ||
    typeof card !== 'object' ||
    typeof card.id !== 'string' ||
    card.id.trim().length === 0 ||
    typeof card.documentId !== 'string' ||
    card.documentId.trim().length === 0 ||
    typeof card.prompt !== 'string' ||
    card.prompt.trim().length === 0 ||
    typeof card.answer !== 'string' ||
    card.answer.trim().length === 0 ||
    typeof card.dueAt !== 'number' ||
    !Number.isFinite(card.dueAt) ||
    typeof card.page !== 'number' ||
    !Number.isInteger(card.page) ||
    card.page < 0
  ) {
    return { reason: 'invalid-card' };
  }

  if (!entryMap.has(card.documentId)) {
    return { reason: 'removed-document' };
  }

  if (activeRevisions) {
    const pageKey = `${card.documentId}:${card.page}`;
    const expected = Object.hasOwn(activeRevisions, pageKey)
      ? activeRevisions[pageKey]
      : Object.hasOwn(activeRevisions, card.documentId)
        ? activeRevisions[card.documentId]
        : undefined;
    if (typeof expected === 'string' && expected.length > 0 && expected !== card.revision) {
      return { reason: 'revision-mismatch', activeRevision: expected };
    }
  }

  return null;
}

function makeCardPlanItem(
  card: ReviewCard,
  entryMap: Map<string, Entry>,
  examTomorrowSet: Set<string>,
  nowMs: number,
): ProjectedPlanItem {
  const entry = entryMap.get(card.documentId);
  const examTomorrow = examTomorrowSet.has(card.documentId);
  const overdueMs = Math.max(0, nowMs - card.dueAt);
  const overdueDays = Math.floor(overdueMs / 86_400_000);
  const dueStatus =
    overdueDays >= 1
      ? `Overdue by ${overdueDays} ${overdueDays === 1 ? 'day' : 'days'}`
      : 'Due now';
  const pageLabel = card.page > 0 ? `Page ${card.page}` : 'Document';

  return {
    id: `plan-card:${card.id}`,
    dedupeKey: `question:${card.documentId}:${card.questionId}`,
    kind: 'due-card',
    title: cleanExcerpt(card.prompt, 120) ?? card.prompt,
    detail: `${entry?.title ?? 'Source document'} · ${pageLabel} · ${dueStatus}`,
    docId: card.documentId,
    docTitle: entry?.title,
    examTomorrow,
    priority: examTomorrow ? 'exam-tomorrow' : 'due-recall',
    card,
    hasValidDoc: Boolean(entry),
    isBreak: false,
    minutes: null,
  };
}

function makeWeakPlanItem(
  item: WeakConceptItem,
  examTomorrowSet: Set<string>,
): ProjectedPlanItem {
  const examTomorrow = examTomorrowSet.has(item.docId);
  return {
    id: `plan-weak:${item.docId}:${normalizeTopicKey(item.concept)}`,
    dedupeKey: `concept:${item.docId}:${normalizeTopicKey(item.concept)}`,
    kind: 'weak-concept',
    title: `Revise: ${item.concept}`,
    detail: `${item.docTitle} · ${item.reason}`,
    docId: item.docId,
    docTitle: item.docTitle,
    examTomorrow,
    priority: examTomorrow ? 'exam-tomorrow' : 'weak-concept',
    weakConcept: item,
    hasValidDoc: true,
    isBreak: false,
    minutes: null,
  };
}

function makeBlockPlanItem(
  block: StudyBlock,
  entryMap: Map<string, Entry>,
  examTomorrowSet: Set<string>,
): ProjectedPlanItem {
  const isBreak = block.kind === 'break';
  const entry = block.docId ? entryMap.get(block.docId) : undefined;
  const examTomorrow = Boolean(!isBreak && block.docId && examTomorrowSet.has(block.docId));
  const minutes =
    typeof block.minutes === 'number' && Number.isFinite(block.minutes) && block.minutes > 0
      ? Math.round(block.minutes)
      : null;

  const strippedTopic = normalizeTopicKey(stripBlockPrefix(block.label));
  const dedupeKey = isBreak
    ? `break:${block.id}`
    : block.docId && strippedTopic
      ? `block:${block.docId}:${block.kind}:${strippedTopic}`
      : `block:${block.id}`;

  return {
    id: `plan-block:${block.id}`,
    dedupeKey,
    kind: 'study-block',
    title: block.label,
    detail: block.detail,
    docId: block.docId,
    docTitle: entry?.title ?? block.docTitle,
    examTomorrow,
    priority: examTomorrow ? 'exam-tomorrow' : 'scheduled-block',
    block,
    hasValidDoc: Boolean(entry),
    isBreak,
    minutes,
  };
}

/**
 * Pure single projection driving both Today and Study plan:
 * - Filters stale cards and stale mastery belonging to removed documents or outdated revisions
 * - Wraps `recallStats` and `dueCards` from `@/lib/recall` without fabricating percentages
 * - Prioritizes exam-tomorrow docs first, then due recall cards, then weak concepts, then study blocks
 * - Deduplicates scheduled work so the same question/concept/block is never scheduled twice
 * - Enforces optional `dailyCapacity` and reports `overflowCount` honestly
 */
export function projectReviewPlan(input: ReviewPlanProjectionInput): ReviewPlanProjection {
  const now = resolveClockMs(input.now);
  const dailyCapacity = normalizeCapacity(input.dailyCapacity);
  const entries = input.entries;
  const entryMap = new Map(entries.map((entry) => [entry.id, entry]));
  const examTomorrowDocIds = Array.from(
    new Set((input.examTomorrowDocIds ?? []).filter((id) => entryMap.has(id))),
  );
  const examTomorrowSet = new Set(examTomorrowDocIds);

  const cards = input.cards ?? [];
  const validCards: ReviewCard[] = [];
  const staleCards: StaleReviewCard[] = [];

  for (const card of cards) {
    const stale = classifyCardStaleness(card, entryMap, input.activeRevisions);
    if (stale) {
      staleCards.push({ card, reason: stale.reason, activeRevision: stale.activeRevision });
    } else {
      validCards.push(card);
    }
  }

  const rawDue = selectDueRecallCards(validCards, now);
  const orderedDueCards = [...rawDue].sort((a, b) => {
    const aExam = examTomorrowSet.has(a.documentId) ? 0 : 1;
    const bExam = examTomorrowSet.has(b.documentId) ? 0 : 1;
    if (aExam !== bExam) return aExam - bExam;
    if (a.dueAt !== b.dueAt) return a.dueAt - b.dueAt;
    return a.id.localeCompare(b.id);
  });

  const stats = computeRecallStats(validCards, now);
  const recall = summarizeHonestRecall(stats);

  const { summary: weakConcepts, allSortedWeak } = collectWeakConcepts(entries, input.mastery);

  const rawBlocks = input.blocks ?? [];
  const validBlocks: StudyBlock[] = [];
  let excludedStaleBlockCount = 0;

  for (const block of rawBlocks) {
    if (block.kind !== 'break' && block.docId && !entryMap.has(block.docId)) {
      excludedStaleBlockCount++;
      continue;
    }
    validBlocks.push(block);
  }

  // Bucket candidates into exam-tomorrow first, then due recall, weak concepts, and remaining blocks.
  const examDue: ProjectedPlanItem[] = [];
  const normalDue: ProjectedPlanItem[] = [];
  for (const card of orderedDueCards) {
    const item = makeCardPlanItem(card, entryMap, examTomorrowSet, now);
    if (item.examTomorrow) examDue.push(item);
    else normalDue.push(item);
  }

  const examWeak: ProjectedPlanItem[] = [];
  const normalWeak: ProjectedPlanItem[] = [];
  for (const weak of allSortedWeak) {
    const item = makeWeakPlanItem(weak, examTomorrowSet);
    if (item.examTomorrow) examWeak.push(item);
    else normalWeak.push(item);
  }

  const examBlocks: ProjectedPlanItem[] = [];
  const normalBlocks: ProjectedPlanItem[] = [];
  for (const block of validBlocks) {
    const item = makeBlockPlanItem(block, entryMap, examTomorrowSet);
    if (item.examTomorrow) examBlocks.push(item);
    else normalBlocks.push(item);
  }

  const candidates = [
    ...examDue,
    ...examWeak,
    ...examBlocks,
    ...normalDue,
    ...normalWeak,
    ...normalBlocks,
  ];

  const seenKeys = new Set<string>();
  const scheduledConceptTopics = new Set<string>();
  const scheduledCardPrompts = new Set<string>();
  const uniqueItems: ProjectedPlanItem[] = [];
  let deduplicatedCount = 0;

  for (const item of candidates) {
    if (seenKeys.has(item.dedupeKey)) {
      deduplicatedCount++;
      continue;
    }

    if (item.kind === 'study-block' && !item.isBreak && item.docId && item.block) {
      const normalizedTopic = normalizeTopicKey(stripBlockPrefix(item.block.label));
      const conceptAlias = `${item.docId}::${normalizedTopic}`;
      if (normalizedTopic && scheduledConceptTopics.has(conceptAlias)) {
        deduplicatedCount++;
        continue;
      }
      if (normalizedTopic && scheduledCardPrompts.has(conceptAlias)) {
        deduplicatedCount++;
        continue;
      }
    }

    seenKeys.add(item.dedupeKey);
    if (item.kind === 'weak-concept' && item.weakConcept) {
      scheduledConceptTopics.add(
        `${item.weakConcept.docId}::${normalizeTopicKey(item.weakConcept.concept)}`,
      );
    } else if (item.kind === 'due-card' && item.card) {
      scheduledCardPrompts.add(`${item.card.documentId}::${normalizeTopicKey(item.card.prompt)}`);
      scheduledCardPrompts.add(
        `${item.card.documentId}::${normalizeTopicKey(item.card.questionId)}`,
      );
    }
    uniqueItems.push(item);
  }

  const scheduledItems =
    dailyCapacity === null ? uniqueItems : uniqueItems.slice(0, dailyCapacity);
  const overflowItems = dailyCapacity === null ? [] : uniqueItems.slice(dailyCapacity);

  return {
    now,
    dailyCapacity,
    examTomorrowDocIds,
    scheduledItems,
    overflowItems,
    totalUniqueCount: uniqueItems.length,
    overflowCount: overflowItems.length,
    deduplicatedCount,
    dueCards: orderedDueCards,
    staleCards,
    staleCardCount: staleCards.length,
    excludedStaleMasteryCount: weakConcepts.excludedStaleCount,
    excludedStaleBlockCount,
    weakConcepts,
    recall,
  };
}
