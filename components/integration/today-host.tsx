'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { TodayView } from '@/components/today';
import { ReaderTour } from '@/components/reader-tour';
import { useAccount, useTourCheckpoint } from '@/lib/auth';
import { useSession } from '@/lib/session';
import { listMastery, type ConceptMastery } from '@/lib/repository';
import {
  buildTodayStudyBlocks,
  getActiveTourCheckpoint,
  nextTourCheckpoint,
  readLastOpened,
} from '@/lib/integration/adapters';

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

  useEffect(() => {
    let live = true;
    const active = scope;
    const storedLast = readLastOpened(active);
    listMastery(undefined, active)
      .then((records) => {
        if (!live) return;
        setLastOpenedState({ scope: active, id: storedLast });
        setMasteryState({ scope: active, records });
      })
      .catch(() => {
        if (!live) return;
        setLastOpenedState({ scope: active, id: storedLast });
        setMasteryState({ scope: active, records: [] });
      });
    return () => {
      live = false;
    };
  }, [entries, scope]);

  const lastOpenedId = lastOpenedState.scope === scope ? lastOpenedState.id : undefined;

  const activeMastery = useMemo(
    () => (masteryState.scope === scope ? masteryState.records : []),
    [masteryState, scope],
  );
  const blocks = useMemo(
    () => buildTodayStudyBlocks(entries, activeMastery),
    [entries, activeMastery],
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
        scopeKey={scope}
        onImport={() => router.push('/')}
        onResume={(docId) => router.push(`/read/${docId}`)}
        onPlan={() => router.push('/study-plan')}
        onTutorial={() => {
          void saveTourCheckpoint(nextTourCheckpoint(checkpoint, 'replay'));
          router.push('/');
        }}
      />
    </div>
  );
}
