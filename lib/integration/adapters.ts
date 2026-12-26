import type { Entry, ConceptMastery } from '@/lib/repository';
import { buildStudyPlan, formatIsoDay, type StudyBlock } from '@/lib/study-plan';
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

export function buildTodayStudyBlocks(
  entries: readonly Entry[],
  mastery: readonly ConceptMastery[],
  todayIso = formatIsoDay(new Date()),
): StudyBlock[] {
  if (entries.length === 0) return [];
  const validIds = new Set(entries.map((e) => e.id));
  const weakTopics = mastery
    .filter((m) => validIds.has(m.docId) && m.hits + m.misses > 0)
    .map((m) => ({
      docId: m.docId,
      concept: m.concept,
      accuracy: m.hits / (m.hits + m.misses),
    }))
    .filter((t) => t.accuracy < 0.8);

  const plan = buildStudyPlan({
    documents: entries.map((e) => ({
      id: e.id,
      title: e.title,
      kind: e.kind,
      pageCount: e.count,
      currentPage: e.position?.page,
    })),
    weakTopics,
    startDate: todayIso,
    examDate: todayIso,
    hoursPerDay: 2,
    examTomorrow: false,
  });

  return plan.days[0]?.blocks ?? [];
}
