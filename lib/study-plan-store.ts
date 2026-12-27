'use client';

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { getScopeSignal, studyPlanKeyForScope, subscribeScopeSignal } from '@/lib/auth/scope';
import { content, type Entry } from '@/lib/repository';
import {
  DEFAULT_HOURS_PER_DAY,
  WORDS_PER_MINUTE,
  addDaysIso,
  isSemanticWorkId,
  localIsoDay,
  msUntilNextLocalMidnight,
  parseIsoDay,
  validateHoursPerDay,
  type ParagraphSpan,
} from '@/lib/study-plan';

export type SelectionMode = 'default' | 'explicit';

export type StudyPlanPrefs = {
  v: 2;
  /** Regular target exam date (YYYY-MM-DD). Never overwritten by emergency sprint. */
  examDate: string;
  /** Validated hours per day (0.5..12 in 0.5-hour steps). */
  hoursPerDay: number;
  /** Emergency 1-day sprint toggle. */
  examTomorrow: boolean;
  /** Local YYYY-MM-DD when emergency sprint was turned on (prevents rolling forward after midnight). */
  sprintDate?: string;
  /** Distinguishes initial all-docs default from an explicit user selection. */
  selectionMode: SelectionMode;
  /** Selected document IDs when selectionMode === 'explicit'. */
  selectedIds: string[];
  /** Semantic sp2|... work IDs marked complete. */
  completedWorkIds: string[];
  /** Ambiguous pre-sp2 completion IDs kept as inactive history. */
  legacyCompletedIds: string[];
};

export type StoredMigrationSummary = {
  migratedFromV1: boolean;
  legacyCount: number;
  invalidHoursCorrected: boolean;
};

export function defaultStudyPlanPrefs(today = localIsoDay(new Date())): StudyPlanPrefs {
  return {
    v: 2,
    examDate: addDaysIso(today, 7),
    hoursPerDay: DEFAULT_HOURS_PER_DAY,
    examTomorrow: false,
    selectionMode: 'default',
    selectedIds: [],
    completedWorkIds: [],
    legacyCompletedIds: [],
  };
}

function dedupeStrings(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of values) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

/**
 * Parses and idempotently migrates stored study-plan preferences (v1 or v2).
 * Running this twice on its own output always produces the exact same object.
 */
export function parseStudyPlanPrefs(
  raw: string | null | undefined,
  today = localIsoDay(new Date()),
): { prefs: StudyPlanPrefs; migration: StoredMigrationSummary } {
  const fallback = defaultStudyPlanPrefs(today);
  const emptyMigration: StoredMigrationSummary = {
    migratedFromV1: false,
    legacyCount: 0,
    invalidHoursCorrected: false,
  };
  if (!raw || !raw.trim()) return { prefs: fallback, migration: emptyMigration };

  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return { prefs: fallback, migration: emptyMigration };
    }

    const isV2 = parsed.v === 2;
    const rawExamDate = typeof parsed.examDate === 'string' && parseIsoDay(parsed.examDate) ? parsed.examDate : fallback.examDate;
    const hoursCheck = validateHoursPerDay(parsed.hoursPerDay);
    const hoursPerDay = hoursCheck.ok ? hoursCheck.value : fallback.hoursPerDay;
    const examTomorrow = Boolean(parsed.examTomorrow);
    const rawSprintDate =
      typeof parsed.sprintDate === 'string' && parseIsoDay(parsed.sprintDate)
        ? parsed.sprintDate
        : undefined;
    const sprintDate = examTomorrow ? (rawSprintDate ?? today) : undefined;

    const selectedIds = dedupeStrings(parsed.selectedIds);
    const selectionMode: SelectionMode =
      parsed.selectionMode === 'explicit'
        ? 'explicit'
        : parsed.selectionMode === 'default'
          ? 'default'
          : selectedIds.length > 0
            ? 'explicit'
            : 'default';

    // Partition completions cleanly into semantic sp2|... vs inactive legacy history.
    const existingCompleted = dedupeStrings(isV2 ? parsed.completedWorkIds : parsed.completedIds);
    const existingLegacy = dedupeStrings(parsed.legacyCompletedIds);
    const completedWorkIds: string[] = [];
    const legacySet = new Set<string>(existingLegacy);

    for (const id of existingCompleted) {
      if (isSemanticWorkId(id)) {
        completedWorkIds.push(id);
      } else {
        legacySet.add(id);
      }
    }

    // Also include any v1 completedIds accidentally left alongside v2.
    if (isV2 && Array.isArray(parsed.completedIds)) {
      for (const id of dedupeStrings(parsed.completedIds)) {
        if (isSemanticWorkId(id)) {
          if (!completedWorkIds.includes(id)) completedWorkIds.push(id);
        } else {
          legacySet.add(id);
        }
      }
    }

    const legacyCompletedIds = [...legacySet];

    return {
      prefs: {
        v: 2,
        examDate: rawExamDate,
        hoursPerDay,
        examTomorrow,
        sprintDate,
        selectionMode,
        selectedIds,
        completedWorkIds,
        legacyCompletedIds,
      },
      migration: {
        migratedFromV1: !isV2,
        legacyCount: legacyCompletedIds.length,
        invalidHoursCorrected: !hoursCheck.ok && parsed.hoursPerDay !== undefined,
      },
    };
  } catch {
    return { prefs: fallback, migration: emptyMigration };
  }
}

export function resolveEffectiveExamState(
  prefs: Pick<StudyPlanPrefs, 'examDate' | 'examTomorrow' | 'sprintDate'>,
  today: string,
): {
  emergencyActive: boolean;
  sprintExpired: boolean;
  effectiveExamDate: string;
} {
  if (!prefs.examTomorrow) {
    return { emergencyActive: false, sprintExpired: false, effectiveExamDate: prefs.examDate };
  }
  if (prefs.sprintDate && prefs.sprintDate < today) {
    // Midnight passed since sprint started: do NOT silently roll the sprint forward forever.
    return { emergencyActive: false, sprintExpired: true, effectiveExamDate: prefs.examDate };
  }
  return { emergencyActive: true, sprintExpired: false, effectiveExamDate: addDaysIso(today, 1) };
}

// Per-scope in-memory fallback when localStorage is blocked (private browsing / quota).
const memoryStore = new Map<string, string>();
const scopeListeners = new Map<string, Set<() => void>>();

function notifyScope(scope: string) {
  const set = scopeListeners.get(scope);
  if (!set) return;
  for (const listener of set) listener();
}

export function readRawStudyPlanPrefs(scope: string): string {
  const key = studyPlanKeyForScope(scope);
  if (typeof window === 'undefined') return '';
  try {
    const value = window.localStorage.getItem(key);
    if (value !== null) {
      memoryStore.set(key, value);
      return value;
    }
    return memoryStore.get(key) ?? '';
  } catch {
    return memoryStore.get(key) ?? '';
  }
}

export function writeStudyPlanPrefs(scope: string, prefs: StudyPlanPrefs): boolean {
  const key = studyPlanKeyForScope(scope);
  const serialized = JSON.stringify(prefs);
  memoryStore.set(key, serialized);
  let persisted = false;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(key, serialized);
      persisted = true;
    } catch {
      /* Fallback stays in per-scope memory map. */
    }
  }
  notifyScope(scope);
  return persisted;
}

export function clearStudyPlanPrefs(scope: string): void {
  const key = studyPlanKeyForScope(scope);
  memoryStore.delete(key);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* Blocked storage. */
    }
  }
  notifyScope(scope);
}

export function subscribeStudyPlanPrefs(scope: string, listener: () => void): () => void {
  let set = scopeListeners.get(scope);
  if (!set) {
    set = new Set();
    scopeListeners.set(scope, set);
  }
  set.add(listener);

  const key = studyPlanKeyForScope(scope);
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) {
      if (event.newValue !== null) memoryStore.set(key, event.newValue);
      else memoryStore.delete(key);
      listener();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) scopeListeners.delete(scope);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

function subscribeHydration() {
  return () => {};
}

export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
}

/**
 * Returns the current local calendar date (YYYY-MM-DD) and automatically rolls over
 * when the clock crosses local midnight or when the tab regains focus/visibility.
 */
export function useLocalIsoDay(): string {
  const [day, setDay] = useState(() => localIsoDay(new Date()));

  useEffect(() => {
    let timer: number | undefined;
    const sync = () => {
      const current = localIsoDay(new Date());
      setDay((prev) => (prev === current ? prev : current));
      window.clearTimeout(timer);
      timer = window.setTimeout(sync, msUntilNextLocalMidnight(new Date()));
    };
    sync();
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return day;
}

/**
 * Account-scoped study plan preferences hook shared by both `/study-plan` and `/today`.
 * Immediately swaps snapshot on scope change so the previous account's plan never flashes.
 */
export function useStudyPlanPrefs(explicitScope?: string, todayIso?: string) {
  const subscribedScope = useSyncExternalStore(subscribeScopeSignal, getScopeSignal, () => 'guest');
  const scope = explicitScope ?? subscribedScope;
  const hydrated = useHydrated();
  const today = todayIso ?? localIsoDay(new Date());

  const subscribe = useCallback(
    (listener: () => void) => subscribeStudyPlanPrefs(scope, listener),
    [scope],
  );
  const getSnapshot = useCallback(() => readRawStudyPlanPrefs(scope), [scope]);
  const raw = useSyncExternalStore(subscribe, getSnapshot, () => '');

  const parsed = useMemo(() => parseStudyPlanPrefs(raw, today), [raw, today]);

  const updatePrefs = useCallback(
    (updater: (prev: StudyPlanPrefs) => StudyPlanPrefs) => {
      const current = parseStudyPlanPrefs(readRawStudyPlanPrefs(scope), today).prefs;
      writeStudyPlanPrefs(scope, updater(current));
    },
    [scope, today],
  );

  // Persist migrated v2 payload once if reading legacy v1 or expired sprint.
  useEffect(() => {
    if (!hydrated || !raw) return;
    if (parsed.migration.migratedFromV1) {
      writeStudyPlanPrefs(scope, parsed.prefs);
    }
  }, [hydrated, raw, parsed.migration.migratedFromV1, parsed.prefs, scope]);

  return {
    scope,
    hydrated,
    prefs: parsed.prefs,
    migration: parsed.migration,
    updatePrefs,
  };
}

export type DocumentPlanMeta = {
  wordCount: number;
  charCount: number;
  paragraphCount: number;
  estimatedMinutes: number;
  contentRevision: string;
  paragraphSpans: ParagraphSpan[];
};

const docMetaCache = new Map<string, DocumentPlanMeta>();

function computeTextMeta(text: string): DocumentPlanMeta {
  const charCount = text.length;
  const spans: ParagraphSpan[] = [];
  let totalWords = 0;
  let index = 0;
  for (const match of text.matchAll(/[^\r\n]+/g)) {
    const piece = match[0];
    if (!piece.trim()) continue;
    index++;
    const words = piece.match(/\S+/g)?.length ?? 0;
    totalWords += words;
    spans.push({
      index,
      start: match.index,
      end: match.index + piece.length,
      words,
    });
  }
  const estimatedMinutes = Math.max(1, Math.ceil(totalWords / WORDS_PER_MINUTE));
  return {
    wordCount: totalWords,
    charCount,
    paragraphCount: spans.length,
    estimatedMinutes,
    contentRevision: `len-${charCount}-w-${totalWords}`,
    paragraphSpans: spans,
  };
}

/**
 * Loads lightweight numeric length and paragraph-span metadata for text/notes documents
 * once per (scope, docId, hash), cached in memory. Never persists document text or reads
 * whole books on every render.
 */
export function useDocumentPlanMeta(scope: string, entries: readonly Entry[]): Record<string, DocumentPlanMeta> {
  const [state, setState] = useState<{ scope: string; map: Record<string, DocumentPlanMeta> }>({
    scope,
    map: {},
  });

  const entryKey = useMemo(
    () =>
      entries
        .filter((e) => e.kind !== 'PDF')
        .map((e) => `${e.id}:${e.hash}`)
        .sort()
        .join('|'),
    [entries],
  );

  useEffect(() => {
    let live = true;
    const active = scope;
    const textEntries = entries.filter((e) => e.kind !== 'PDF');
    if (textEntries.length === 0) {
      return;
    }

    async function load() {
      const next: Record<string, DocumentPlanMeta> = {};
      for (const entry of textEntries) {
        if (!live || getScopeSignal() !== active) return;
        const cacheKey = `${active}::${entry.id}::${entry.hash}`;
        const cached = docMetaCache.get(cacheKey);
        if (cached) {
          next[entry.id] = cached;
          continue;
        }
        try {
          const data = await content(entry.id, active);
          if (!live || getScopeSignal() !== active) return;
          if (!data) continue;
          const text = typeof data === 'string' ? data : (await data.text()).trim();
          const meta = computeTextMeta(text);
          docMetaCache.set(cacheKey, meta);
          next[entry.id] = meta;
        } catch {
          /* Ignore unreadable entries; planner falls back gracefully. */
        }
      }
      if (live && getScopeSignal() === active) {
        setState({ scope: active, map: next });
      }
    }

    void load();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, entryKey]);

  return state.scope === scope ? state.map : {};
}
