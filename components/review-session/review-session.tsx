'use client';

import { Fragment, useState, type ReactNode } from 'react';
import type {
  RecallStats,
  ReviewAttemptKind,
  ReviewCard,
  ReviewResult,
} from '@/lib/recall';
import {
  normalizeTodayLocale,
  todayExtraCopy,
} from '@/lib/interface-copy/today-extra-copy';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import styles from './review-session.module.css';

export type ReviewAttemptMode = 'self-reported' | 'graded';

export type ReviewResultIntent = {
  cardId: string;
  attemptId: string;
  result: ReviewResult;
  mode: ReviewAttemptMode;
  attemptKind: ReviewAttemptKind;
  answeredAt: number;
  isRetry: boolean;
  userAnswer?: string;
};

export type ReviewFeedback = {
  cardId: string;
  attemptId: string;
  result: ReviewResult;
  mode: ReviewAttemptMode;
  attemptKind: ReviewAttemptKind;
  nextDueAt?: number;
  message?: string;
};

export type StaleCardReason = 'removed-document' | 'revision-mismatch' | 'invalid-card';

export type StaleReviewCardInfo = {
  reason: StaleCardReason;
  activeRevision?: string;
};

export type ReviewSessionProps = {
  /** Due cards to review (from @/lib/recall). */
  cards: ReviewCard[];
  /** Honest recall stats from @/lib/recall. */
  stats?: RecallStats;
  /** Document titles keyed by documentId for source labels. */
  documentTitles?: Record<string, string>;
  /** Active revisions keyed by `${documentId}:${page}` or `documentId` to detect stale cards. */
  activeRevisions?: Record<string, string>;
  /** Optional explicit stale flags/reasons keyed by card.id. */
  staleByCardId?: Record<string, StaleReviewCardInfo>;
  /** Injectable clock (UTC epoch ms or ISO timestamp string). */
  now?: number | string;
  /** Scope/account key; changing this clears all internal reveal/draft/feedback state. */
  scopeKey?: string;
  /** Controlled active card ID. */
  activeCardId?: string;
  /** Callback when advancing/switching cards. */
  onActiveCardChange?: (cardId: string) => void;
  /** Host-returned feedback (including real updated nextDueAt from ReviewStore.grade). */
  lastFeedback?: ReviewFeedback | null;
  /** Optional deterministic attempt ID factory. */
  createAttemptId?: (card: ReviewCard, answeredAt: number) => string;
  /** Recording label: self-reported (default) vs graded. */
  defaultMode?: ReviewAttemptMode;
  /** Optional initial reveal state for controlled testing / SSR. */
  defaultRevealed?: boolean;
  /** Optional initial draft attempt for controlled testing / SSR. */
  defaultDraft?: string;
  /** Marks the active review as a retry separate from the first delayed answer. */
  isRetry?: boolean;
  /** Callback emitting attempt details for local storage/grading. Zero network calls inside. */
  onRecordResult: (intent: ReviewResultIntent) => void;
  /** Callback to jump back to the exact source passage/page. */
  onOpenSource?: (card: ReviewCard) => void;
  /** Callback to remove/dismiss a stale or invalidated card. */
  onDismissStale?: (cardId: string) => void;
  /** Heading label override. */
  title?: string;
  /** Optional active UI locale (defaults to 'en' for SSR purity). */
  locale?: string;
};

function resolveNowMs(now?: number | string): number {
  if (typeof now === 'number' && Number.isFinite(now)) return now;
  if (typeof now === 'string') {
    const parsed = Date.parse(now);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

export function formatUtcDate(timestamp: number, locale?: string): string {
  if (!Number.isFinite(timestamp)) return todayExtraCopy('review.unknownDate', locale);
  return todayExtraCopy('review.utcDate', locale, {
    date: new Date(timestamp).toISOString().slice(0, 10),
  });
}

function renderWithStrongTokens(
  template: string,
  tokens: Record<string, string | number>,
): ReactNode[] {
  const parts: ReactNode[] = [];
  const regex = /\{([a-zA-Z0-9_]+)\}/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;
  while ((match = regex.exec(template)) !== null) {
    if (match.index > lastIndex) {
      parts.push(template.slice(lastIndex, match.index));
    }
    const name = match[1];
    if (Object.prototype.hasOwnProperty.call(tokens, name)) {
      parts.push(<strong key={`tok-${keyIdx++}`}>{tokens[name]}</strong>);
    } else {
      parts.push(match[0]);
    }
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < template.length) {
    parts.push(template.slice(lastIndex));
  }
  return parts.map((node, idx) => <Fragment key={idx}>{node}</Fragment>);
}

function defaultAttemptId(card: ReviewCard, answeredAt: number): string {
  const existingCount = Array.isArray(card.attemptIds) ? card.attemptIds.length : 0;
  return `${card.id}:att:${answeredAt}:${existingCount + 1}`;
}

function detectStaleCard(
  card: ReviewCard | undefined,
  documentTitles?: Record<string, string>,
  activeRevisions?: Record<string, string>,
  staleByCardId?: Record<string, StaleReviewCardInfo>,
): StaleReviewCardInfo | null {
  if (!card || typeof card !== 'object') {
    return { reason: 'invalid-card' };
  }
  if (staleByCardId && Object.hasOwn(staleByCardId, card.id)) {
    return staleByCardId[card.id];
  }
  if (
    typeof card.id !== 'string' ||
    card.id.trim().length === 0 ||
    typeof card.documentId !== 'string' ||
    card.documentId.trim().length === 0 ||
    typeof card.prompt !== 'string' ||
    card.prompt.trim().length === 0 ||
    typeof card.answer !== 'string' ||
    card.answer.trim().length === 0 ||
    typeof card.dueAt !== 'number' ||
    !Number.isFinite(card.dueAt) ||
    typeof card.page !== 'number' ||
    !Number.isInteger(card.page) ||
    card.page < 0
  ) {
    return { reason: 'invalid-card' };
  }
  if (documentTitles && !Object.hasOwn(documentTitles, card.documentId)) {
    return { reason: 'removed-document' };
  }
  if (activeRevisions) {
    const pageKey = `${card.documentId}:${card.page}`;
    const expected = Object.hasOwn(activeRevisions, pageKey)
      ? activeRevisions[pageKey]
      : Object.hasOwn(activeRevisions, card.documentId)
        ? activeRevisions[card.documentId]
        : undefined;
    if (typeof expected === 'string' && expected.length > 0 && expected !== card.revision) {
      return { reason: 'revision-mismatch', activeRevision: expected };
    }
  }
  return null;
}

function staleReasonText(
  info: StaleReviewCardInfo,
  card: ReviewCard,
  locale: string,
): string {
  if (info.reason === 'removed-document') {
    return todayExtraCopy('review.staleRemovedDoc', locale);
  }
  if (info.reason === 'revision-mismatch') {
    const revPart = card.revision ? ` (${card.revision})` : '';
    const activePart = info.activeRevision
      ? todayExtraCopy('review.staleRevisionTo', locale, { rev: info.activeRevision })
      : '';
    return todayExtraCopy('review.staleRevision', locale, { activePart, revPart });
  }
  return todayExtraCopy('review.staleInvalid', locale);
}

function StatsSummary({ stats, locale }: { stats: RecallStats; locale: string }) {
  const hasDelayed = stats.delayedAttempts > 0;
  return (
    <div className={styles.statsStrip} aria-label={todayExtraCopy('review.statsAria', locale)}>
      <span>
        {renderWithStrongTokens(
          todayExtraCopy(
            stats.totalCards === 1 ? 'review.statsDueOfOne' : 'review.statsDueOfMany',
            locale,
          ),
          { due: stats.dueCards, total: stats.totalCards },
        )}
      </span>
      <span>
        {hasDelayed
          ? renderWithStrongTokens(
              todayExtraCopy(
                stats.delayedAttempts === 1
                  ? 'review.statsDelayedOne'
                  : 'review.statsDelayedMany',
                locale,
              ),
              { pair: `${stats.delayedCorrect} / ${stats.delayedAttempts}` },
            )
          : todayExtraCopy('review.noDelayedYet', locale)}
      </span>
      {stats.reviewedCards > 0 && (
        <span>
          {renderWithStrongTokens(todayExtraCopy('review.statsFirstDelayed', locale), {
            pair: `${stats.firstDelayedCorrect} / ${stats.reviewedCards}`,
          })}
        </span>
      )}
      {stats.immediateRetries > 0 && (
        <span>
          {renderWithStrongTokens(
            todayExtraCopy(
              stats.immediateRetries === 1
                ? 'review.statsImmediateOne'
                : 'review.statsImmediateMany',
              locale,
            ),
            { count: stats.immediateRetries },
          )}
        </span>
      )}
    </div>
  );
}

type ReviewSessionCardProps = {
  card: ReviewCard;
  cardIndex: number;
  totalCards: number;
  documentTitles?: Record<string, string>;
  staleInfo: StaleReviewCardInfo | null;
  nowMs: number;
  mode: ReviewAttemptMode;
  defaultRevealed: boolean;
  defaultDraft: string;
  isRetryProp: boolean;
  lastFeedback?: ReviewFeedback | null;
  createAttemptIdFn: (card: ReviewCard, answeredAt: number) => string;
  onRecordResult: (intent: ReviewResultIntent) => void;
  onOpenSource?: (card: ReviewCard) => void;
  onDismissStale?: (cardId: string) => void;
  onNextCard?: () => void;
  locale: string;
};

function ReviewSessionCard({
  card,
  cardIndex,
  totalCards,
  documentTitles,
  staleInfo,
  nowMs,
  mode,
  defaultRevealed,
  defaultDraft,
  isRetryProp,
  lastFeedback,
  createAttemptIdFn,
  onRecordResult,
  onOpenSource,
  onDismissStale,
  onNextCard,
  locale,
}: ReviewSessionCardProps) {
  const [revealed, setRevealed] = useState(defaultRevealed);
  const [draft, setDraft] = useState(defaultDraft);
  const [localRecorded, setLocalRecorded] = useState<ReviewResultIntent | null>(null);
  const [sessionAttemptCount, setSessionAttemptCount] = useState(0);

  const isInvalid = staleInfo?.reason === 'invalid-card';
  const isRemovedDoc = staleInfo?.reason === 'removed-document';
  const isDueByClock = Number.isFinite(card.dueAt) && nowMs >= card.dueAt;
  const effectiveIsRetry = isRetryProp || !isDueByClock || sessionAttemptCount > 0;
  const attemptKind: ReviewAttemptKind = effectiveIsRetry ? 'immediate' : 'delayed';

  const docTitle =
    documentTitles && Object.hasOwn(documentTitles, card.documentId)
      ? documentTitles[card.documentId]
      : todayExtraCopy('review.sourceDocument', locale);
  const pageText =
    Number.isInteger(card.page) && card.page > 0
      ? todayExtraCopy('review.pageLabel', locale, { page: card.page })
      : todayExtraCopy('review.documentLabel', locale);
  const canOpenSource = Boolean(onOpenSource && !isRemovedDoc && !isInvalid);

  const activeFeedback =
    lastFeedback && lastFeedback.cardId === card.id ? lastFeedback : null;

  const feedbackResult = activeFeedback?.result ?? localRecorded?.result ?? null;
  const feedbackKind = activeFeedback?.attemptKind ?? localRecorded?.attemptKind ?? null;
  const feedbackMode = activeFeedback?.mode ?? localRecorded?.mode ?? mode;

  function handleRecord(result: ReviewResult) {
    if (isInvalid || isRemovedDoc) return;
    const answeredAt = resolveNowMs(nowMs);
    const attemptId = createAttemptIdFn(card, answeredAt);
    const intent: ReviewResultIntent = {
      cardId: card.id,
      attemptId,
      result,
      mode,
      attemptKind,
      answeredAt,
      isRetry: attemptKind === 'immediate',
      ...(draft.trim().length > 0 ? { userAnswer: draft.trim() } : {}),
    };
    setSessionAttemptCount((count) => count + 1);
    setLocalRecorded(intent);
    onRecordResult(intent);
  }

  return (
    <article
      className={styles.cardFrame}
      aria-label={todayExtraCopy('review.cardAria', locale, {
        index: cardIndex + 1,
        total: totalCards,
      })}
    >
      <div className={styles.sourceBar}>
        <div className={styles.sourceMeta}>
          <span className={`${styles.chip} ${styles.chipPrimary}`}>
            {todayExtraCopy('review.cardOf', locale, {
              index: cardIndex + 1,
              total: totalCards,
            })}
          </span>
          <span className={styles.chip}>
            {todayExtraCopy(mode === 'graded' ? 'review.modeGraded' : 'review.modeSelf', locale)}
          </span>
          {effectiveIsRetry && (
            <span className={`${styles.chip} ${styles.chipClay}`}>
              {todayExtraCopy('review.immediateRetryChip', locale)}
            </span>
          )}
          {!isInvalid && (
            <span dir="auto">
              <strong>{docTitle}</strong> · {pageText}
              {card.revision ? ` · ${card.revision}` : ''}
            </span>
          )}
        </div>

        {canOpenSource && (
          <button
            type="button"
            className={styles.quietButton}
            onClick={() => onOpenSource?.(card)}
          >
            <BookOpen size={16} aria-hidden="true" />
            {todayExtraCopy('review.openSource', locale)}
          </button>
        )}
      </div>

      {staleInfo && (
        <div className={styles.staleBanner} role="alert">
          <div className={styles.staleHeader}>
            <AlertTriangle size={18} aria-hidden="true" />
            <span>{staleReasonText(staleInfo, card, locale)}</span>
          </div>
          {onDismissStale && (
            <div className={styles.staleActions}>
              <button
                type="button"
                className={styles.dangerButton}
                onClick={() => onDismissStale(card.id)}
              >
                <Trash2 size={16} aria-hidden="true" />
                {todayExtraCopy('review.removeStaleCard', locale)}
              </button>
            </div>
          )}
        </div>
      )}

      {!isInvalid && (
        <>
          <div className={styles.promptBlock}>
            <p className={styles.sectionLabel}>{todayExtraCopy('review.questionLabel', locale)}</p>
            <p className={styles.promptText} dir="auto">
              {card.prompt}
            </p>
          </div>

          {!revealed ? (
            <>
              <div className={styles.draftGroup}>
                <label htmlFor={`review-draft-${card.id}`} className={styles.draftLabel}>
                  {todayExtraCopy('review.draftLabel', locale)}
                </label>
                <textarea
                  id={`review-draft-${card.id}`}
                  className={styles.draftInput}
                  dir="auto"
                  rows={2}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder={todayExtraCopy('review.draftPlaceholder', locale)}
                />
                <p className={styles.honestyNote}>
                  {todayExtraCopy(
                    mode === 'graded' ? 'review.honestyGraded' : 'review.honestySelf',
                    locale,
                  )}
                </p>
              </div>

              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.primaryButton}
                  onClick={() => setRevealed(true)}
                >
                  <Eye size={18} aria-hidden="true" />
                  {todayExtraCopy('review.revealAnswer', locale)}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className={styles.revealPanel}>
                {draft.trim().length > 0 && (
                  <div className={styles.userAttemptBox}>
                    <p className={styles.sectionLabel}>
                      {todayExtraCopy('review.yourAttempt', locale)}
                    </p>
                    <p className={styles.userAttemptText} dir="auto">
                      {draft.trim()}
                    </p>
                  </div>
                )}

                <div className={styles.promptBlock}>
                  <p className={styles.sectionLabel}>
                    {todayExtraCopy('review.expectedAnswer', locale)}
                  </p>
                  <p className={styles.answerText} dir="auto">
                    {card.answer}
                  </p>
                </div>

                {card.evidence?.quote && (
                  <div className={styles.promptBlock}>
                    <p className={styles.sectionLabel}>
                      {todayExtraCopy('review.correctionQuote', locale)}
                    </p>
                    <blockquote className={styles.quoteBlock} dir="auto">
                      {card.evidence.quote}
                    </blockquote>
                  </div>
                )}

                <p className={styles.modeNotice}>
                  <ShieldCheck size={16} aria-hidden="true" />
                  <span>
                    {todayExtraCopy(
                      mode === 'graded' ? 'review.noticeGraded' : 'review.noticeSelf',
                      locale,
                    )}
                    {effectiveIsRetry
                      ? ` ${todayExtraCopy('review.noticeImmediateRetry', locale)}`
                      : ''}
                  </span>
                </p>
              </div>

              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.primaryButton}
                  disabled={isRemovedDoc}
                  onClick={() => handleRecord('correct')}
                >
                  <CheckCircle2 size={18} aria-hidden="true" />
                  {todayExtraCopy(
                    mode === 'graded' ? 'review.markCorrect' : 'review.gotIt',
                    locale,
                  )}
                </button>
                <button
                  type="button"
                  className={styles.dangerButton}
                  disabled={isRemovedDoc}
                  onClick={() => handleRecord('incorrect')}
                >
                  <XCircle size={18} aria-hidden="true" />
                  {todayExtraCopy(
                    mode === 'graded' ? 'review.markIncorrect' : 'review.missedIt',
                    locale,
                  )}
                </button>
                {localRecorded !== null && !isRemovedDoc && (
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={() => {
                      setLocalRecorded(null);
                      setRevealed(false);
                    }}
                  >
                    <RotateCcw size={16} aria-hidden="true" />
                    {todayExtraCopy('review.retryCard', locale)}
                  </button>
                )}
              </div>
            </>
          )}
        </>
      )}

      {feedbackResult && (
        <div
          className={`${styles.feedbackBanner} ${
            feedbackResult === 'incorrect' ? styles.feedbackBannerMiss : ''
          }`}
          role="status"
          aria-live="polite"
        >
          <span className={styles.feedbackTitle}>
            {feedbackResult === 'correct' ? (
              <CheckCircle2 size={17} aria-hidden="true" />
            ) : (
              <XCircle size={17} aria-hidden="true" />
            )}
            {todayExtraCopy('review.recordedHeader', locale, {
              result: todayExtraCopy(
                feedbackResult === 'correct' ? 'review.resultCorrect' : 'review.resultIncorrect',
                locale,
              ),
              mode: todayExtraCopy(
                feedbackMode === 'graded' ? 'review.modeGradedLower' : 'review.modeSelfLower',
                locale,
              ),
              kind: todayExtraCopy(
                feedbackKind === 'immediate' ? 'review.kindImmediate' : 'review.kindDelayed',
                locale,
              ),
            })}
          </span>
          <p className={styles.feedbackDetail}>
            {activeFeedback?.message
              ? activeFeedback.message
              : activeFeedback && typeof activeFeedback.nextDueAt === 'number'
                ? todayExtraCopy('review.nextDueDate', locale, {
                    date: formatUtcDate(activeFeedback.nextDueAt, locale),
                  })
                : feedbackKind === 'immediate'
                  ? Number.isFinite(card.dueAt)
                    ? todayExtraCopy('review.immediateRetryDueStays', locale, {
                        date: formatUtcDate(card.dueAt, locale),
                      })
                    : todayExtraCopy('review.immediateRetryNoSchedule', locale)
                  : todayExtraCopy('review.recordedWaiting', locale)}
          </p>
        </div>
      )}

      {totalCards > 1 && onNextCard && (
        <div className={styles.navFooter}>
          <p className={styles.footerNote}>{todayExtraCopy('review.footerNote', locale)}</p>
          <button type="button" className={styles.secondaryButton} onClick={onNextCard}>
            {todayExtraCopy('review.nextCard', locale)}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      )}
    </article>
  );
}

function ReviewSessionScoped({
  cards,
  stats,
  documentTitles,
  activeRevisions,
  staleByCardId,
  now,
  scopeKey = 'default',
  activeCardId,
  onActiveCardChange,
  lastFeedback,
  createAttemptId = defaultAttemptId,
  defaultMode = 'self-reported',
  defaultRevealed = false,
  defaultDraft = '',
  isRetry = false,
  onRecordResult,
  onOpenSource,
  onDismissStale,
  title,
  locale = 'en',
}: ReviewSessionProps) {
  const safeLocale = normalizeTodayLocale(locale);
  const heading = title ?? todayExtraCopy('review.title', safeLocale);
  const [internalIndex, setInternalIndex] = useState(0);
  const nowMs = resolveNowMs(now);

  const safeCards = Array.isArray(cards) ? cards : [];
  const controlledIndex =
    typeof activeCardId === 'string' && activeCardId.length > 0
      ? safeCards.findIndex((card) => card?.id === activeCardId)
      : -1;
  const activeIndex =
    safeCards.length === 0
      ? -1
      : controlledIndex >= 0
        ? controlledIndex
        : internalIndex % safeCards.length;
  const activeCard = activeIndex >= 0 ? safeCards[activeIndex] : undefined;

  const staleInfo = activeCard
    ? detectStaleCard(activeCard, documentTitles, activeRevisions, staleByCardId)
    : null;

  function handleNextCard() {
    if (safeCards.length <= 1) return;
    const nextIndex = (activeIndex + 1) % safeCards.length;
    setInternalIndex(nextIndex);
    const nextCard = safeCards[nextIndex];
    if (nextCard?.id) onActiveCardChange?.(nextCard.id);
  }

  return (
    <section className={styles.root} aria-label={heading}>
      <header className={styles.header}>
        <div className={styles.headingGroup}>
          <h2 className={styles.title}>
            <Sparkles size={19} aria-hidden="true" />
            {heading}
          </h2>
          <p className={styles.subtitle}>{todayExtraCopy('review.subtitle', safeLocale)}</p>
        </div>
        <div className={styles.metaRow}>
          <span className={styles.chip}>
            {todayExtraCopy(safeCards.length === 1 ? 'review.dueOne' : 'review.dueMany', safeLocale, {
              count: safeCards.length,
            })}
          </span>
        </div>
      </header>

      {stats && <StatsSummary stats={stats} locale={safeLocale} />}

      {safeCards.length === 0 || !activeCard ? (
        <div className={styles.emptyState}>
          <p>{todayExtraCopy('review.emptyLine1', safeLocale)}</p>
          <p>{todayExtraCopy('review.emptyLine2', safeLocale)}</p>
        </div>
      ) : (
        <ReviewSessionCard
          key={`${scopeKey}::${activeCard.id ?? `idx-${activeIndex}`}`}
          card={activeCard}
          cardIndex={activeIndex}
          totalCards={safeCards.length}
          documentTitles={documentTitles}
          staleInfo={staleInfo}
          nowMs={nowMs}
          mode={defaultMode}
          defaultRevealed={defaultRevealed}
          defaultDraft={defaultDraft}
          isRetryProp={isRetry}
          lastFeedback={lastFeedback}
          createAttemptIdFn={createAttemptId}
          onRecordResult={onRecordResult}
          onOpenSource={onOpenSource}
          onDismissStale={onDismissStale}
          onNextCard={safeCards.length > 1 ? handleNextCard : undefined}
          locale={safeLocale}
        />
      )}
    </section>
  );
}

export function ReviewSession(props: ReviewSessionProps) {
  return <ReviewSessionScoped key={props.scopeKey ?? 'default'} {...props} />;
}
