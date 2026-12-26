'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { TodayView } from '@/components/today';
import { ReaderTour } from '@/components/reader-tour';
import type { ReviewFeedback, ReviewResultIntent } from '@/components/review-session';
import { useAccount, useTourCheckpoint } from '@/lib/auth';
import { useSession } from '@/lib/session';
import { listMastery, type ConceptMastery } from '@/lib/repository';
import { recallStats as computeRecallStats, type ReviewCard } from '@/lib/recall';
import {
  buildTodayStudyBlocks,
  getActiveTourCheckpoint,
  nextTourCheckpoint,
  readLastOpened,
} from '@/lib/integration/adapters';
import {
  buildSharedDueProjection,
  openScopedReviewStore,
  reviewNamespaceForScope,
} from '@/lib/integration/review-store';

export function TodayHost() {
  const router = useRouter();
  const { status, scope, preferences } = useAccount();
  const { entries, ready, unavailable } = useSession();
  const { checkpoint, saveTourCheckpoint } = useTourCheckpoint();
  const [masteryState, setMasteryState] = useState<{ scope: string; records: ConceptMastery[] }>({
    scope,
    records: [],
  });
  const [lastOpenedState, setLastOpenedState] = useState<{ scope: string; id?: string }>({
    scope,
    id: undefined,
  });
  const [reviewState, setReviewState] = useState<{
    scope: string;
    cards: ReviewCard[];
    now: number;
  }>({
    scope,
    cards: [],
    now: 0,
  });
  const [lastFeedback, setLastFeedback] = useState<ReviewFeedback | null>(null);

  const loadScopeState = useCallback(async (activeScope: string) => {
    const store = openScopedReviewStore(activeScope);
    const storedLast = readLastOpened(activeScope);
    const [records, cards] = await Promise.all([
      listMastery(undefined, activeScope).catch(() => []),
      store.listAll().catch(() => []),
    ]);
    return { activeScope, storedLast, records, cards, now: Date.now() };
  }, []);

  useEffect(() => {
    let live = true;
    const active = scope;
    void loadScopeState(active).then((snap) => {
      if (!live) return;
      setLastOpenedState({ scope: snap.activeScope, id: snap.storedLast });
      setMasteryState({ scope: snap.activeScope, records: snap.records });
      setReviewState({ scope: snap.activeScope, cards: snap.cards, now: snap.now });
    });

    const nsPrefix = reviewNamespaceForScope(active);
    const onStorage = (event: StorageEvent) => {
      if (event.key && event.key.startsWith(nsPrefix)) {
        void loadScopeState(active).then((snap) => {
          if (!live) return;
          setReviewState({ scope: snap.activeScope, cards: snap.cards, now: snap.now });
        });
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      live = false;
      window.removeEventListener('storage', onStorage);
    };
  }, [entries, scope, loadScopeState]);

  const lastOpenedId = lastOpenedState.scope === scope ? lastOpenedState.id : undefined;
  const activeMastery = useMemo(
    () => (masteryState.scope === scope ? masteryState.records : []),
    [masteryState, scope],
  );
  const activeCards = useMemo(
    () => (reviewState.scope === scope ? reviewState.cards : []),
    [reviewState, scope],
  );
  const activeNow = reviewState.scope === scope && reviewState.now > 0 ? reviewState.now : undefined;

  const blocks = useMemo(
    () => buildTodayStudyBlocks(entries, activeMastery),
    [entries, activeMastery],
  );

  const stats = useMemo(
    () => (activeNow !== undefined ? computeRecallStats(activeCards, activeNow) : undefined),
    [activeCards, activeNow],
  );

  const reviewProjection = useMemo(
    () =>
      activeNow !== undefined
        ? buildSharedDueProjection({
            entries,
            mastery: activeMastery,
            blocks,
            cards: activeCards,
            now: activeNow,
          })
        : undefined,
    [entries, activeMastery, blocks, activeCards, activeNow],
  );

  const handleRecordReview = useCallback(
    async (intent: ReviewResultIntent) => {
      const opScope = scope;
      const store = openScopedReviewStore(opScope);
      try {
        const updated = await store.grade(intent.cardId, intent.result, {
          at: intent.answeredAt,
          attemptId: intent.attemptId,
          mode: intent.attemptKind,
        });
        const cards = await store.listAll();
        if (opScope === scope) {
          setReviewState({ scope: opScope, cards, now: Date.now() });
          setLastFeedback({
            cardId: updated.id,
            attemptId: intent.attemptId,
            result: intent.result,
            mode: intent.mode,
            attemptKind: intent.attemptKind,
            nextDueAt: updated.dueAt,
          });
        }
      } catch {
        /* Storage errors never break offline reading. */
      }
    },
    [scope],
  );

  const handleDismissStaleCard = useCallback(
    async (cardId: string) => {
      const opScope = scope;
      const store = openScopedReviewStore(opScope);
      await store.remove(cardId).catch(() => false);
      const cards = await store.listAll().catch(() => []);
      if (opScope === scope) {
        setReviewState({ scope: opScope, cards, now: Date.now() });
      }
    },
    [scope],
  );

  const tour = getActiveTourCheckpoint(checkpoint);
  const showImportHint = tour.status === 'active' && tour.step === 'import';

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      {showImportHint && (
        <ReaderTour
          checkpoint={tour}
          language={preferences.language}
          inline
          onEvent={(event) => {
            void saveTourCheckpoint(nextTourCheckpoint(checkpoint, event));
          }}
        />
      )}
      <TodayView
        ready={ready && status !== 'pending'}
        guest={status !== 'signed-in'}
        unavailable={unavailable}
        entries={entries}
        mastery={activeMastery}
        blocks={blocks}
        lastOpenedId={lastOpenedId}
        reviewCards={activeCards}
        recallStats={stats}
        reviewProjection={reviewProjection}
        now={activeNow}
        scopeKey={scope}
        lastReviewFeedback={lastFeedback}
        onImport={() => router.push('/')}
        onResume={(docId) => router.push(`/read/${docId}`)}
        onPlan={() => router.push('/study-plan')}
        onTutorial={() => {
          void saveTourCheckpoint(nextTourCheckpoint(checkpoint, 'replay'));
          router.push('/');
        }}
        onRecordReview={(intent) => {
          void handleRecordReview(intent);
        }}
        onOpenReviewSource={(card) => router.push(`/read/${card.documentId}`)}
        onDismissStaleCard={(cardId) => {
          void handleDismissStaleCard(cardId);
        }}
      />
    </div>
  );
}
