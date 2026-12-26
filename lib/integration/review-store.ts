import {
  createReviewStore,
  type ReviewCard,
  type ReviewStorage,
  type ReviewStore,
} from '@/lib/recall';
import { projectReviewPlan, type ReviewPlanProjection } from '@/lib/today';
import type { ConceptMastery, Entry } from '@/lib/repository';
import type { StudyBlock } from '@/lib/study-plan';

export const RECALL_STORAGE_PREFIX = 'pustakflow.recall.v1';

export type FeatureSwitches = {
  guidedActionsEnabled: boolean;
  freeFormChatEnabled: boolean;
  roomsEnabled: boolean;
};

/**
 * Guided actions always stay enabled even when free-form chat or Live Rooms are off.
 */
export function getFeatureSwitches(env: Record<string, string | undefined> = process.env): FeatureSwitches {
  return {
    guidedActionsEnabled: true,
    freeFormChatEnabled: env.NEXT_PUBLIC_SMRITI_CHAT_ENABLED === '1',
    roomsEnabled: env.NEXT_PUBLIC_ROOMS_ENABLED === '1',
  };
}

export function reviewNamespaceForScope(scope: string): string {
  const safe = scope.startsWith('user:') ? `u_${scope.slice(5)}` : 'guest';
  return `${RECALL_STORAGE_PREFIX}.${safe}`;
}

function browserStorageOrUndefined(): { storage?: ReviewStorage; memoryOnly: boolean } {
  if (typeof window === 'undefined') return { memoryOnly: true };
  const probe = 'pustakflow.__recall_probe__';
  try {
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return { storage: window.localStorage, memoryOnly: false };
  } catch {
    return { memoryOnly: true };
  }
}

export function openScopedReviewStore(
  scope: string,
  options?: { clock?: () => number; storage?: ReviewStorage; memoryOnly?: boolean },
): ReviewStore {
  const namespace = reviewNamespaceForScope(scope);
  if (options?.storage !== undefined || options?.memoryOnly !== undefined) {
    return createReviewStore({
      namespace,
      clock: options.clock,
      storage: options.storage,
      memoryOnly: options.memoryOnly,
    });
  }
  const resolved = browserStorageOrUndefined();
  return createReviewStore({
    namespace,
    clock: options?.clock,
    storage: resolved.storage,
    memoryOnly: resolved.memoryOnly,
  });
}

export async function saveQuizQuestionForReview(
  store: ReviewStore,
  args: {
    documentId: string;
    page: number;
    revision: string;
    questionId: string;
    prompt: string;
    answer: string;
    evidence: {
      blockId: string;
      quote: string;
      start: number;
      end: number;
    };
    now?: number;
  },
): Promise<ReviewCard> {
  return store.save(
    {
      questionId: args.questionId,
      prompt: args.prompt,
      answer: args.answer,
      evidence: args.evidence,
      documentId: args.documentId,
      page: args.page,
      revision: args.revision,
    },
    { now: args.now },
  );
}

export async function purgeDocumentReviewCards(
  scope: string,
  documentId: string,
  options?: { storage?: ReviewStorage; memoryOnly?: boolean },
): Promise<number> {
  const store = openScopedReviewStore(scope, options);
  return store.invalidate({ documentId });
}

export function buildSharedDueProjection(args: {
  entries: Entry[];
  mastery: ConceptMastery[];
  blocks: StudyBlock[];
  cards: ReviewCard[];
  now: number;
  dailyCapacity?: number;
  examTomorrowDocIds?: string[];
  activeRevisions?: Record<string, string>;
}): ReviewPlanProjection {
  return projectReviewPlan({
    entries: args.entries,
    mastery: args.mastery,
    blocks: args.blocks,
    cards: args.cards,
    now: args.now,
    dailyCapacity: args.dailyCapacity ?? 6,
    examTomorrowDocIds: args.examTomorrowDocIds,
    activeRevisions: args.activeRevisions,
  });
}
