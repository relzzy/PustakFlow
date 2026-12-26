'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { AlertTriangle, BookOpen, CalendarDays, CheckCircle2, Circle, Coffee, Sparkles } from 'lucide-react';
import { useSession } from '@/lib/session';
import { listMastery, type ConceptMastery } from '@/lib/repository';
import { getScopeSignal, studyPlanKeyForScope, subscribeScopeSignal } from '@/lib/auth/scope';
import {
  buildSharedDueProjection,
  openScopedReviewStore,
} from '@/lib/integration/review-store';
import type { ReviewCard } from '@/lib/recall';
import {
  addDaysIso,
  buildStudyPlan,
  formatIsoDay,
  type StudyBlock,
  type WeakTopicInput,
} from '@/lib/study-plan';
import { EmptyState, Heading, Paper } from '../paper';

function storageKey() {
  return studyPlanKeyForScope(getScopeSignal());
}

type SavedPrefs = {
  examDate: string;
  hoursPerDay: number;
  examTomorrow: boolean;
  selectedIds: string[];
  completedIds: string[];
};

function todayIso() {
  return formatIsoDay(new Date());
}

function defaultPrefs(): SavedPrefs {
  return {
    examDate: addDaysIso(todayIso(), 7),
    hoursPerDay: 2,
    examTomorrow: false,
    selectedIds: [],
    completedIds: [],
  };
}

function formatDayLabel(iso: string, index: number, emergency: boolean) {
  if (emergency) return 'Emergency sprint · Today';
  if (index === 0) return `Today · ${iso}`;
  if (index === 1) return `Tomorrow · ${iso}`;
  return `Day ${index + 1} · ${iso}`;
}

function blockIcon(kind: StudyBlock['kind']) {
  if (kind === 'break') return <Coffee aria-hidden="true" />;
  if (kind === 'recall') return <Sparkles aria-hidden="true" />;
  return <BookOpen aria-hidden="true" />;
}

const EMPTY_SNAPSHOT = '';
const listeners = new Set<() => void>();

function subscribePrefs(listener: () => void) {
  listeners.add(listener);
  const unsubscribeScope = subscribeScopeSignal(() => listener());
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey()) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    unsubscribeScope();
    window.removeEventListener('storage', onStorage);
  };
}

function readPrefsSnapshot() {
  try {
    return localStorage.getItem(storageKey()) ?? EMPTY_SNAPSHOT;
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

function parsePrefs(raw: string): SavedPrefs {
  const fallback = defaultPrefs();
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<SavedPrefs>;
    return {
      examDate: typeof parsed.examDate === 'string' ? parsed.examDate : fallback.examDate,
      hoursPerDay: typeof parsed.hoursPerDay === 'number' ? parsed.hoursPerDay : fallback.hoursPerDay,
      examTomorrow: Boolean(parsed.examTomorrow),
      selectedIds: Array.isArray(parsed.selectedIds) ? parsed.selectedIds : [],
      completedIds: Array.isArray(parsed.completedIds) ? parsed.completedIds : [],
    };
  } catch {
    return fallback;
  }
}

function savePrefs(next: SavedPrefs) {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(next));
  } catch {
    /* Ignore storage restrictions. */
  }
  for (const listener of listeners) listener();
}

function subscribeHydration() {
  return () => {};
}

export function StudyPlanClient() {
  const { entries, ready } = useSession();
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  const rawPrefs = useSyncExternalStore(subscribePrefs, readPrefsSnapshot, () => EMPTY_SNAPSHOT);
  const prefs = useMemo(() => parsePrefs(rawPrefs), [rawPrefs]);
  const scope = useSyncExternalStore(subscribeScopeSignal, getScopeSignal, () => 'guest');
  const [masteryState, setMasteryState] = useState<{ scope: string; records: ConceptMastery[] }>({
    scope,
    records: [],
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
  const mastery = useMemo(
    () => (masteryState.scope === scope ? masteryState.records : []),
    [masteryState, scope],
  );
  const reviewCards = useMemo(
    () => (reviewState.scope === scope ? reviewState.cards : []),
    [reviewState, scope],
  );

  useEffect(() => {
    let live = true;
    const active = scope;
    const store = openScopedReviewStore(active);
    Promise.all([
      listMastery(undefined, active).catch(() => []),
      store.listAll().catch(() => []),
    ]).then(([records, cards]) => {
      if (live && getScopeSignal() === active) {
        setMasteryState({ scope: active, records });
        setReviewState({ scope: active, cards, now: Date.now() });
      }
    });
    return () => {
      live = false;
    };
  }, [entries, scope]);

  function updatePrefs(updater: (prev: SavedPrefs) => SavedPrefs) {
    savePrefs(updater(prefs));
  }

  const activeIds = useMemo(() => {
    const validIds = new Set(entries.map((e) => e.id));
    const filtered = prefs.selectedIds.filter((id) => validIds.has(id));
    return filtered.length > 0 ? filtered : entries.map((e) => e.id);
  }, [entries, prefs.selectedIds]);

  const selectedDocs = useMemo(
    () =>
      entries
        .filter((e) => activeIds.includes(e.id))
        .map((e) => ({
          id: e.id,
          title: e.title,
          kind: e.kind,
          pageCount: e.count,
          currentPage: e.position?.page,
        })),
    [entries, activeIds],
  );

  const weakTopics: WeakTopicInput[] = useMemo(
    () =>
      mastery
        .filter((m) => m.hits + m.misses > 0)
        .map((m) => ({
          docId: m.docId,
          concept: m.concept,
          accuracy: m.hits / (m.hits + m.misses),
        }))
        .filter((t) => t.accuracy < 0.8),
    [mastery],
  );

  const plan = useMemo(
    () =>
      buildStudyPlan({
        documents: selectedDocs,
        weakTopics,
        startDate: todayIso(),
        examDate: prefs.examDate,
        hoursPerDay: prefs.hoursPerDay,
        examTomorrow: prefs.examTomorrow,
      }),
    [selectedDocs, weakTopics, prefs.examDate, prefs.hoursPerDay, prefs.examTomorrow],
  );

  const sharedDueCount = useMemo(() => {
    if (reviewState.scope !== scope || reviewState.now === 0) return 0;
    const projected = buildSharedDueProjection({
      entries,
      mastery,
      blocks: plan.days[0]?.blocks ?? [],
      cards: reviewCards,
      now: reviewState.now,
    });
    return projected.dueCards.length;
  }, [entries, mastery, plan.days, reviewCards, reviewState, scope]);

  const completedSet = useMemo(() => new Set(prefs.completedIds), [prefs.completedIds]);

  const totalActionBlocks = useMemo(
    () =>
      plan.days.reduce(
        (sum, day) => sum + day.blocks.filter((b) => b.kind !== 'break').length,
        0,
      ),
    [plan.days],
  );
  const completedActionBlocks = useMemo(
    () =>
      plan.days.reduce(
        (sum, day) =>
          sum + day.blocks.filter((b) => b.kind !== 'break' && completedSet.has(b.id)).length,
        0,
      ),
    [plan.days, completedSet],
  );

  function toggleDoc(id: string) {
    updatePrefs((prev) => {
      const current = new Set(activeIds);
      if (current.has(id) && current.size > 1) current.delete(id);
      else current.add(id);
      return { ...prev, selectedIds: [...current] };
    });
  }

  function toggleComplete(id: string) {
    updatePrefs((prev) => {
      const next = new Set(prev.completedIds);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { ...prev, completedIds: [...next] };
    });
  }

  if (!ready || !hydrated) {
    return (
      <div aria-busy="true">
        <Heading title="Study plan" />
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <EmptyState title="Study plan">
        Add a textbook, PDF, or notes in your Library to build a real reading schedule around your
        exam date.
      </EmptyState>
    );
  }

  const totalHours = (plan.totalStudyMinutes / 60).toFixed(1).replace(/\.0$/, '');

  return (
    <div className="study-plan-page">
      <div className="page-top">
        <Heading title="Study plan">
          <p>Built strictly from your imported library and chosen schedule.</p>
        </Heading>
      </div>

      <Paper className="plan-controls">
        <div className="plan-grid">
          <label className="field">
            <span>Target exam date</span>
            <input
              type="date"
              className="input"
              value={prefs.examDate}
              min={todayIso()}
              disabled={prefs.examTomorrow}
              onChange={(e) => updatePrefs((prev) => ({ ...prev, examDate: e.target.value }))}
            />
          </label>
          <label className="field">
            <span>Hours per day</span>
            <input
              type="number"
              className="input"
              min={0.5}
              max={12}
              step={0.5}
              value={prefs.hoursPerDay}
              onChange={(e) =>
                updatePrefs((prev) => ({
                  ...prev,
                  hoursPerDay: Number(e.target.value) || 2,
                }))
              }
            />
          </label>
          <div className="plan-emergency-wrap">
            <button
              type="button"
              aria-pressed={prefs.examTomorrow}
              className={'button ' + (prefs.examTomorrow ? 'danger' : 'outline')}
              onClick={() => updatePrefs((prev) => ({ ...prev, examTomorrow: !prev.examTomorrow }))}
            >
              <AlertTriangle size={18} />
              My exam is tomorrow
            </button>
          </div>
        </div>

        <fieldset className="plan-docs">
          <legend>Documents in scope ({selectedDocs.length})</legend>
          <div className="plan-doc-chips">
            {entries.map((entry) => {
              const checked = activeIds.includes(entry.id);
              return (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={checked}
                  className={'lesson-chip' + (checked ? ' active' : '')}
                  dir="auto"
                  onClick={() => toggleDoc(entry.id)}
                >
                  {entry.title}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="plan-summary" role="status">
          <span>
            <CalendarDays size={16} aria-hidden="true" />
            {plan.totalDays} {plan.totalDays === 1 ? 'day' : 'days'}
          </span>
          <span>{totalHours} study hrs</span>
          <span>
            {completedActionBlocks} of {totalActionBlocks} blocks done
          </span>
          {weakTopics.length > 0 && (
            <span>
              {weakTopics.length} weak {weakTopics.length === 1 ? 'concept' : 'concepts'} prioritized
            </span>
          )}
          {sharedDueCount > 0 && (
            <Link href="/today">
              {sharedDueCount} {sharedDueCount === 1 ? 'card' : 'cards'} due for recall
            </Link>
          )}
        </div>
      </Paper>

      <div className="plan-days">
        {plan.days.map((day) => (
          <section key={day.date} className="plan-day">
            <div className="plan-day-head">
              <h2>{formatDayLabel(day.date, day.dayIndex, plan.emergency)}</h2>
              <span>{day.totalStudyMinutes} min study</span>
            </div>
            <ul className="plan-blocks">
              {day.blocks.map((block) => {
                const done = completedSet.has(block.id);
                const isBreak = block.kind === 'break';
                return (
                  <li
                    key={block.id}
                    className={
                      'plan-block' +
                      (isBreak ? ' break' : '') +
                      (done ? ' done' : '') +
                      (block.priority === 'high' && !isBreak ? ' priority' : '')
                    }
                  >
                    {!isBreak ? (
                      <button
                        type="button"
                        className="plan-check"
                        aria-label={done ? `Mark ${block.label} incomplete` : `Mark ${block.label} done`}
                        aria-pressed={done}
                        onClick={() => toggleComplete(block.id)}
                      >
                        {done ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                      </button>
                    ) : (
                      <span className="plan-break-icon">{blockIcon(block.kind)}</span>
                    )}

                    <div className="plan-block-body">
                      <div className="plan-block-title">
                        <strong dir="auto">{block.label}</strong>
                        <span className="plan-duration">{block.minutes} min</span>
                      </div>
                      <p dir="auto">{block.detail}</p>
                    </div>

                    {!isBreak && block.docId && (
                      <Link href={`/read/${block.docId}`} className="button quiet plan-open">
                        Open
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
