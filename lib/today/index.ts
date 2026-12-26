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

function toNonNegativeInt(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

function toTimestamp(value: number): number {
  return Number.isFinite(value) ? value : -Infinity;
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

/**
 * Summarizes weak concepts strictly from real quiz attempt counts belonging to
 * documents currently present in `entries`. Stale mastery for removed documents
 * and zero-attempt records are excluded.
 */
export function deriveWeakConcepts(
  entries: Entry[],
  mastery: ConceptMastery[],
): WeakConceptSummary {
  const entryMap = new Map(entries.map((entry) => [entry.id, entry]));
  let excludedStaleCount = 0;

  if (entries.length === 0) {
    for (const record of mastery) {
      if (!entryMap.has(record.docId)) excludedStaleCount++;
    }
    return {
      state: 'no-books',
      items: [],
      hiddenCount: 0,
      totalWeakCount: 0,
      attemptedConceptCount: 0,
      totalQuizAnswers: 0,
      excludedStaleCount,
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
    state,
    items: sortedItems.slice(0, MAX_VISIBLE_WEAK_CONCEPTS),
    hiddenCount: Math.max(0, sortedItems.length - MAX_VISIBLE_WEAK_CONCEPTS),
    totalWeakCount: sortedItems.length,
    attemptedConceptCount,
    totalQuizAnswers,
    excludedStaleCount,
  };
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
