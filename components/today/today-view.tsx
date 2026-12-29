'use client';

import { useState } from 'react';
import {
  ReviewSession,
  type ReviewFeedback,
  type ReviewResultIntent,
} from '@/components/review-session';
import type { RecallStats, ReviewCard } from '@/lib/recall';
import type { ConceptMastery, Entry } from '@/lib/repository';
import type { StudyBlock } from '@/lib/study-plan';
import {
  deriveTodayView,
  projectReviewPlan,
  summarizeHonestRecall,
  type ProjectedPlanItem,
  type ReviewPlanProjection,
} from '@/lib/today';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Circle,
  Coffee,
  Compass,
  FileText,
  NotebookText,
  Plus,
  Sparkles,
  Target,
  Trash2,
  Upload,
  UserCheck,
  UserRound,
} from 'lucide-react';
import styles from './today-view.module.css';
import { pageCopy } from '@/lib/interface-copy/page-copy-data';
import {
  formatShortMin,
  localizeEntryMeta,
  localizeStudyBlockDetail,
  localizeStudyBlockLabel,
  todayExtraCopy,
} from '@/lib/interface-copy/today-extra-copy';

export type TodaySharedPlanContext = {
  todayIso: string;
  effectiveExamDate: string;
  regularExamDate: string;
  emergencyActive: boolean;
  sprintExpired: boolean;
  selectionExhausted: boolean;
  selectedDocCount: number;
  dailyBudgetMinutes: number;
  focusMinutes: number;
  recallMinutes: number;
  breakMinutes: number;
  totalStudyMinutes: number;
  totalScheduledMinutes: number;
  unallocatedMinutes: number;
  completedWorkIds: string[];
  todayActionBlocks: number;
  todayCompletedActionBlocks: number;
  scheduledWeakConceptCount: number;
  outsideScopeWeakCount: number;
  onToggleBlock?: (blockId: string) => void;
  onOpenBlock?: (block: StudyBlock) => void;
  onResetSelection?: () => void;
};

export type TodayProps = {
  ready: boolean;
  guest: boolean;
  unavailable: boolean;
  entries: Entry[];
  mastery: ConceptMastery[];
  blocks: StudyBlock[];
  sharedPlan?: TodaySharedPlanContext;
  lastOpenedId?: string;
  onImport: () => void;
  onResume: (docId: string) => void;
  onPlan: () => void;
  onTutorial: () => void;
  reviewCards?: ReviewCard[];
  recallStats?: RecallStats;
  reviewProjection?: ReviewPlanProjection;
  dailyCapacity?: number;
  now?: number | string;
  examTomorrowDocIds?: string[];
  activeRevisions?: Record<string, string>;
  scopeKey?: string;
  lastReviewFeedback?: ReviewFeedback | null;
  onRecordReview?: (intent: ReviewResultIntent) => void;
  onOpenReviewSource?: (card: ReviewCard) => void;
  onDismissStaleCard?: (cardId: string) => void;
  locale?: string;
};

function EntryKindIcon({ kind }: { kind: Entry['kind'] }) {
  if (kind === 'Notes') return <NotebookText size={16} aria-hidden="true" />;
  if (kind === 'TXT') return <FileText size={16} aria-hidden="true" />;
  return <BookOpen size={16} aria-hidden="true" />;
}

function BlockKindIcon({ kind }: { kind: StudyBlock['kind'] }) {
  if (kind === 'break') return <Coffee size={15} aria-hidden="true" />;
  if (kind === 'recall') return <Sparkles size={15} aria-hidden="true" />;
  return <BookOpen size={15} aria-hidden="true" />;
}

function ProjectedItemIcon({ item }: { item: ProjectedPlanItem }) {
  if (item.kind === 'due-card') return <Sparkles size={15} aria-hidden="true" />;
  if (item.kind === 'weak-concept') return <Target size={15} aria-hidden="true" />;
  if (item.isBreak) return <Coffee size={15} aria-hidden="true" />;
  if (item.block?.kind === 'recall') return <Sparkles size={15} aria-hidden="true" />;
  return <BookOpen size={15} aria-hidden="true" />;
}

function priorityChipLabel(
  priority: ProjectedPlanItem['priority'],
  locale = 'en',
): string | null {
  if (priority === 'exam-tomorrow') return pageCopy('today.examTomorrow', locale);
  if (priority === 'due-recall') return pageCopy('today.dueRecall', locale);
  if (priority === 'weak-concept') return pageCopy('today.weakConceptChip', locale);
  return null;
}

function localizedReadingStatus(statusLabel: string, locale = 'en'): string {
  if (statusLabel === 'Last opened') return pageCopy('library.lastOpened', locale);
  if (statusLabel === 'Recently added') return pageCopy('today.recentlyAdded', locale);
  return statusLabel;
}

function localizedReadingAction(actionLabel: string, locale = 'en'): string {
  if (actionLabel === 'Continue reading') return pageCopy('today.continueReading', locale);
  if (actionLabel === 'Open reading') return todayExtraCopy('today.openReading', locale);
  if (actionLabel === 'Open') return pageCopy('common.open', locale);
  return actionLabel;
}

function localizedDelayedBadge(
  stats: RecallStats,
  hasEvidence: boolean,
  locale: string,
): string {
  if (!hasEvidence) return todayExtraCopy('review.noDelayedYet', locale);
  return todayExtraCopy(
    stats.delayedAttempts === 1 ? 'review.statsDelayedOne' : 'review.statsDelayedMany',
    locale,
    { pair: `${stats.delayedCorrect} / ${stats.delayedAttempts}` },
  );
}

function localizedProjectedTitle(item: ProjectedPlanItem, locale: string): string {
  if (item.kind === 'study-block' && item.block) {
    return localizeStudyBlockLabel(item.block, locale);
  }
  if (item.kind === 'weak-concept' && item.weakConcept) {
    return todayExtraCopy('today.reviseTitle', locale, { topic: item.weakConcept.concept });
  }
  return item.title;
}

function localizedProjectedDetail(
  item: ProjectedPlanItem,
  nowMs: number,
  locale: string,
): string {
  if (item.kind === 'study-block' && item.block) {
    return localizeStudyBlockDetail(item.block, locale);
  }
  if (item.kind === 'due-card' && item.card) {
    const overdueMs = Math.max(0, nowMs - item.card.dueAt);
    const overdueDays = Math.floor(overdueMs / 86_400_000);
    const dueStatus =
      overdueDays >= 1
        ? todayExtraCopy(overdueDays === 1 ? 'today.overdueOne' : 'today.overdueMany', locale, {
            days: overdueDays,
          })
        : todayExtraCopy('today.dueNow', locale);
    const pageLabel =
      item.card.page > 0
        ? todayExtraCopy('review.pageLabel', locale, { page: item.card.page })
        : todayExtraCopy('review.documentLabel', locale);
    const docLabel = item.docTitle ?? todayExtraCopy('review.sourceDocument', locale);
    return `${docLabel} · ${pageLabel} · ${dueStatus}`;
  }
  if (item.kind === 'weak-concept' && item.weakConcept) {
    const reason = todayExtraCopy(
      item.weakConcept.attempts === 1 ? 'today.weakReasonOne' : 'today.weakReasonMany',
      locale,
      {
        misses: item.weakConcept.misses,
        attempts: item.weakConcept.attempts,
        hits: item.weakConcept.hits,
        pct: item.weakConcept.accuracyPercent,
      },
    );
    return `${item.weakConcept.docTitle} · ${reason}`;
  }
  return item.detail;
}

function BookmarkGlyph() {
  return (
    <svg
      aria-hidden="true"
      className={styles.ribbonMark}
      viewBox="0 0 22 32"
      width="20"
      height="28"
    >
      <path d="M0 4Q0 1 4 1H21V27L13 22 5 27V5H0Z" fill="currentColor" />
      <path d="M0 5Q0 1 3 1T6 5" fill="var(--ink)" opacity=".42" />
    </svg>
  );
}

const noopRecordReview = () => {};

export function TodayView({
  ready,
  guest,
  unavailable,
  entries,
  mastery,
  blocks,
  sharedPlan,
  lastOpenedId,
  onImport,
  onResume,
  onPlan,
  onTutorial,
  reviewCards,
  recallStats,
  reviewProjection,
  dailyCapacity,
  now,
  examTomorrowDocIds,
  activeRevisions,
  scopeKey,
  lastReviewFeedback,
  onRecordReview,
  onOpenReviewSource,
  onDismissStaleCard,
  locale = 'en',
}: TodayProps) {
  const [showAllBlocks, setShowAllBlocks] = useState(false);

  if (!ready) {
    return (
      <section className={styles.root} aria-busy="true" aria-label={pageCopy('common.today', locale)}>
        <header className={styles.header}>
          <div className={styles.headingGroup}>
            <h1 className={styles.title}>
              <BookmarkGlyph />
              {pageCopy('common.today', locale)}
            </h1>
            <p className={styles.loadingStatus} role="status">
              {pageCopy('today.opening', locale)}
            </p>
          </div>
        </header>
        <div className={styles.skeletonCard} aria-hidden="true">
          <div className={`${styles.skeletonBar} ${styles.skeletonShort}`} />
          <div className={`${styles.skeletonBar} ${styles.skeletonWide}`} />
          <div className={`${styles.skeletonBar} ${styles.skeletonMedium}`} />
        </div>
        <div className={styles.grid} aria-hidden="true">
          <div className={styles.skeletonCard}>
            <div className={`${styles.skeletonBar} ${styles.skeletonShort}`} />
            <div className={`${styles.skeletonBar} ${styles.skeletonWide}`} />
          </div>
          <div className={styles.skeletonCard}>
            <div className={`${styles.skeletonBar} ${styles.skeletonShort}`} />
            <div className={`${styles.skeletonBar} ${styles.skeletonMedium}`} />
          </div>
        </div>
      </section>
    );
  }

  const view = deriveTodayView({ entries, mastery, blocks, lastOpenedId });
  const { currentReading, plan, weakConcepts } = view;

  const hasReviewProps =
    reviewCards !== undefined ||
    recallStats !== undefined ||
    reviewProjection !== undefined ||
    onRecordReview !== undefined;

  const projection = hasReviewProps
    ? (reviewProjection ??
      projectReviewPlan({
        entries,
        mastery,
        cards: reviewCards ?? [],
        blocks,
        activeRevisions,
        now,
        dailyCapacity,
        examTomorrowDocIds,
      }))
    : null;

  const honestRecall = projection
    ? summarizeHonestRecall(recallStats ?? projection.recall.stats)
    : null;

  const documentTitles = hasReviewProps
    ? Object.fromEntries(entries.map((entry) => [entry.id, entry.title]))
    : undefined;

  const sessionNote = guest ? pageCopy('common.guest', locale) : pageCopy('common.signedIn', locale);

  return (
    <section className={styles.root} aria-label={pageCopy('common.today', locale)}>
      <header className={styles.header}>
        <div className={styles.headingGroup}>
          <h1 className={styles.title}>
            <BookmarkGlyph />
            {pageCopy('common.today', locale)}
          </h1>
          <p className={styles.subtitle}>{pageCopy('today.subtitle', locale)}</p>
        </div>
        <div className={styles.headerActions}>
          {view.hasBooks && (
            <button type="button" className={styles.outlineButton} onClick={onImport}>
              <Plus size={18} aria-hidden="true" />
              {pageCopy('today.importReading', locale)}
            </button>
          )}
        </div>
      </header>

      <div className={styles.statusRow}>
        <span className={styles.sessionBadge}>
          {guest ? (
            <UserRound size={15} aria-hidden="true" />
          ) : (
            <UserCheck size={15} aria-hidden="true" />
          )}
          {sessionNote}
        </span>
        {view.hasBooks && (
          <span className={styles.sessionBadge}>
            {pageCopy(
              view.documentCount === 1 ? 'today.docsInLibraryOne' : 'today.docsInLibrary',
              locale,
              { count: view.documentCount },
            )}
          </span>
        )}
        {honestRecall && (
          <span className={styles.sessionBadge}>
            {localizedDelayedBadge(honestRecall.stats, honestRecall.hasDelayedEvidence, locale)}
          </span>
        )}
      </div>

      {unavailable && (
        <div className={styles.alertBanner} role="alert">
          <AlertTriangle size={18} aria-hidden="true" />
          <span>{pageCopy('today.storageUnavail', locale)}</span>
        </div>
      )}

      {currentReading ? (
        <section className={styles.hero} aria-labelledby="today-reading-heading">
          <span className={styles.cloth} aria-hidden="true" />
          <div className={styles.heroTop}>
            <div className={styles.eyebrowRow}>
              <span
                className={
                  currentReading.source === 'last-opened'
                    ? styles.eyebrow
                    : `${styles.eyebrow} ${styles.eyebrowFallback}`
                }
              >
                <EntryKindIcon kind={currentReading.entry.kind} />
                {localizedReadingStatus(currentReading.statusLabel, locale)}
              </span>
              <span className={styles.meta}>
                {localizeEntryMeta(
                  currentReading.entry,
                  currentReading.progress,
                  locale,
                  pageCopy('common.temporary', locale),
                )}
              </span>
            </div>
            <h2 id="today-reading-heading" className={styles.heroTitle} dir="auto">
              {currentReading.entry.title}
            </h2>
            {currentReading.excerpt && (
              <p className={styles.excerpt} dir="auto">
                {currentReading.excerpt}
              </p>
            )}
          </div>

          {currentReading.progress && (() => {
            const progressLabel = todayExtraCopy('today.pageOf', locale, {
              page: currentReading.progress.currentPage,
              total: currentReading.progress.pageCount,
            });
            return (
              <div className={styles.progressWrap}>
                <div className={styles.progressMeta}>
                  <span>{progressLabel}</span>
                  <strong>
                    {pageCopy('today.pctThrough', locale, { pct: currentReading.progress.percent })}
                  </strong>
                </div>
                <div
                  className={styles.progressTrack}
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={currentReading.progress.percent}
                  aria-label={`${progressLabel} (${currentReading.progress.percent}%)`}
                >
                  <div
                    className={styles.progressFill}
                    style={{ width: `${currentReading.progress.percent}%` }}
                  />
                </div>
              </div>
            );
          })()}

          <div className={styles.heroActions}>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={() => onResume(currentReading.entry.id)}
            >
              {localizedReadingAction(currentReading.actionLabel, locale)}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </section>
      ) : (
        <section className={styles.hero} aria-labelledby="today-empty-heading">
          <span className={styles.cloth} aria-hidden="true" />
          <div className={styles.heroTop}>
            <span className={`${styles.eyebrow} ${styles.eyebrowFallback}`}>
              <BookOpen size={16} aria-hidden="true" />
              {pageCopy('today.readyWhenYouAre', locale)}
            </span>
            <h2 id="today-empty-heading" className={styles.heroTitle}>
              {pageCopy('today.emptyTitle', locale)}
            </h2>
            <p className={styles.emptyLead}>{pageCopy('today.emptyBody', locale)}</p>
          </div>
          <div className={styles.heroActions}>
            <button type="button" className={styles.primaryButton} onClick={onImport}>
              <Upload size={18} aria-hidden="true" />
              {pageCopy('today.importReading', locale)}
            </button>
          </div>
        </section>
      )}

      {projection && honestRecall && (
        <div className={styles.recallSection}>
          {projection.staleCardCount > 0 && (
            <div className={styles.staleCardNotice} role="alert">
              <div className={styles.staleCardCopy}>
                <AlertTriangle size={18} aria-hidden="true" />
                <span>
                  {todayExtraCopy(
                    projection.staleCardCount === 1
                      ? 'today.staleExcludedOne'
                      : 'today.staleExcludedMany',
                    locale,
                    { count: projection.staleCardCount },
                  )}
                </span>
              </div>
              {onDismissStaleCard && (
                <div className={styles.staleCardActions}>
                  {projection.staleCards.slice(0, 3).map(({ card }, index) => (
                    <button
                      key={card.id}
                      type="button"
                      className={styles.outlineButton}
                      aria-label={
                        projection.staleCards.length === 1
                          ? pageCopy('today.removeStaleCard', locale)
                          : `${pageCopy('today.removeStaleCard', locale)} ${index + 1}`
                      }
                      onClick={() => onDismissStaleCard(card.id)}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      {pageCopy('today.removeStaleCard', locale)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <ReviewSession
            cards={projection.dueCards}
            stats={honestRecall.stats}
            documentTitles={documentTitles}
            activeRevisions={activeRevisions}
            now={projection.now}
            scopeKey={scopeKey}
            lastFeedback={lastReviewFeedback}
            onRecordResult={onRecordReview ?? noopRecordReview}
            onOpenSource={onOpenReviewSource}
            onDismissStale={onDismissStaleCard}
            locale={locale}
          />
        </div>
      )}

      <div className={styles.grid}>
        <section className={styles.card} aria-labelledby="today-plan-heading">
          <div className={styles.cardHeader}>
            <div className={styles.cardTitleGroup}>
              <h2 id="today-plan-heading" className={styles.cardTitle}>
                <CalendarDays size={19} aria-hidden="true" />
                {pageCopy('today.studyPlan', locale)}
              </h2>
              <p className={styles.cardMeta}>
                {sharedPlan
                  ? sharedPlan.selectionExhausted
                    ? pageCopy('plan.allRemovedTitle', locale)
                    : plan.totalCount === 0
                      ? pageCopy('today.noBlocksToday', locale)
                      : `${pageCopy('plan.blocksDone', locale, {
                          done: sharedPlan.todayCompletedActionBlocks,
                          total: sharedPlan.todayActionBlocks,
                        })} · ${formatShortMin(sharedPlan.totalScheduledMinutes, locale)}`
                  : projection
                    ? projection.totalUniqueCount === 0
                      ? pageCopy('today.noBlocksToday', locale)
                      : todayExtraCopy(
                          projection.totalUniqueCount === 1
                            ? 'today.uniqueScheduledOne'
                            : 'today.uniqueScheduledMany',
                          locale,
                          {
                            scheduled: projection.scheduledItems.length,
                            total: projection.totalUniqueCount,
                          },
                        )
                    : plan.totalCount === 0
                      ? pageCopy('today.noBlocksToday', locale)
                      : `${todayExtraCopy(
                          plan.studyBlockCount === 1
                            ? 'today.studyBlocksOne'
                            : 'today.studyBlocksMany',
                          locale,
                          { count: plan.studyBlockCount },
                        )}${
                          plan.breakBlockCount > 0
                            ? ` · ${todayExtraCopy(
                                plan.breakBlockCount === 1
                                  ? 'today.breaksOne'
                                  : 'today.breaksMany',
                                locale,
                                { count: plan.breakBlockCount },
                              )}`
                            : ''
                        }`}
              </p>
              {sharedPlan && !sharedPlan.selectionExhausted && (
                <p className={styles.cardMeta}>
                  {sharedPlan.emergencyActive
                    ? pageCopy('plan.emergencyDay', locale, { date: sharedPlan.effectiveExamDate })
                    : `${pageCopy('plan.docsInScope', locale, { count: sharedPlan.selectedDocCount })} · ${sharedPlan.effectiveExamDate}`}
                </p>
              )}
            </div>
            {(sharedPlan ? view.hasBooks : projection ? projection.totalUniqueCount > 0 : plan.totalCount > 0) && (
              <button type="button" className={styles.quietButton} onClick={onPlan}>
                {pageCopy('today.viewFullPlan', locale)}
              </button>
            )}
          </div>

          {sharedPlan ? (
            sharedPlan.selectionExhausted ? (
              <div className={styles.cardEmpty}>
                <p>{pageCopy('today.allRemovedMsg', locale)}</p>
                <div className={styles.heroActions}>
                  {sharedPlan.onResetSelection && (
                    <button
                      type="button"
                      className={styles.primaryButton}
                      onClick={sharedPlan.onResetSelection}
                    >
                      {pageCopy('today.includeAllDocs', locale)}
                    </button>
                  )}
                  <button type="button" className={styles.outlineButton} onClick={onPlan}>
                    <CalendarDays size={17} aria-hidden="true" />
                    {pageCopy('today.chooseDocuments', locale)}
                  </button>
                </div>
              </div>
            ) : plan.totalCount === 0 ? (
              <div className={styles.cardEmpty}>
                <p>
                  {view.hasBooks
                    ? pageCopy('today.buildFromHistory', locale)
                    : pageCopy('today.addDocForPlan', locale)}
                </p>
                <button type="button" className={styles.outlineButton} onClick={onPlan}>
                  <CalendarDays size={17} aria-hidden="true" />
                  {view.hasBooks
                    ? pageCopy('today.buildStudyPlan', locale)
                    : pageCopy('today.openStudyPlan', locale)}
                </button>
              </div>
            ) : (
              <>
                <ol className={styles.list}>
                  {(showAllBlocks ? plan.orderedBlocks : plan.visibleBlocks).map(
                    ({ block, hasValidDoc, displayMinutes, isBreak, isPriority }) => {
                      const done =
                        !isBreak && sharedPlan.completedWorkIds.includes(block.id);
                      const blockLabel = localizeStudyBlockLabel(block, locale);
                      const blockDetail = localizeStudyBlockDetail(block, locale);
                      return (
                        <li
                          key={block.id}
                          className={`${styles.blockRow} ${isBreak ? styles.blockBreak : ''} ${
                            isPriority ? styles.blockPriority : ''
                          } ${done ? styles.blockDone : ''}`}
                        >
                          {!isBreak && sharedPlan.onToggleBlock ? (
                            <button
                              type="button"
                              className={styles.checkButton}
                              aria-label={
                                done
                                  ? pageCopy('plan.markIncomplete', locale, { label: blockLabel })
                                  : pageCopy('plan.markDone', locale, { label: blockLabel })
                              }
                              aria-pressed={done}
                              onClick={() => sharedPlan.onToggleBlock?.(block.id)}
                            >
                              {done ? (
                                <CheckCircle2 size={18} aria-hidden="true" />
                              ) : (
                                <Circle size={18} aria-hidden="true" />
                              )}
                            </button>
                          ) : (
                            <span className={styles.blockIcon}>
                              <BlockKindIcon kind={block.kind} />
                            </span>
                          )}
                          <div className={styles.blockBody}>
                            <div className={styles.blockTop}>
                              <span
                                className={`${styles.blockLabel} ${done ? styles.blockLabelDone : ''}`}
                                dir="auto"
                              >
                                {blockLabel}
                              </span>
                              {displayMinutes !== null && (
                                <span className={styles.chip}>
                                  {pageCopy('common.min', locale, { count: displayMinutes })}
                                </span>
                              )}
                              {isPriority && (
                                <span className={`${styles.chip} ${styles.chipClay}`}>
                                  {pageCopy('today.priority', locale)}
                                </span>
                              )}
                            </div>
                            {blockDetail && (
                              <p className={styles.blockDetail} dir="auto">
                                {blockDetail}
                              </p>
                            )}
                          </div>
                          {!isBreak && hasValidDoc && block.docId && (
                            <button
                              type="button"
                              className={`${styles.quietButton} ${styles.rowAction}`}
                              aria-label={`${pageCopy('common.open', locale)} ${blockLabel}`}
                              onClick={() =>
                                sharedPlan.onOpenBlock
                                  ? sharedPlan.onOpenBlock(block)
                                  : onResume(block.docId!)
                              }
                            >
                              {pageCopy('common.open', locale)}
                            </button>
                          )}
                        </li>
                      );
                    },
                  )}
                </ol>
                {plan.hiddenCount > 0 && (
                  <button
                    type="button"
                    className={styles.quietButton}
                    aria-expanded={showAllBlocks}
                    onClick={() => setShowAllBlocks((prev) => !prev)}
                  >
                    {showAllBlocks
                      ? pageCopy('today.showFewerBlocks', locale)
                      : pageCopy('today.showAllBlocks', locale, { count: plan.totalCount })}
                  </button>
                )}
              </>
            )
          ) : projection ? (
            projection.scheduledItems.length === 0 ? (
              <div className={styles.cardEmpty}>
                <p>
                  {view.hasBooks
                    ? pageCopy('today.buildFromHistory', locale)
                    : pageCopy('today.addDocForPlan', locale)}
                </p>
                <button type="button" className={styles.outlineButton} onClick={onPlan}>
                  <CalendarDays size={17} aria-hidden="true" />
                  {view.hasBooks
                    ? pageCopy('today.buildStudyPlan', locale)
                    : pageCopy('today.openStudyPlan', locale)}
                </button>
              </div>
            ) : (
              <>
                <ol className={styles.list}>
                  {projection.scheduledItems.map((item) => {
                    const chipLabel = priorityChipLabel(item.priority, locale);
                    const itemTitle = localizedProjectedTitle(item, locale);
                    const itemDetail = localizedProjectedDetail(item, projection.now, locale);
                    return (
                      <li
                        key={item.id}
                        className={`${styles.blockRow} ${item.isBreak ? styles.blockBreak : ''} ${
                          item.priority === 'exam-tomorrow' || item.priority === 'due-recall'
                            ? styles.blockPriority
                            : ''
                        }`}
                      >
                        <span className={styles.blockIcon}>
                          <ProjectedItemIcon item={item} />
                        </span>
                        <div className={styles.blockBody}>
                          <div className={styles.blockTop}>
                            <span className={styles.blockLabel} dir="auto">
                              {itemTitle}
                            </span>
                            {item.minutes !== null && (
                              <span className={styles.chip}>
                                {pageCopy('common.min', locale, { count: item.minutes })}
                              </span>
                            )}
                            {chipLabel && (
                              <span
                                className={`${styles.chip} ${
                                  item.priority === 'exam-tomorrow'
                                    ? styles.chipClay
                                    : styles.chipPrimary
                                }`}
                              >
                                {chipLabel}
                              </span>
                            )}
                          </div>
                          {itemDetail && (
                            <p className={styles.blockDetail} dir="auto">
                              {itemDetail}
                            </p>
                          )}
                        </div>
                        {!item.isBreak && item.hasValidDoc && item.docId && (
                          <button
                            type="button"
                            className={`${styles.quietButton} ${styles.rowAction}`}
                            aria-label={`${pageCopy('common.open', locale)} ${itemTitle}`}
                            onClick={() =>
                              item.card && onOpenReviewSource
                                ? onOpenReviewSource(item.card)
                                : onResume(item.docId!)
                            }
                          >
                            {pageCopy('common.open', locale)}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ol>
                {projection.overflowCount > 0 && (
                  <p className={styles.overflowNote}>
                    {todayExtraCopy(
                      projection.overflowCount === 1 ? 'today.overflowOne' : 'today.overflowMany',
                      locale,
                      {
                        count: projection.overflowCount,
                        capPart:
                          projection.dailyCapacity !== null
                            ? ` (${projection.dailyCapacity})`
                            : '',
                      },
                    )}
                  </p>
                )}
              </>
            )
          ) : plan.totalCount === 0 ? (
            <div className={styles.cardEmpty}>
              <p>
                {view.hasBooks
                  ? pageCopy('today.buildFromHistory', locale)
                  : pageCopy('today.addDocForPlan', locale)}
              </p>
              <button type="button" className={styles.outlineButton} onClick={onPlan}>
                <CalendarDays size={17} aria-hidden="true" />
                {view.hasBooks
                  ? pageCopy('today.buildStudyPlan', locale)
                  : pageCopy('today.openStudyPlan', locale)}
              </button>
            </div>
          ) : (
            <>
              <ol className={styles.list}>
                {plan.visibleBlocks.map(
                  ({ block, hasValidDoc, displayMinutes, isBreak, isPriority }) => {
                    const blockLabel = localizeStudyBlockLabel(block, locale);
                    const blockDetail = localizeStudyBlockDetail(block, locale);
                    return (
                    <li
                      key={block.id}
                      className={`${styles.blockRow} ${isBreak ? styles.blockBreak : ''} ${
                        isPriority ? styles.blockPriority : ''
                      }`}
                    >
                      <span className={styles.blockIcon}>
                        <BlockKindIcon kind={block.kind} />
                      </span>
                      <div className={styles.blockBody}>
                        <div className={styles.blockTop}>
                          <span className={styles.blockLabel} dir="auto">
                            {blockLabel}
                          </span>
                          {displayMinutes !== null && (
                            <span className={styles.chip}>
                              {pageCopy('common.min', locale, { count: displayMinutes })}
                            </span>
                          )}
                          {isPriority && (
                            <span className={`${styles.chip} ${styles.chipClay}`}>
                              {pageCopy('today.priority', locale)}
                            </span>
                          )}
                        </div>
                        {blockDetail && (
                          <p className={styles.blockDetail} dir="auto">
                            {blockDetail}
                          </p>
                        )}
                      </div>
                      {!isBreak && hasValidDoc && block.docId && (
                        <button
                          type="button"
                          className={`${styles.quietButton} ${styles.rowAction}`}
                          aria-label={`${pageCopy('common.open', locale)} ${blockLabel}`}
                          onClick={() => onResume(block.docId!)}
                        >
                          {pageCopy('common.open', locale)}
                        </button>
                      )}
                    </li>
                    );
                  },
                )}
              </ol>
              {plan.hiddenCount > 0 && (
                <p className={styles.overflowNote}>
                  {todayExtraCopy('today.showingBlocks', locale, {
                    visible: plan.visibleBlocks.length,
                    total: plan.totalCount,
                  })}
                </p>
              )}
            </>
          )}
        </section>

        <section className={styles.card} aria-labelledby="today-weak-heading">
          <div className={styles.cardHeader}>
            <div className={styles.cardTitleGroup}>
              <h2
                id="today-weak-heading"
                className={`${styles.cardTitle} ${
                  weakConcepts.state === 'has-weak' ? styles.cardTitleWeak : ''
                }`}
              >
                <Target size={19} aria-hidden="true" />
                {sharedPlan
                  ? pageCopy('today.weakConceptsAll', locale)
                  : pageCopy('today.weakConcepts', locale)}
              </h2>
              <p className={styles.cardMeta}>
                {sharedPlan && sharedPlan.outsideScopeWeakCount > 0
                  ? todayExtraCopy('today.separateWeak', locale, {
                      scheduled: sharedPlan.scheduledWeakConceptCount,
                      outside: sharedPlan.outsideScopeWeakCount,
                    })
                  : weakConcepts.state === 'has-weak'
                    ? todayExtraCopy(
                        weakConcepts.totalQuizAnswers === 1
                          ? 'today.weakFromQuizOne'
                          : 'today.weakFromQuizMany',
                        locale,
                        { count: weakConcepts.totalQuizAnswers },
                      )
                    : pageCopy('today.weakDerived', locale)}
              </p>
            </div>
          </div>

          {weakConcepts.state === 'no-books' && (
            <div className={styles.cardEmpty}>
              <p>{pageCopy('today.importForWeak', locale)}</p>
            </div>
          )}

          {weakConcepts.state === 'no-attempts' && (
            <div className={styles.cardEmpty}>
              <p>{pageCopy('today.noQuizAttempts', locale)}</p>
            </div>
          )}

          {weakConcepts.state === 'none-weak' && (
            <div className={styles.cardEmpty}>
              <p>
                {pageCopy('today.noWeakYet', locale, {
                  answers: weakConcepts.totalQuizAnswers,
                  concepts: weakConcepts.attemptedConceptCount,
                })}
              </p>
            </div>
          )}

          {weakConcepts.state === 'has-weak' && (
            <>
              <ul className={styles.list}>
                {weakConcepts.items.map((item) => (
                  <li key={`${item.docId}::${item.concept}`} className={styles.weakRow}>
                    <div className={styles.weakBody}>
                      <div className={styles.weakTop}>
                        <span className={styles.weakConcept} dir="auto">
                          {item.concept}
                        </span>
                        <span className={`${styles.chip} ${styles.chipClay}`}>
                          {item.accuracyPercent}%
                        </span>
                        {item.hasAdaptNote && (
                          <span className={`${styles.chip} ${styles.chipPrimary}`}>
                            {pageCopy('today.adaptiveNote', locale)}
                          </span>
                        )}
                      </div>
                      <p className={styles.weakReason}>
                        {todayExtraCopy(
                          item.attempts === 1 ? 'today.weakReasonOne' : 'today.weakReasonMany',
                          locale,
                          {
                            misses: item.misses,
                            attempts: item.attempts,
                            hits: item.hits,
                            pct: item.accuracyPercent,
                          },
                        )}
                      </p>
                      <p className={styles.weakDoc} dir="auto">
                        {item.docTitle}
                      </p>
                    </div>
                    <button
                      type="button"
                      className={`${styles.quietButton} ${styles.rowAction}`}
                      aria-label={`${pageCopy('today.revise', locale)} ${item.concept}`}
                      onClick={() => onResume(item.docId)}
                    >
                      {pageCopy('today.revise', locale)}
                    </button>
                  </li>
                ))}
              </ul>
              {weakConcepts.hiddenCount > 0 && (
                <p className={styles.overflowNote}>
                  {todayExtraCopy(
                    weakConcepts.hiddenCount === 1 ? 'today.moreWeakOne' : 'today.moreWeakMany',
                    locale,
                    { count: weakConcepts.hiddenCount },
                  )}
                </p>
              )}
            </>
          )}
        </section>
      </div>

      <aside className={styles.tutorialCard} aria-label={pageCopy('today.quickTour', locale)}>
        <div className={styles.tutorialCopy}>
          <Compass size={20} aria-hidden="true" />
          <div>
            <h3>
              {view.hasBooks
                ? pageCopy('today.refresher', locale)
                : pageCopy('today.newHere', locale)}
            </h3>
            <p>{pageCopy('today.tourDesc', locale)}</p>
          </div>
        </div>
        <button type="button" className={styles.outlineButton} onClick={onTutorial}>
          {view.hasBooks
            ? pageCopy('today.quickTour', locale)
            : pageCopy('today.takeQuickTour', locale)}
        </button>
      </aside>
    </section>
  );
}
