'use client';

import { useState } from 'react';
import type {
  RecallStats,
  ReviewAttemptKind,
  ReviewCard,
  ReviewResult,
} from '@/lib/recall';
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
};

function resolveNowMs(now?: number | string): number {
  if (typeof now === 'number' && Number.isFinite(now)) return now;
  if (typeof now === 'string') {
    const parsed = Date.parse(now);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

export function formatUtcDate(timestamp: number): string {
  if (!Number.isFinite(timestamp)) return 'Unknown date';
  return new Date(timestamp).toISOString().slice(0, 10) + ' (UTC)';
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

function staleReasonText(info: StaleReviewCardInfo, card: ReviewCard): string {
  if (info.reason === 'removed-document') {
    return 'This card belongs to a document that is no longer in your library. Remove it or re-import the source before reviewing.';
  }
  if (info.reason === 'revision-mismatch') {
    const revLabel = card.revision ? ` (${card.revision})` : '';
    const activeLabel = info.activeRevision ? ` to ${info.activeRevision}` : '';
    return `The source text changed${activeLabel} after this card was saved${revLabel}. Open the source to verify or remove this outdated card.`;
  }
  return 'This review card is missing required question or source details. Remove it safely to keep your queue accurate.';
}

function StatsSummary({ stats }: { stats: RecallStats }) {
  const hasDelayed = stats.delayedAttempts > 0;
  return (
    <div className={styles.statsStrip} aria-label="Recall progress summary">
      <span>
        <strong>{stats.dueCards}</strong> due of <strong>{stats.totalCards}</strong>{' '}
        {stats.totalCards === 1 ? 'card' : 'cards'}
      </span>
      <span>
        {hasDelayed ? (
          <>
            <strong>
              {stats.delayedCorrect} / {stats.delayedAttempts}
            </strong>{' '}
            delayed recall {stats.delayedAttempts === 1 ? 'answer' : 'answers'} correct
          </>
        ) : (
          'No delayed recall attempts yet'
        )}
      </span>
      {stats.reviewedCards > 0 && (
        <span>
          <strong>
            {stats.firstDelayedCorrect} / {stats.reviewedCards}
          </strong>{' '}
          right on first delayed try
        </span>
      )}
      {stats.immediateRetries > 0 && (
        <span>
          <strong>{stats.immediateRetries}</strong> immediate{' '}
          {stats.immediateRetries === 1 ? 'retry' : 'retries'} (separate)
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
      : 'Source document';
  const pageText = Number.isInteger(card.page) && card.page > 0 ? `Page ${card.page}` : 'Document';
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
    <article className={styles.cardFrame} aria-label={`Review card ${cardIndex + 1} of ${totalCards}`}>
      <div className={styles.sourceBar}>
        <div className={styles.sourceMeta}>
          <span className={`${styles.chip} ${styles.chipPrimary}`}>
            Card {cardIndex + 1} of {totalCards}
          </span>
          <span className={styles.chip}>
            {mode === 'graded' ? 'Graded answer' : 'Self-reported'}
          </span>
          {effectiveIsRetry && (
            <span className={`${styles.chip} ${styles.chipClay}`}>Immediate retry</span>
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
            Open source
          </button>
        )}
      </div>

      {staleInfo && (
        <div className={styles.staleBanner} role="alert">
          <div className={styles.staleHeader}>
            <AlertTriangle size={18} aria-hidden="true" />
            <span>{staleReasonText(staleInfo, card)}</span>
          </div>
          {onDismissStale && (
            <div className={styles.staleActions}>
              <button
                type="button"
                className={styles.dangerButton}
                onClick={() => onDismissStale(card.id)}
              >
                <Trash2 size={16} aria-hidden="true" />
                Remove stale card
              </button>
            </div>
          )}
        </div>
      )}

      {!isInvalid && (
        <>
          <div className={styles.promptBlock}>
            <p className={styles.sectionLabel}>Question</p>
            <p className={styles.promptText} dir="auto">
              {card.prompt}
            </p>
          </div>

          {!revealed ? (
            <>
              <div className={styles.draftGroup}>
                <label htmlFor={`review-draft-${card.id}`} className={styles.draftLabel}>
                  Your answer attempt (optional, stays on this device)
                </label>
                <textarea
                  id={`review-draft-${card.id}`}
                  className={styles.draftInput}
                  dir="auto"
                  rows={2}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Recall the answer before revealing it…"
                />
                <p className={styles.honestyNote}>
                  {mode === 'graded'
                    ? 'Reveal when ready to see the expected answer and check your response.'
                    : 'Self-reported recall: try answering from memory first, then reveal honestly.'}
                </p>
              </div>

              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.primaryButton}
                  onClick={() => setRevealed(true)}
                >
                  <Eye size={18} aria-hidden="true" />
                  Reveal answer
                </button>
              </div>
            </>
          ) : (
            <>
              <div className={styles.revealPanel}>
                {draft.trim().length > 0 && (
                  <div className={styles.userAttemptBox}>
                    <p className={styles.sectionLabel}>Your attempt</p>
                    <p className={styles.userAttemptText} dir="auto">
                      {draft.trim()}
                    </p>
                  </div>
                )}

                <div className={styles.promptBlock}>
                  <p className={styles.sectionLabel}>Expected answer</p>
                  <p className={styles.answerText} dir="auto">
                    {card.answer}
                  </p>
                </div>

                {card.evidence?.quote && (
                  <div className={styles.promptBlock}>
                    <p className={styles.sectionLabel}>Correction &amp; source quote</p>
                    <blockquote className={styles.quoteBlock} dir="auto">
                      {card.evidence.quote}
                    </blockquote>
                  </div>
                )}

                <p className={styles.modeNotice}>
                  <ShieldCheck size={16} aria-hidden="true" />
                  <span>
                    {mode === 'graded'
                      ? 'Graded answer — record the verified result below.'
                      : 'Self-reported recall — decide honestly whether your answer matched the expected answer.'}
                    {effectiveIsRetry
                      ? ' Because this is an immediate retry, it is tracked separately from your first delayed answer.'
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
                  {mode === 'graded' ? 'Mark correct' : 'I got it'}
                </button>
                <button
                  type="button"
                  className={styles.dangerButton}
                  disabled={isRemovedDoc}
                  onClick={() => handleRecord('incorrect')}
                >
                  <XCircle size={18} aria-hidden="true" />
                  {mode === 'graded' ? 'Mark incorrect' : 'Missed it'}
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
                    Retry card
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
            Recorded {feedbackResult === 'correct' ? 'correct' : 'incorrect'} (
            {feedbackMode === 'graded' ? 'graded' : 'self-reported'} ·{' '}
            {feedbackKind === 'immediate' ? 'immediate retry' : 'delayed recall'})
          </span>
          <p className={styles.feedbackDetail}>
            {activeFeedback?.message
              ? activeFeedback.message
              : activeFeedback && typeof activeFeedback.nextDueAt === 'number'
                ? `Next due date: ${formatUtcDate(activeFeedback.nextDueAt)}`
                : feedbackKind === 'immediate'
                  ? Number.isFinite(card.dueAt)
                    ? `Immediate retry recorded separately; current due date remains ${formatUtcDate(card.dueAt)}.`
                    : 'Immediate retry recorded separately; does not change your schedule.'
                  : 'Recorded locally. Waiting for updated schedule.'}
          </p>
        </div>
      )}

      {totalCards > 1 && onNextCard && (
        <div className={styles.navFooter}>
          <p className={styles.footerNote}>Offline-capable local completion · No automatic AI calls</p>
          <button type="button" className={styles.secondaryButton} onClick={onNextCard}>
            Next card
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
  title = 'Recall review',
}: ReviewSessionProps) {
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
    <section className={styles.root} aria-label={title}>
      <header className={styles.header}>
        <div className={styles.headingGroup}>
          <h2 className={styles.title}>
            <Sparkles size={19} aria-hidden="true" />
            {title}
          </h2>
          <p className={styles.subtitle}>
            Answer from memory before revealing. Every result is stored locally with no network calls.
          </p>
        </div>
        <div className={styles.metaRow}>
          <span className={styles.chip}>
            {safeCards.length} {safeCards.length === 1 ? 'card due' : 'cards due'}
          </span>
        </div>
      </header>

      {stats && <StatsSummary stats={stats} />}

      {safeCards.length === 0 || !activeCard ? (
        <div className={styles.emptyState}>
          <p>No review cards are due right now.</p>
          <p>
            Save quiz questions from your readings to build spaced recall cards with source quotes.
          </p>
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
        />
      )}
    </section>
  );
}

export function ReviewSession(props: ReviewSessionProps) {
  return <ReviewSessionScoped key={props.scopeKey ?? 'default'} {...props} />;
}
