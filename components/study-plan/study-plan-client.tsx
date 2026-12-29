'use client';
import Link from 'next/link';
import { useEffect, useId, useMemo, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Circle,
  Coffee,
  History,
  Sparkles,
} from 'lucide-react';
import { useSession } from '@/lib/session';
import { listMastery, type ConceptMastery } from '@/lib/repository';
import { getScopeSignal, subscribeScopeSignal } from '@/lib/auth/scope';
import {
  buildSharedDueProjection,
  openScopedReviewStore,
} from '@/lib/integration/review-store';
import { computeScopedSchedule } from '@/lib/integration/adapters';
import type { ReviewCard } from '@/lib/recall';
import {
  HOURS_PER_DAY_STEP,
  MAX_HOURS_PER_DAY,
  MIN_HOURS_PER_DAY,
  validateHoursPerDay,
  type StudyBlock,
} from '@/lib/study-plan';
import {
  useDocumentPlanMeta,
  useLocalIsoDay,
  useStudyPlanPrefs,
} from '@/lib/study-plan-store';
import { EmptyState, Heading, Paper } from '../paper';
import { pageCopy, usePageLocale } from '@/lib/interface-copy/page-copy';
import {
  formatLocalizedHours,
  localizeHoursValidationError,
  localizeStudyBlockDetail,
  localizeStudyBlockLabel,
  todayExtraCopy,
} from '@/lib/interface-copy/today-extra-copy';

function formatDayLabel(iso: string, index: number, emergency: boolean, locale: string) {
  if (emergency) return pageCopy('plan.emergencyDay', locale, { date: iso });
  if (index === 0) return `${pageCopy('common.today', locale)} · ${iso}`;
  if (index === 1) return `${pageCopy('common.tomorrow', locale)} · ${iso}`;
  return `${pageCopy('common.dayN', locale, { n: index + 1 })} · ${iso}`;
}

function formatHours(minutes: number, locale: string) {
  return formatLocalizedHours(minutes, locale);
}

function blockIcon(kind: StudyBlock['kind']) {
  if (kind === 'break') return <Coffee aria-hidden="true" />;
  if (kind === 'recall') return <Sparkles aria-hidden="true" />;
  return <BookOpen aria-hidden="true" />;
}

export function StudyPlanClient() {
  const locale = usePageLocale();
  const { entries, ready } = useSession();
  const scope = useSyncExternalStore(subscribeScopeSignal, getScopeSignal, () => 'guest');
  const todayIso = useLocalIsoDay();
  const { hydrated, prefs, updatePrefs } = useStudyPlanPrefs(scope, todayIso);
  const docMeta = useDocumentPlanMeta(scope, entries);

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

  // Draft string for Hours per day so users can clear & type freely; validated on blur/Enter.
  const [hoursDraftState, setHoursDraftState] = useState<{
    scope: string;
    sourceValue: number;
    draft: string;
    error: string;
  }>({
    scope,
    sourceValue: prefs.hoursPerDay,
    draft: String(prefs.hoursPerDay),
    error: '',
  });
  const [scopeNotice, setScopeNotice] = useState('');
  const hoursErrorId = useId();
  const scopeNoticeId = useId();

  const hoursDraft =
    hoursDraftState.scope === scope && hoursDraftState.sourceValue === prefs.hoursPerDay
      ? hoursDraftState.draft
      : String(prefs.hoursPerDay);
  const hoursError =
    hoursDraftState.scope === scope && hoursDraftState.sourceValue === prefs.hoursPerDay
      ? hoursDraftState.error
      : '';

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

  const schedule = useMemo(
    () =>
      computeScopedSchedule({
        entries,
        mastery,
        prefs,
        todayIso,
        docMeta,
      }),
    [entries, mastery, prefs, todayIso, docMeta],
  );

  const { plan, activeIds, completedSet } = schedule;

  const sharedDueCount = useMemo(() => {
    if (reviewState.scope !== scope || reviewState.now === 0) return 0;
    const projected = buildSharedDueProjection({
      entries,
      mastery,
      blocks: schedule.todayBlocks,
      cards: reviewCards,
      now: reviewState.now,
    });
    return projected.dueCards.length;
  }, [entries, mastery, schedule.todayBlocks, reviewCards, reviewState, scope]);

  function commitHoursDraft(rawDraft: string) {
    const check = validateHoursPerDay(rawDraft);
    if (!check.ok) {
      setHoursDraftState({
        scope,
        sourceValue: prefs.hoursPerDay,
        draft: String(prefs.hoursPerDay),
        error: todayExtraCopy('plan.keptHoursError', locale, {
          error: localizeHoursValidationError(check.error, locale),
          hours: prefs.hoursPerDay,
        }),
      });
      return;
    }
    setHoursDraftState({
      scope,
      sourceValue: check.value,
      draft: String(check.value),
      error: '',
    });
    if (check.value !== prefs.hoursPerDay) {
      updatePrefs((prev) => ({ ...prev, hoursPerDay: check.value }));
    }
  }

  function toggleEmergency() {
    updatePrefs((prev) => {
      const currentlyActive = prev.examTomorrow && (!prev.sprintDate || prev.sprintDate >= todayIso);
      if (currentlyActive) {
        return { ...prev, examTomorrow: false, sprintDate: undefined };
      }
      return { ...prev, examTomorrow: true, sprintDate: todayIso };
    });
  }

  function toggleDoc(id: string) {
    const isCurrentlySelected = activeIds.includes(id);
    if (isCurrentlySelected && activeIds.length <= 1) {
      setScopeNotice(pageCopy('plan.minOneDoc', locale));
      return;
    }
    setScopeNotice('');
    updatePrefs((prev) => {
      const current = new Set(
        prev.selectionMode === 'explicit'
          ? prev.selectedIds.filter((item) => entries.some((e) => e.id === item))
          : entries.map((e) => e.id),
      );
      if (current.has(id) && current.size > 1) {
        current.delete(id);
      } else {
        current.add(id);
      }
      return {
        ...prev,
        selectionMode: 'explicit',
        selectedIds: [...current],
      };
    });
  }

  function selectAllCurrentDocs() {
    setScopeNotice('');
    updatePrefs((prev) => ({
      ...prev,
      selectionMode: 'default',
      selectedIds: [],
    }));
  }

  function toggleComplete(id: string) {
    updatePrefs((prev) => {
      const next = new Set(prev.completedWorkIds);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { ...prev, completedWorkIds: [...next] };
    });
  }

  if (!ready || !hydrated) {
    return (
      <div aria-busy="true">
        <Heading title={pageCopy('today.studyPlan', locale)} />
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <EmptyState title={pageCopy('today.studyPlan', locale)}>
        {pageCopy('plan.emptyBody', locale)}
      </EmptyState>
    );
  }

  const horizonNote = schedule.emergencyActive
    ? todayExtraCopy('plan.horizonEmergency', locale, {
        date: plan.examDate,
        regularDate: prefs.examDate,
      })
    : plan.isSameDayExam
      ? todayExtraCopy('plan.horizonSameDay', locale, { date: plan.examDate })
      : plan.isHorizonCapped
        ? todayExtraCopy('plan.horizonCapped', locale, {
            start: plan.windowStartDate,
            end: plan.windowEndDate,
            days: plan.daysUntilExam,
            exam: plan.examDate,
          })
        : todayExtraCopy(
            plan.daysUntilExam === 1 ? 'plan.horizonOne' : 'plan.horizonMany',
            locale,
            {
              start: plan.windowStartDate,
              end: plan.windowEndDate,
              exam: plan.examDate,
              days: plan.daysUntilExam,
            },
          );

  return (
    <div className="study-plan-page">
      <div className="page-top">
        <Heading title={pageCopy('today.studyPlan', locale)}>
          <p>{pageCopy('plan.subtitle', locale)}</p>
        </Heading>
      </div>

      <Paper className="plan-controls">
        <div className="plan-grid">
          <label className="field">
            <span>
              {pageCopy('plan.examDate', locale)}
              {schedule.emergencyActive ? ` ${pageCopy('plan.pausedSuffix', locale)}` : ''}
            </span>
            <input
              type="date"
              className="input"
              value={prefs.examDate}
              min={todayIso}
              disabled={schedule.emergencyActive}
              onChange={(e) => {
                const value = e.target.value;
                if (value) updatePrefs((prev) => ({ ...prev, examDate: value }));
              }}
            />
          </label>
          <div className="field">
            <label htmlFor={`${hoursErrorId}-input`}>
              <span>{pageCopy('plan.hoursPerDay', locale)}</span>
            </label>
            <input
              id={`${hoursErrorId}-input`}
              type="number"
              className="input"
              inputMode="decimal"
              min={MIN_HOURS_PER_DAY}
              max={MAX_HOURS_PER_DAY}
              step={HOURS_PER_DAY_STEP}
              value={hoursDraft}
              aria-invalid={hoursError ? true : undefined}
              aria-describedby={hoursError ? hoursErrorId : undefined}
              onChange={(e) => {
                setHoursDraftState({
                  scope,
                  sourceValue: prefs.hoursPerDay,
                  draft: e.target.value,
                  error: '',
                });
              }}
              onBlur={(e) => commitHoursDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitHoursDraft(e.currentTarget.value);
                  e.currentTarget.blur();
                }
              }}
            />
            {hoursError && (
              <p id={hoursErrorId} className="plan-field-error" role="alert">
                {hoursError}
              </p>
            )}
          </div>
          <div className="plan-emergency-wrap">
            <button
              type="button"
              aria-pressed={schedule.emergencyActive}
              className={'button ' + (schedule.emergencyActive ? 'danger' : 'outline')}
              onClick={toggleEmergency}
            >
              <AlertTriangle size={18} aria-hidden="true" />
              {pageCopy('plan.examTomorrowBtn', locale)}
            </button>
          </div>
        </div>

        {(schedule.emergencyActive || schedule.sprintExpired) && (
          <div className="plan-sprint-note" role="status">
            {schedule.emergencyActive ? (
              <span>
                {todayExtraCopy('plan.activeSprintBefore', locale)}
                <strong>{plan.examDate}</strong>
                {todayExtraCopy('plan.activeSprintMid', locale)}
                <strong>{prefs.examDate}</strong>
                {todayExtraCopy('plan.activeSprintAfter', locale)}
              </span>
            ) : (
              <span>
                {todayExtraCopy('plan.expiredSprintBefore', locale)}
                <strong>{prefs.examDate}</strong>
                {todayExtraCopy('plan.expiredSprintAfter', locale)}{' '}
                <button
                  type="button"
                  className="button quiet"
                  onClick={() => updatePrefs((prev) => ({ ...prev, examTomorrow: false, sprintDate: undefined }))}
                >
                  {pageCopy('common.dismiss', locale)}
                </button>
              </span>
            )}
          </div>
        )}

        <fieldset className="plan-docs" aria-describedby={scopeNotice ? scopeNoticeId : undefined}>
          <legend>{pageCopy('plan.docsInScope', locale, { count: schedule.selectedDocs.length })}</legend>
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
          {scopeNotice && (
            <p id={scopeNoticeId} className="plan-scope-note" role="status" aria-live="polite">
              {scopeNotice}
            </p>
          )}
        </fieldset>

        {!schedule.selectionExhausted && (
          <>
            <p className="plan-horizon-note">{horizonNote}</p>
            <div className="plan-summary" role="status">
              <span>
                <CalendarDays size={16} aria-hidden="true" />
                {todayExtraCopy(plan.totalDays === 1 ? 'plan.dayOne' : 'plan.dayMany', locale, {
                  count: plan.totalDays,
                })}
              </span>
              <span>
                {todayExtraCopy('plan.studySummary', locale, {
                  hours: formatHours(plan.totalStudyMinutes, locale),
                  minutes: plan.totalStudyMinutes,
                })}
              </span>
              <span>
                {todayExtraCopy('plan.breakdownSummary', locale, {
                  focus: plan.totalFocusMinutes,
                  recall: plan.totalRecallMinutes,
                  breaks: plan.totalBreakMinutes,
                  scheduled: plan.totalScheduledMinutes,
                })}
                {plan.totalUnallocatedMinutes > 0
                  ? todayExtraCopy('plan.unallocatedPart', locale, {
                      unallocated: plan.totalUnallocatedMinutes,
                    })
                  : ''}
              </span>
              <span>
                {pageCopy('plan.blocksDone', locale, {
                  done: schedule.completedActionBlocks,
                  total: schedule.totalActionBlocks,
                })}
              </span>
              {plan.scheduledWeakConceptCount > 0 && (
                <span>
                  {todayExtraCopy(
                    plan.scheduledWeakConceptCount === 1
                      ? 'plan.weakScheduledOne'
                      : 'plan.weakScheduledMany',
                    locale,
                    { count: plan.scheduledWeakConceptCount },
                  )}
                </span>
              )}
              {schedule.outsideScopeWeakCount > 0 && (
                <span className="plan-outside-weak">
                  {todayExtraCopy('plan.weakOutsidePlan', locale, {
                    count: schedule.outsideScopeWeakCount,
                  })}
                </span>
              )}
              {sharedDueCount > 0 && (
                <Link href="/today">
                  {pageCopy('plan.dueForRecall', locale, { count: sharedDueCount })}
                </Link>
              )}
            </div>
            {(plan.hasEstimatedDurations || prefs.legacyCompletedIds.length > 0) && (
              <div className="plan-meta-notes">
                {plan.hasEstimatedDurations && (
                  <span>{todayExtraCopy('plan.estNote', locale)}</span>
                )}
                {prefs.legacyCompletedIds.length > 0 && (
                  <span>
                    <History size={14} aria-hidden="true" />{' '}
                    {todayExtraCopy(
                      prefs.legacyCompletedIds.length === 1 ? 'plan.legacyOne' : 'plan.legacyMany',
                      locale,
                      { count: prefs.legacyCompletedIds.length },
                    )}
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </Paper>

      {schedule.selectionExhausted ? (
        <Paper className="plan-controls">
          <h2>{pageCopy('plan.allRemovedTitle', locale)}</h2>
          <p>{pageCopy('plan.allRemovedBody', locale)}</p>
          <div>
            <button type="button" className="button primary" onClick={selectAllCurrentDocs}>
              {pageCopy('today.includeAllDocs', locale)}
            </button>
          </div>
        </Paper>
      ) : (
        <div className="plan-days">
          {plan.days.map((day) => (
            <section key={day.date} className="plan-day">
              <div className="plan-day-head">
                <h2>{formatDayLabel(day.date, day.dayIndex, plan.emergency, locale)}</h2>
                <span>
                  {todayExtraCopy('plan.dayBreakdown', locale, {
                    focus: day.focusMinutes,
                    recall: day.recallMinutes,
                    breaks: day.breakMinutes,
                    total: day.totalScheduledMinutes,
                  })}
                  {day.unallocatedMinutes > 0
                    ? todayExtraCopy('plan.dayUnallocatedPart', locale, {
                        unallocated: day.unallocatedMinutes,
                      })
                    : ''}
                </span>
              </div>
              {day.blocks.length === 0 ? (
                <p className="plan-day-empty">{pageCopy('plan.dayEmpty', locale)}</p>
              ) : (
                <ul className="plan-blocks">
                  {day.blocks.map((block) => {
                    const done = completedSet.has(block.id);
                    const isBreak = block.kind === 'break';
                    const blockLabel = localizeStudyBlockLabel(block, locale);
                    const blockDetail = localizeStudyBlockDetail(block, locale);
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
                            aria-label={
                              done
                                ? pageCopy('plan.markIncomplete', locale, { label: blockLabel })
                                : pageCopy('plan.markDone', locale, { label: blockLabel })
                            }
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
                            <strong dir="auto">{blockLabel}</strong>
                            <span className="plan-duration">
                              {pageCopy('common.min', locale, { count: block.minutes })}
                            </span>
                          </div>
                          <p dir="auto">{blockDetail}</p>
                        </div>

                        {!isBreak && block.docId && (
                          <Link
                            href={block.href ?? `/read/${encodeURIComponent(block.docId)}`}
                            className="button quiet plan-open"
                          >
                            {pageCopy('common.open', locale)}
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
