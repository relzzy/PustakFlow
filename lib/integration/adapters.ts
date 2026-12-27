import type { Entry, ConceptMastery } from '@/lib/repository';
import {
  buildStudyPlan,
  localIsoDay,
  normalizeConceptKey,
  type PlanDocumentInput,
  type StudyBlock,
  type StudyDay,
  type StudyPlanResult,
  type WeakTopicInput,
} from '@/lib/study-plan';
import {
  resolveEffectiveExamState,
  type DocumentPlanMeta,
  type StudyPlanPrefs,
} from '@/lib/study-plan-store';
import {
  INITIAL_TOUR_CHECKPOINT,
  advanceTour,
  type TourCheckpoint,
  type TourEvent,
} from '@/lib/reader-tour/steps';
import type { ProfileState } from '@/lib/profile-view';
import type { AccountStatus, LearningPath } from '@/lib/auth';

export function lastOpenedStorageKey(scope: string): string {
  const safe = scope.startsWith('user:') ? `u_${scope.slice(5)}` : 'guest';
  return `pustakflow.scope.${safe}.last-opened`;
}

export function readLastOpened(scope: string): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = window.localStorage.getItem(lastOpenedStorageKey(scope));
    return raw && raw.trim() ? raw.trim() : undefined;
  } catch {
    return undefined;
  }
}

export function recordLastOpened(scope: string, docId: string): void {
  if (typeof window === 'undefined' || !docId.trim()) return;
  try {
    window.localStorage.setItem(lastOpenedStorageKey(scope), docId.trim());
  } catch {
    /* Storage can be blocked in private browsing. */
  }
}

export function toProfileState(status: AccountStatus): ProfileState {
  if (status === 'signed-in') return 'signed-in';
  if (status === 'pending') return 'pending';
  return 'guest';
}

export function pathsEqual(a: readonly LearningPath[], b: readonly LearningPath[]): boolean {
  if (a.length !== b.length) return false;
  return a.every(
    (item, idx) =>
      item.role === b[idx].role &&
      item.steps.length === b[idx].steps.length &&
      item.steps.every((s, j) => s === b[idx].steps[j]),
  );
}

export function getActiveTourCheckpoint(checkpoint: TourCheckpoint | null): TourCheckpoint {
  return checkpoint ?? INITIAL_TOUR_CHECKPOINT;
}

export function nextTourCheckpoint(
  checkpoint: TourCheckpoint | null,
  event: TourEvent,
): TourCheckpoint {
  return advanceTour(getActiveTourCheckpoint(checkpoint), event);
}

export type ScopedScheduleResult = {
  plan: StudyPlanResult;
  todayDay?: StudyDay;
  todayBlocks: StudyBlock[];
  activeIds: string[];
  selectedDocs: PlanDocumentInput[];
  selectionExhausted: boolean;
  effectiveExamDate: string;
  emergencyActive: boolean;
  sprintExpired: boolean;
  scheduledWeakTopics: WeakTopicInput[];
  libraryWeakTopics: WeakTopicInput[];
  outsideScopeWeakCount: number;
  completedSet: Set<string>;
  totalActionBlocks: number;
  completedActionBlocks: number;
  todayActionBlocks: number;
  todayCompletedActionBlocks: number;
};

export const PLANNER_WEAK_THRESHOLD = 0.8;

export function toPlanDocument(entry: Entry, meta?: DocumentPlanMeta): PlanDocumentInput {
  return {
    id: entry.id,
    title: entry.title,
    kind: entry.kind,
    pageCount: entry.kind === 'PDF' ? entry.count : undefined,
    currentPage: entry.kind === 'PDF' ? entry.position?.page : undefined,
    currentOffset: entry.kind !== 'PDF' ? entry.position?.offset : undefined,
    wordCount: meta?.wordCount,
    charCount: meta?.charCount,
    paragraphCount: meta?.paragraphCount,
    estimatedMinutes: meta?.estimatedMinutes,
    contentRevision:
      meta?.contentRevision ??
      (entry.kind === 'PDF' && entry.count ? `pages-${entry.count}` : `hash-${entry.hash.slice(0, 12)}`),
    paragraphSpans: meta?.paragraphSpans,
  };
}

/**
 * Single pure schedule computation shared by both `/study-plan` and `/today`.
 * Guarantees exact agreement on selected documents, effective exam date, budget,
 * block order, targets, breaks, completion state, and totals.
 */
export function computeScopedSchedule(args: {
  entries: readonly Entry[];
  mastery: readonly ConceptMastery[];
  prefs: Pick<
    StudyPlanPrefs,
    'examDate' | 'hoursPerDay' | 'examTomorrow' | 'sprintDate' | 'selectionMode' | 'selectedIds' | 'completedWorkIds'
  >;
  todayIso: string;
  docMeta?: Record<string, DocumentPlanMeta>;
}): ScopedScheduleResult {
  const { entries, mastery, prefs, todayIso, docMeta } = args;
  const entryMap = new Map(entries.map((e) => [e.id, e]));

  let activeIds: string[];
  let selectionExhausted = false;
  if (prefs.selectionMode === 'explicit') {
    activeIds = prefs.selectedIds.filter((id) => entryMap.has(id));
    selectionExhausted = entries.length > 0 && activeIds.length === 0;
  } else {
    activeIds = entries.map((e) => e.id);
  }

  const activeSet = new Set(activeIds);
  const selectedEntries = entries.filter((e) => activeSet.has(e.id));
  const selectedDocs = selectedEntries.map((entry) => toPlanDocument(entry, docMeta?.[entry.id]));

  const libraryWeakTopics: WeakTopicInput[] = mastery
    .filter((m) => entryMap.has(m.docId) && m.hits + m.misses > 0)
    .map((m) => ({
      docId: m.docId,
      concept: m.concept,
      accuracy: m.hits / (m.hits + m.misses),
    }))
    .filter((t) => t.accuracy < PLANNER_WEAK_THRESHOLD);

  const scheduledWeakTopics = libraryWeakTopics.filter((t) => activeSet.has(t.docId));

  const seenLibraryWeak = new Set<string>();
  const seenOutsideWeak = new Set<string>();
  for (const topic of libraryWeakTopics) {
    const key = `${topic.docId}::${normalizeConceptKey(topic.concept)}`;
    if (seenLibraryWeak.has(key)) continue;
    seenLibraryWeak.add(key);
    if (!activeSet.has(topic.docId)) {
      seenOutsideWeak.add(key);
    }
  }

  const { emergencyActive, sprintExpired, effectiveExamDate } = resolveEffectiveExamState(
    prefs,
    todayIso,
  );

  const plan = buildStudyPlan({
    documents: selectedDocs,
    weakTopics: scheduledWeakTopics,
    startDate: todayIso,
    examDate: prefs.examDate,
    hoursPerDay: prefs.hoursPerDay,
    examTomorrow: emergencyActive,
  });

  const completedSet = new Set(prefs.completedWorkIds);
  const todayDay = plan.days[0];
  const todayBlocks = todayDay?.blocks ?? [];

  let totalActionBlocks = 0;
  let completedActionBlocks = 0;
  for (const day of plan.days) {
    for (const block of day.blocks) {
      if (block.kind === 'break') continue;
      totalActionBlocks++;
      if (completedSet.has(block.id)) completedActionBlocks++;
    }
  }

  let todayActionBlocks = 0;
  let todayCompletedActionBlocks = 0;
  for (const block of todayBlocks) {
    if (block.kind === 'break') continue;
    todayActionBlocks++;
    if (completedSet.has(block.id)) todayCompletedActionBlocks++;
  }

  return {
    plan,
    todayDay,
    todayBlocks,
    activeIds,
    selectedDocs,
    selectionExhausted,
    effectiveExamDate,
    emergencyActive,
    sprintExpired,
    scheduledWeakTopics,
    libraryWeakTopics,
    outsideScopeWeakCount: seenOutsideWeak.size,
    completedSet,
    totalActionBlocks,
    completedActionBlocks,
    todayActionBlocks,
    todayCompletedActionBlocks,
  };
}

export function buildTodayStudyBlocks(
  entries: readonly Entry[],
  mastery: readonly ConceptMastery[],
  todayIso = localIsoDay(new Date()),
  prefs?: Pick<
    StudyPlanPrefs,
    'examDate' | 'hoursPerDay' | 'examTomorrow' | 'sprintDate' | 'selectionMode' | 'selectedIds' | 'completedWorkIds'
  >,
  docMeta?: Record<string, DocumentPlanMeta>,
): StudyBlock[] {
  if (entries.length === 0) return [];
  const effectivePrefs = prefs ?? {
    examDate: todayIso,
    hoursPerDay: 2,
    examTomorrow: false,
    selectionMode: 'default' as const,
    selectedIds: [],
    completedWorkIds: [],
  };
  return computeScopedSchedule({
    entries,
    mastery,
    prefs: effectivePrefs,
    todayIso,
    docMeta,
  }).todayBlocks;
}
