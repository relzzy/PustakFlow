'use client';
import {
  SMRITI_ACTIONS,
  SMRITI_LANGUAGE_LABELS,
  type GuidedSmritiProps,
} from '@/lib/smriti-view/types';
import {
  canSaveReview,
  needsExpansionPreview,
  selectDisplayResult,
  validCitations,
} from '@/lib/smriti-view/guards';
import styles from './guided-smriti.module.css';

/**
 * Private controlled Ask Smriti panel / mobile sheet (CHE-20).
 * Never sends a request on selection, preserves the last verified result on
 * failure, and keeps cloud processing strictly optional.
 */
export function GuidedSmriti({
  scope,
  language,
  result,
  lastSuccessfulResult = null,
  pending = false,
  error = null,
  reviewState = 'idle',
  reviewError = null,
  cloudDeclined = false,
  onAction,
  onShowSource,
  onRetry,
  onSaveReview,
  onCancel,
  onRequestExpandedPreview,
  onDeclineCloud,
}: GuidedSmritiProps) {
  const { result: activeResult, preserved } = selectDisplayResult(
    result,
    lastSuccessfulResult,
    scope,
  );
  const needsExpand = needsExpansionPreview(scope);
  const citations = activeResult ? validCitations(activeResult.citations) : [];
  const canSave = canSaveReview(scope, activeResult, reviewState);

  return (
    <section
      className={styles.panel}
      role="region"
      aria-label="Ask Smriti"
      data-smriti-state={pending ? 'pending' : error ? 'error' : 'ready'}
    >
      <div className={styles.header}>
        <p className={styles.eyebrow}>Ask Smriti · Private</p>
        <span className={styles.langBadge}>{SMRITI_LANGUAGE_LABELS[language]}</span>
      </div>

      {!scope ? (
        <p className={styles.notice}>
          Select a passage or choose numbered paragraphs to review what you would share with Smriti.
          Selecting text alone never sends anything.
        </p>
      ) : (
        <>
          <div className={styles.scopeBox}>
            <p className={styles.scopeMeta} dir="auto">
              {scope.label}
              {scope.page ? ` · Page ${scope.page}` : ''}
            </p>
            <p className={styles.excerpt} dir="auto">
              {scope.excerpt}
            </p>
          </div>

          {needsExpand && (
            <div className={`${styles.notice} ${styles.noticeWarning}`} role="note">
              <span>
                This excerpt looks short or ambiguous. Preview surrounding context before asking
                Smriti to expand it.
              </span>
              {onRequestExpandedPreview && (
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => onRequestExpandedPreview(scope)}
                  >
                    Preview surrounding paragraph
                  </button>
                </div>
              )}
            </div>
          )}

          {cloudDeclined ? (
            <p className={styles.notice} role="status">
              Cloud AI paused by your choice. You can keep reading locally, copy quotes, and use
              bookmarks without sending this passage.
            </p>
          ) : (
            <div className={styles.actions} role="group" aria-label="Smriti actions">
              {SMRITI_ACTIONS.map((action, index) => (
                <button
                  key={action.id}
                  type="button"
                  disabled={pending}
                  className={`${styles.btn} ${index === 0 ? styles.primary : ''}`}
                  onClick={() => onAction(action.id, scope)}
                >
                  {action.label}
                </button>
              ))}
              {onDeclineCloud && (
                <button
                  type="button"
                  disabled={pending}
                  className={`${styles.btn} ${styles.quiet}`}
                  onClick={onDeclineCloud}
                >
                  Keep local
                </button>
              )}
            </div>
          )}

          {pending && (
            <div className={styles.notice} role="status" aria-live="polite">
              <span>Working on the approved passage…</span>
              {onCancel && (
                <div className={styles.actions}>
                  <button type="button" className={styles.btn} onClick={onCancel}>
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className={`${styles.notice} ${styles.noticeWarning}`} role="alert">
              <span>{error}</span>
              {preserved && <span>Showing your last verified result below.</span>}
              <div className={styles.actions}>
                <button type="button" className={styles.btn} onClick={onRetry}>
                  Retry
                </button>
              </div>
            </div>
          )}

          {activeResult && (
            <article className={styles.resultCard} aria-live="polite">
              <h3 className={styles.resultTitle} dir="auto">
                {activeResult.title}
              </h3>

              {activeResult.insufficientEvidence ? (
                <p className={styles.notice}>
                  This passage does not contain enough evidence to answer confidently. Preview a
                  wider selection before trying again.
                </p>
              ) : (
                <p className={styles.summary} dir="auto">
                  {activeResult.summary}
                </p>
              )}

              {activeResult.listSteps && activeResult.listSteps.length > 0 && (
                <ol className={styles.stepList} aria-label="Ordered steps">
                  {activeResult.listSteps.map((step, idx) => (
                    <li key={`${activeResult.id}-step-${idx}`} dir="auto">
                      {step}
                    </li>
                  ))}
                </ol>
              )}

              {activeResult.correction && (
                <div className={styles.correction} aria-label="Correction after a missed question">
                  <h4 className={styles.correctionTitle} dir="auto">
                    Let’s clear up: {activeResult.correction.missedPrompt}
                  </h4>
                  <p className={styles.summary} dir="auto">
                    {activeResult.correction.simpleExplanation}
                  </p>
                  <p className={styles.statusText} dir="auto">
                    <strong>Analogy:</strong> {activeResult.correction.analogy}
                  </p>
                  <p className={styles.summary} dir="auto">
                    <strong>Takeaway:</strong> {activeResult.correction.takeaway}
                  </p>
                </div>
              )}

              {citations.length > 0 && (
                <div className={styles.citations} aria-label="Checked evidence">
                  {citations.map((citation, idx) => (
                    <div
                      key={`${citation.blockId}-${citation.start}-${idx}`}
                      className={styles.citation}
                    >
                      <p className={styles.quoteText} dir="auto">
                        “{citation.quote}”
                      </p>
                      <div>
                        <button
                          type="button"
                          className={styles.btn}
                          onClick={() => onShowSource(citation)}
                        >
                          Show source
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className={styles.reviewRow}>
                <button
                  type="button"
                  className={styles.btn}
                  disabled={!canSave}
                  onClick={() => onSaveReview(scope, activeResult)}
                >
                  {reviewState === 'saving'
                    ? 'Saving review…'
                    : reviewState === 'saved'
                      ? 'Saved for tomorrow'
                      : 'Review tomorrow'}
                </button>
                {reviewState === 'error' && reviewError && (
                  <p className={styles.statusText} role="alert">
                    {reviewError}
                  </p>
                )}
              </div>
            </article>
          )}
        </>
      )}
    </section>
  );
}
