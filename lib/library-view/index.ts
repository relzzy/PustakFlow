import type { LessonLanguage, LessonMode } from '@/lib/lesson';
import type { Entry } from '@/lib/repository';

export type LibraryScope = 'device' | 'temporary';

export type LibraryLessonSummary = {
  id: string;
  docId: string;
  title: string;
  page?: number;
  mode?: LessonMode;
  language?: LessonLanguage;
  updatedAt?: number;
  nodeCount?: number;
};

export type LibraryRemoveError = {
  docId: string;
  message: string;
};

export type LibraryEntryProgress = {
  /** Truthful progress or type label; never invents percentages for Notes or invalid totals. */
  label: string;
  /** Integer percentage 0–100 only when showPercent is true. */
  percent?: number;
  /** True only for non-Notes entries with valid integer total and current page. */
  showPercent: boolean;
  currentPage?: number;
  totalPages?: number;
};

export type LibraryContentState = 'empty' | 'filtered-empty' | 'populated';

export type LibrarySearchOptions = {
  lastOpenedId?: string;
  missingFileIds?: readonly string[];
};

export type LibrarySearchResult = {
  state: LibraryContentState;
  normalizedQuery: string;
  totalEntries: number;
  totalValidLessons: number;
  entries: Entry[];
  lessons: LibraryLessonSummary[];
  lessonsByDoc: Map<string, LibraryLessonSummary[]>;
  entryById: Map<string, Entry>;
  validLastOpenedId?: string;
  lastOpenedEntry?: Entry;
  missingFileSet: ReadonlySet<string>;
};

export type PaginationSlice<T> = {
  visible: T[];
  remaining: number;
  hasMore: boolean;
};

export const DEFAULT_LIBRARY_PAGE_SIZE = 24;
export const DEFAULT_LESSONS_PAGE_SIZE = 12;

const LESSON_MODE_LABELS: Record<LessonMode, string> = {
  visual: 'Visual lesson',
  simplified: 'Simplified',
  exam: 'Exam prep',
};

const LESSON_LANGUAGE_LABELS: Record<LessonLanguage, string> = {
  en: 'English',
  kn: 'ಕನ್ನಡ',
  hi: 'हिन्दी',
  ta: 'தமிழ்',
  te: 'తెలుగు',
  ml: 'മലയാളം',
  bn: 'বাংলা',
  mr: 'मराठी',
  gu: 'ગુજરાતી',
  pa: 'ਪੰਜਾਬੀ',
  od: 'ଓଡ଼ିଆ',
};

const LESSON_LANGUAGE_SEARCH_ALIASES: Record<LessonLanguage, string> = {
  en: 'en english',
  kn: 'kn kannada ಕನ್ನಡ',
  hi: 'hi hindi हिन्दी',
  ta: 'ta tamil தமிழ்',
  te: 'te telugu తెలుగు',
  ml: 'ml malayalam മലയാളം',
  bn: 'bn bengali bangla বাংলা',
  mr: 'mr marathi मराठी',
  gu: 'gu gujarati ગુજરાતી',
  pa: 'pa punjabi ਪੰਜਾਬੀ',
  od: 'od or odia oriya ଓଡ଼ିଆ',
};

const UTC_DATE_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/**
 * Normalizes user queries and searchable text for case-insensitive matching
 * across English, Kannada, and Hindi (Unicode NFC normalization prevents
 * combining-mark mismatches).
 */
export function normalizeSearchText(value: string): string {
  return value.normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase();
}

/**
 * Returns `lastOpenedId` only when it matches an actual entry currently in `entries`.
 */
export function getValidLastOpenedId(
  entries: readonly Entry[],
  lastOpenedId?: string,
): string | undefined {
  if (!lastOpenedId) return undefined;
  return entries.some((entry) => entry.id === lastOpenedId) ? lastOpenedId : undefined;
}

/**
 * Returns a new sorted array of entries without mutating input.
 * A valid `lastOpenedId` is promoted first; remaining entries are ordered
 * newest `created` first with a deterministic `id` tiebreaker.
 */
export function sortLibraryEntries(
  entries: readonly Entry[],
  options?: { lastOpenedId?: string },
): Entry[] {
  const validLastId = getValidLastOpenedId(entries, options?.lastOpenedId);
  return [...entries].sort((a, b) => {
    if (validLastId) {
      if (a.id === validLastId && b.id !== validLastId) return -1;
      if (b.id === validLastId && a.id !== validLastId) return 1;
    }
    const createdA = Number.isFinite(a.created) ? a.created : 0;
    const createdB = Number.isFinite(b.created) ? b.created : 0;
    if (createdB !== createdA) return createdB - createdA;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Computes a truthful progress summary for a library entry.
 * Percentages are strictly hidden for `Notes`, unopened documents, and invalid totals.
 */
export function formatEntryProgress(entry: Entry): LibraryEntryProgress {
  if (entry.kind === 'Notes') {
    return { label: 'Notes', showPercent: false };
  }

  if (entry.kind === 'PDF') {
    const total = entry.count;
    const hasValidTotal =
      typeof total === 'number' && Number.isInteger(total) && total > 0 && Number.isFinite(total);
    if (!hasValidTotal) {
      return { label: 'PDF', showPercent: false };
    }

    const page = entry.position?.page;
    const hasValidPage =
      typeof page === 'number' && Number.isInteger(page) && page >= 1 && page <= total;
    if (hasValidPage) {
      const percent = Math.max(0, Math.min(100, Math.round((page / total) * 100)));
      return {
        label: `Page ${page} of ${total}`,
        percent,
        showPercent: true,
        currentPage: page,
        totalPages: total,
      };
    }

    return {
      label: total === 1 ? '1 page' : `${total} pages`,
      showPercent: false,
      totalPages: total,
    };
  }

  return { label: 'TXT', showPercent: false };
}

/**
 * Produces a truthful activity label for an entry.
 * Never labels `Entry.created` as "Last read" or "Last opened".
 */
export function getEntryActivityLabel(entry: Entry, isLastOpened: boolean): string {
  if (isLastOpened) {
    return 'Last opened';
  }
  if (typeof entry.created === 'number' && Number.isFinite(entry.created) && entry.created > 0) {
    return `Added ${UTC_DATE_FORMATTER.format(new Date(entry.created))}`;
  }
  return 'Not opened yet';
}

/**
 * Truncates an excerpt cleanly on grapheme boundaries so Kannada/Hindi
 * aksharas and surrogate pairs are never split mid-character.
 */
export function formatEntryExcerpt(text?: string, maxGraphemes = 180): string {
  if (!text) return '';
  const collapsed = text.replace(/\s+/g, ' ').trim();
  if (!collapsed) return '';
  const limit = Math.max(16, Math.floor(maxGraphemes));

  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    const parts = Array.from(segmenter.segment(collapsed), (part) => part.segment);
    if (parts.length <= limit) return collapsed;
    const sliced = parts.slice(0, limit).join('');
    const lastSpace = sliced.lastIndexOf(' ');
    const cut = lastSpace > sliced.length * 0.72 ? sliced.slice(0, lastSpace) : sliced;
    return `${cut.trimEnd()}…`;
  }

  const chars = Array.from(collapsed);
  if (chars.length <= limit) return collapsed;
  return `${chars.slice(0, limit).join('').trimEnd()}…`;
}

/**
 * Builds an O(1) lookup set for missing local file IDs.
 */
export function createMissingFileSet(missingFileIds?: readonly string[]): ReadonlySet<string> {
  if (!missingFileIds?.length) return new Set();
  return new Set(missingFileIds.filter(Boolean));
}

/**
 * Excludes stale lessons whose owning `docId` does not exist in `entries`
 * and deduplicates by lesson `id`. Never exposes broken links to deleted documents.
 */
export function filterStaleLessons(
  lessons: readonly LibraryLessonSummary[],
  entries: readonly Entry[],
): LibraryLessonSummary[] {
  const validDocIds = new Set(entries.map((entry) => entry.id));
  const seen = new Set<string>();
  const kept: LibraryLessonSummary[] = [];

  for (const lesson of lessons) {
    if (!lesson.id || !lesson.docId || !validDocIds.has(lesson.docId)) continue;
    if (seen.has(lesson.id)) continue;
    seen.add(lesson.id);
    kept.push(lesson);
  }

  return kept.sort((a, b) => {
    const timeA = typeof a.updatedAt === 'number' && Number.isFinite(a.updatedAt) ? a.updatedAt : 0;
    const timeB = typeof b.updatedAt === 'number' && Number.isFinite(b.updatedAt) ? b.updatedAt : 0;
    if (timeB !== timeA) return timeB - timeA;
    return a.title.localeCompare(b.title);
  });
}

/**
 * Groups valid lessons by their parent `docId`.
 */
export function groupLessonsByDoc(
  lessons: readonly LibraryLessonSummary[],
): Map<string, LibraryLessonSummary[]> {
  const map = new Map<string, LibraryLessonSummary[]>();
  for (const lesson of lessons) {
    const list = map.get(lesson.docId);
    if (list) list.push(lesson);
    else map.set(lesson.docId, [lesson]);
  }
  return map;
}

/**
 * Formats optional lesson metadata (page, mode, language, concept count).
 */
export function formatLessonMeta(lesson: LibraryLessonSummary): string {
  const parts: string[] = [];
  if (typeof lesson.page === 'number' && Number.isInteger(lesson.page) && lesson.page > 0) {
    parts.push(`Page ${lesson.page}`);
  }
  if (lesson.mode) {
    parts.push(LESSON_MODE_LABELS[lesson.mode]);
  }
  if (lesson.language) {
    parts.push(LESSON_LANGUAGE_LABELS[lesson.language]);
  }
  if (
    typeof lesson.nodeCount === 'number' &&
    Number.isInteger(lesson.nodeCount) &&
    lesson.nodeCount > 0
  ) {
    parts.push(lesson.nodeCount === 1 ? '1 concept' : `${lesson.nodeCount} concepts`);
  }
  return parts.join(' · ');
}

function buildLessonSearchCorpus(lesson: LibraryLessonSummary, parent?: Entry): string {
  const parts = [lesson.title];
  if (lesson.mode) {
    parts.push(lesson.mode, LESSON_MODE_LABELS[lesson.mode]);
  }
  if (lesson.language) {
    parts.push(LESSON_LANGUAGE_SEARCH_ALIASES[lesson.language]);
  }
  if (parent) {
    parts.push(parent.title, parent.kind);
  }
  return normalizeSearchText(parts.join(' '));
}

function buildEntrySearchCorpus(entry: Entry, lessons: readonly LibraryLessonSummary[]): string {
  const parts: string[] = [entry.title, entry.kind, entry.excerpt ?? ''];
  for (const lesson of lessons) {
    parts.push(lesson.title);
    if (lesson.mode) parts.push(lesson.mode, LESSON_MODE_LABELS[lesson.mode]);
    if (lesson.language) parts.push(LESSON_LANGUAGE_SEARCH_ALIASES[lesson.language]);
  }
  return normalizeSearchText(parts.join(' '));
}

/**
 * Pure search, sort, stale-lesson pruning, and empty-state derivation helper
 * for the controlled Library view.
 */
export function searchLibrary(
  entries: readonly Entry[],
  lessons: readonly LibraryLessonSummary[],
  query: string,
  options?: LibrarySearchOptions,
): LibrarySearchResult {
  const sortedEntries = sortLibraryEntries(entries, { lastOpenedId: options?.lastOpenedId });
  const entryById = new Map(sortedEntries.map((entry) => [entry.id, entry]));
  const validLastOpenedId = getValidLastOpenedId(sortedEntries, options?.lastOpenedId);
  const lastOpenedEntry = validLastOpenedId ? entryById.get(validLastOpenedId) : undefined;
  const missingFileSet = createMissingFileSet(options?.missingFileIds);

  const validLessons = filterStaleLessons(lessons, sortedEntries);
  const lessonsByDoc = groupLessonsByDoc(validLessons);
  const normalizedQuery = normalizeSearchText(query);

  if (sortedEntries.length === 0) {
    return {
      state: 'empty',
      normalizedQuery,
      totalEntries: 0,
      totalValidLessons: 0,
      entries: [],
      lessons: [],
      lessonsByDoc,
      entryById,
      validLastOpenedId: undefined,
      lastOpenedEntry: undefined,
      missingFileSet,
    };
  }

  if (!normalizedQuery) {
    return {
      state: 'populated',
      normalizedQuery,
      totalEntries: sortedEntries.length,
      totalValidLessons: validLessons.length,
      entries: sortedEntries,
      lessons: validLessons,
      lessonsByDoc,
      entryById,
      validLastOpenedId,
      lastOpenedEntry,
      missingFileSet,
    };
  }

  const matchedEntries = sortedEntries.filter((entry) =>
    buildEntrySearchCorpus(entry, lessonsByDoc.get(entry.id) ?? []).includes(normalizedQuery),
  );
  const matchedLessons = validLessons.filter((lesson) =>
    buildLessonSearchCorpus(lesson, entryById.get(lesson.docId)).includes(normalizedQuery),
  );

  const state: LibraryContentState =
    matchedEntries.length === 0 && matchedLessons.length === 0 ? 'filtered-empty' : 'populated';

  return {
    state,
    normalizedQuery,
    totalEntries: sortedEntries.length,
    totalValidLessons: validLessons.length,
    entries: matchedEntries,
    lessons: matchedLessons,
    lessonsByDoc,
    entryById,
    validLastOpenedId,
    lastOpenedEntry,
    missingFileSet,
  };
}

/**
 * Slices a large list for progressive client-side rendering ("Show more")
 * without external virtualization dependencies.
 */
export function getLibraryPaginationSlice<T>(
  items: readonly T[],
  visibleCount: number,
): PaginationSlice<T> {
  const safeLimit = Number.isFinite(visibleCount)
    ? Math.max(1, Math.floor(visibleCount))
    : items.length;
  if (items.length <= safeLimit) {
    return { visible: [...items], remaining: 0, hasMore: false };
  }
  return {
    visible: items.slice(0, safeLimit),
    remaining: items.length - safeLimit,
    hasMore: true,
  };
}
