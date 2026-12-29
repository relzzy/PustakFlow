'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { TodayView, type TodaySharedPlanContext } from '@/components/today';
import { guideCheckpoint } from '@/lib/reader-tour/desk';
import { ReaderTour } from '@/components/reader-tour';
import type { ReviewFeedback, ReviewResultIntent } from '@/components/review-session';
import { useAccount, useTourCheckpoint } from '@/lib/auth';
import { useSession } from '@/lib/session';
import { listMastery, type ConceptMastery } from '@/lib/repository';
import { recallStats as computeRecallStats, type ReviewCard } from '@/lib/recall';
import {
  computeScopedSchedule,
  getActiveTourCheckpoint,
  nextTourCheckpoint,
  readLastOpened,
} from '@/lib/integration/adapters';
import {
  buildSharedDueProjection,
  openScopedReviewStore,
  reviewNamespaceForScope,
} from '@/lib/integration/review-store';
import {
  useDocumentPlanMeta,
  useLocalIsoDay,
  useStudyPlanPrefs,
} from '@/lib/study-plan-store';
import type { StudyBlock } from '@/lib/study-plan';

export function TodayHost() {
  const router = useRouter();
  const { status, scope, preferences } = useAccount();
  const { entries, ready, unavailable } = useSession();
  const { checkpoint, saveTourCheckpoint } = useTourCheckpoint();
  const todayIso = useLocalIsoDay();
  const { hydrated: prefsHydrated, prefs, updatePrefs } = useStudyPlanPrefs(scope, todayIso);
  const docMeta = useDocumentPlanMeta(scope, entries);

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
  const scopeRef = useRef(scope);

  useEffect(() => {
    scopeRef.current = scope;
  }, [scope]);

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

  // Single shared schedule computation matching `/study-plan` identically.
  const schedule = useMemo(
    () =>
      computeScopedSchedule({
        entries,
        mastery: activeMastery,
        prefs,
        todayIso,
        docMeta,
      }),
    [entries, activeMastery, prefs, todayIso, docMeta],
  );

  const blocks = schedule.todayBlocks;

  const stats = useMemo(
    () => (activeNow !== undefined ? computeRecallStats(activeCards, activeNow) : undefined),
    [activeCards, activeNow],
  );

  // Separate review-card queue projection (never injects excluded docs into scheduled blocks).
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

  const handleToggleBlock = useCallback(
    (blockId: string) => {
      updatePrefs((prev) => {
        const next = new Set(prev.completedWorkIds);
        if (next.has(blockId)) next.delete(blockId);
        else next.add(blockId);
        return { ...prev, completedWorkIds: [...next] };
      });
    },
    [updatePrefs],
  );

  const handleOpenBlock = useCallback(
    (block: StudyBlock) => {
      if (block.href) router.push(block.href);
      else if (block.docId) router.push(`/read/${encodeURIComponent(block.docId)}`);
    },
    [router],
  );

  const handleResetSelection = useCallback(() => {
    updatePrefs((prev) => ({
      ...prev,
      selectionMode: 'default',
      selectedIds: [],
    }));
  }, [updatePrefs]);

  const sharedPlan: TodaySharedPlanContext = useMemo(
    () => ({
      todayIso,
      effectiveExamDate: schedule.effectiveExamDate,
      regularExamDate: prefs.examDate,
      emergencyActive: schedule.emergencyActive,
      sprintExpired: schedule.sprintExpired,
      selectionExhausted: schedule.selectionExhausted,
      selectedDocCount: schedule.selectedDocs.length,
      dailyBudgetMinutes: schedule.plan.dailyBudgetMinutes,
      focusMinutes: schedule.todayDay?.focusMinutes ?? 0,
      recallMinutes: schedule.todayDay?.recallMinutes ?? 0,
      breakMinutes: schedule.todayDay?.breakMinutes ?? 0,
      totalStudyMinutes: schedule.todayDay?.totalStudyMinutes ?? 0,
      totalScheduledMinutes: schedule.todayDay?.totalScheduledMinutes ?? 0,
      unallocatedMinutes: schedule.todayDay?.unallocatedMinutes ?? 0,
      completedWorkIds: prefs.completedWorkIds,
      todayActionBlocks: schedule.todayActionBlocks,
      todayCompletedActionBlocks: schedule.todayCompletedActionBlocks,
      scheduledWeakConceptCount: schedule.plan.scheduledWeakConceptCount,
      outsideScopeWeakCount: schedule.outsideScopeWeakCount,
      onToggleBlock: handleToggleBlock,
      onOpenBlock: handleOpenBlock,
      onResetSelection: handleResetSelection,
    }),
    [
      todayIso,
      schedule,
      prefs.examDate,
      prefs.completedWorkIds,
      handleToggleBlock,
      handleOpenBlock,
      handleResetSelection,
    ],
  );

  const handleRecordReview = useCallback(
    async (intent: ReviewResultIntent) => {
      const opScope = scopeRef.current;
      const store = openScopedReviewStore(opScope);
      try {
        const updated = await store.grade(intent.cardId, intent.result, {
          at: intent.answeredAt,
          attemptId: intent.attemptId,
          mode: intent.attemptKind,
        });
        const cards = await store.listAll();
        if (opScope === scopeRef.current) {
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
    [],
  );

  const handleDismissStaleCard = useCallback(
    async (cardId: string) => {
      const opScope = scopeRef.current;
      const store = openScopedReviewStore(opScope);
      await store.remove(cardId).catch(() => false);
      const cards = await store.listAll().catch(() => []);
      if (opScope === scopeRef.current) {
        setReviewState({ scope: opScope, cards, now: Date.now() });
      }
    },
    [],
  );

  const tour = getActiveTourCheckpoint(checkpoint);
  const showImportHint = tour.status === 'active' && tour.step === 'import';

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      {showImportHint && (
        <ReaderTour
          checkpoint={tour}
          language={
            preferences.language === 'kn' || preferences.language === 'hi'
              ? preferences.language
              : 'en'
          }
          inline
          onEvent={(event) => {
            void saveTourCheckpoint(nextTourCheckpoint(checkpoint, event));
          }}
        />
      )}
      <TodayView
        ready={ready && status !== 'pending' && prefsHydrated}
        guest={status !== 'signed-in'}
        unavailable={unavailable}
        locale={preferences.language}
        entries={entries}
        mastery={activeMastery}
        blocks={blocks}
        sharedPlan={sharedPlan}
        lastOpenedId={lastOpenedId}
        reviewCards={activeCards}
        recallStats={stats}
        reviewProjection={reviewProjection}
        now={activeNow}
        scopeKey={scope}
        lastReviewFeedback={lastFeedback}
        onImport={() => router.push('/')}
        onResume={(docId) => router.push(`/read/${encodeURIComponent(docId)}`)}
        onPlan={() => router.push('/study-plan')}
        onTutorial={() => {
          void saveTourCheckpoint(guideCheckpoint('smriti'));
          router.push('/');
        }}
        onRecordReview={(intent) => {
          void handleRecordReview(intent);
        }}
        onOpenReviewSource={(card) => router.push(`/read/${encodeURIComponent(card.documentId)}`)}
        onDismissStaleCard={(cardId) => {
          void handleDismissStaleCard(cardId);
        }}
      />
    </div>
  );
}
