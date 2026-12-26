'use client';

import { SMRITI_MAX_QUESTION_CHARS, type SmritiLevel } from '@/lib/smriti-contract/index';
import { getSmritiConversationCopy } from '@/lib/smriti-view/conversation-copy';
import {
  buildIncludedTurns,
  canAcceptTranscript,
  canRunComparison,
  canSelectTurn,
  canSubmitFollowUp,
  isComparisonStale,
  isScopeContextStale,
  resolveCapabilities,
  resolveConversationError,
  truncateSnippet,
  validateDraftQuestion,
  validVerifiedCitations,
  verifiedCitationToView,
} from '@/lib/smriti-view/conversation-guards';
import {
  SMRITI_LEVEL_OPTIONS,
  type SmritiConversationProps,
} from '@/lib/smriti-view/conversation-types';
import { validCitations } from '@/lib/smriti-view/guards';
import { SMRITI_LANGUAGE_LABELS, type SmritiLanguage } from '@/lib/smriti-view/types';
import styles from './smriti-conversation.module.css';

const LANGUAGES: readonly SmritiLanguage[] = ['en', 'kn', 'hi'];

/**
 * Session-only private Ask Smriti conversation panel (CHE-29).
 * Keeps UI language separate from explanation language, confirms every passage
 * before adding context, gates every optional feature behind capability flags,
 * and never performs network calls or persists transcripts.
 */
export function SmritiConversation({
  uiLanguage,
  explanationLanguage,
  level = 'standard',
  capabilities: capabilityOverrides,
  candidateScope = null,
  activeScope,
  turns,
  selectedTurnIds,
  draftQuestion,
  pending = false,
  error = null,
  cloudDeclined = false,
  voiceInput,
  voicePlayback,
  bilingualTerms = [],
  comparison = null,
  announcement = null,
  onExplanationLanguageChange,
  onUiLanguageChange,
  onLevelChange,
  onConfirmContext,
  onDismissCandidate,
  onClearContext,
  onToggleTurn,
  onDraftChange,
  onSubmit,
  onCancel,
  onRetry,
  onResetSession,
  onShowSource,
  onVoiceStart,
  onVoiceStop,
  onTranscriptChange,
  onUseTranscript,
  onDiscardTranscript,
  onPlayTurn,
  onPausePlayback,
  onStopPlayback,
  onConfirmComparisonPreview,
  onCompare,
  onClearComparison,
  onDeclineCloud,
}: SmritiConversationProps) {
  const copy = getSmritiConversationCopy(uiLanguage);
  const capabilities = resolveCapabilities(capabilityOverrides);
  const draftState = validateDraftQuestion(draftQuestion);
  const { includedTurns, includedTurnIds } = buildIncludedTurns(turns, selectedTurnIds);
  const staleContext = isScopeContextStale(activeScope, turns);
  const resolvedError = resolveConversationError(error, uiLanguage);
  const submitEnabled = canSubmitFollowUp({
    question: draftQuestion,
    activeScope,
    pending,
    capabilities,
    cloudDeclined,
  });
  const comparisonStale = isComparisonStale(comparison);
  const compareEnabled = canRunComparison({
    comparison,
    capabilities,
    cloudDeclined,
  });
  const transcriptReady = canAcceptTranscript(voiceInput);
  const voiceStatus = voiceInput?.status ?? 'idle';
  const playbackStatus = voicePlayback?.status ?? 'idle';

  function handleSubmit() {
    if (!submitEnabled || !activeScope) return;
    onSubmit({
      question: draftState.trimmed,
      activeScope,
      includedTurns,
      includedTurnIds,
      explanationLanguage,
      level,
    });
  }

  return (
    <section
      className={styles.panel}
      role="region"
      aria-label={copy.regionLabel}
      data-smriti-surface="private-conversation"
      data-smriti-state={pending ? 'pending' : resolvedError ? 'error' : 'ready'}
    >
      <div className={styles.header}>
        <div className={styles.titleBlock}>
          <p className={styles.eyebrow}>{copy.eyebrow}</p>
          <p className={styles.privateNote}>{copy.privateNote}</p>
        </div>
        <span className={styles.badge}>{copy.sessionOnlyBadge}</span>
      </div>

      {announcement && (
        <p className={styles.srStatus} role="status" aria-live="polite">
          {announcement}
        </p>
      )}

      <div className={styles.controlsGrid}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>{copy.uiLanguageLabel}</span>
          <select
            className={styles.select}
            value={uiLanguage}
            disabled={!onUiLanguageChange}
            onChange={(e) => onUiLanguageChange?.(e.target.value as SmritiLanguage)}
          >
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {SMRITI_LANGUAGE_LABELS[lang]}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>{copy.explanationLanguageLabel}</span>
          <select
            className={styles.select}
            value={explanationLanguage}
            disabled={!onExplanationLanguageChange}
            onChange={(e) => onExplanationLanguageChange?.(e.target.value as SmritiLanguage)}
          >
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {SMRITI_LANGUAGE_LABELS[lang]}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>{copy.levelLabel}</span>
          <select
            className={styles.select}
            value={level}
            disabled={!onLevelChange}
            onChange={(e) => onLevelChange?.(e.target.value as SmritiLevel)}
          >
            {SMRITI_LEVEL_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {copy[option.labelKey]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {candidateScope && (
        <div className={`${styles.card} ${styles.warningCard}`} role="note">
          <div className={styles.cardHeader}>
            <h3 className={styles.cardTitle}>{copy.candidateHeading}</h3>
          </div>
          <p className={styles.meta} dir="auto">
            {candidateScope.label}
            {candidateScope.page ? ` · ${copy.pageLabel} ${candidateScope.page}` : ''}
            {` · ${copy.revisionLabel} ${candidateScope.revision}`}
          </p>
          <p className={styles.excerpt} dir="auto">
            {candidateScope.excerpt}
          </p>
          <p className={styles.muted}>{copy.candidateNotice}</p>
          <div className={styles.row}>
            <button
              type="button"
              className={`${styles.btn} ${styles.primary}`}
              disabled={!onConfirmContext}
              onClick={() => onConfirmContext?.(candidateScope)}
            >
              {copy.confirmAddContext}
            </button>
            {onDismissCandidate && (
              <button type="button" className={styles.btn} onClick={onDismissCandidate}>
                {copy.dismissCandidate}
              </button>
            )}
          </div>
        </div>
      )}

      <div className={styles.card} aria-label={copy.activeContextLabel}>
        <div className={styles.cardHeader}>
          <span className={styles.fieldLabel}>{copy.activeContextLabel}</span>
          {activeScope && onClearContext && (
            <button type="button" className={`${styles.btn} ${styles.compactBtn}`} onClick={onClearContext}>
              {copy.clearContext}
            </button>
          )}
        </div>

        {!activeScope ? (
          <p className={styles.muted}>{copy.noContextNotice}</p>
        ) : (
          <div className={styles.chip} data-context-revision={activeScope.revision}>
            <span className={styles.chipMeta} dir="auto">
              {activeScope.label}
              {activeScope.page ? ` · ${copy.pageLabel} ${activeScope.page}` : ''}
              {` · ${copy.revisionLabel} ${activeScope.revision}`}
            </span>
            <span className={styles.chipText} dir="auto">
              {truncateSnippet(activeScope.excerpt, 120)}
            </span>
          </div>
        )}

        {staleContext && (
          <p className={`${styles.muted} ${styles.warningText}`} role="alert">
            {copy.staleContextWarning}
          </p>
        )}
      </div>

      {cloudDeclined && (
        <div className={styles.card} role="status">
          <p className={styles.muted}>{copy.cloudDeclinedNotice}</p>
        </div>
      )}

      {turns.length > 0 && (
        <div className={styles.turnsSection} aria-label={copy.priorTurnsLabel}>
          <div className={styles.cardHeader}>
            <h3 className={styles.cardTitle}>{copy.priorTurnsLabel}</h3>
            {onResetSession && (
              <button
                type="button"
                className={`${styles.btn} ${styles.compactBtn} ${styles.quiet}`}
                onClick={onResetSession}
              >
                {copy.resetSessionLabel}
              </button>
            )}
          </div>
          <p className={styles.muted}>{copy.priorTurnsHint}</p>

          <ol className={styles.turnList}>
            {turns.map((turn) => {
              const checked = selectedTurnIds.includes(turn.id);
              const canCheck = canSelectTurn(turns, selectedTurnIds, turn.id);
              const verified = validVerifiedCitations(turn.citations);
              const viewCitations = turn.sourceCitations ? validCitations(turn.sourceCitations) : [];
              const isPlayingThis = playbackStatus === 'playing' && voicePlayback?.activeTurnId === turn.id;
              const isLoadingThis = playbackStatus === 'loading' && voicePlayback?.activeTurnId === turn.id;
              const isPausedThis = playbackStatus === 'paused' && voicePlayback?.activeTurnId === turn.id;

              return (
                <li
                  key={turn.id}
                  className={`${styles.turnCard} ${turn.role === 'user' ? styles.turnUser : styles.turnAssistant}`}
                >
                  <div className={styles.turnHeader}>
                    <label className={styles.checkLabel}>
                      <input
                        type="checkbox"
                        className={styles.checkbox}
                        checked={checked}
                        disabled={!onToggleTurn || (!checked && !canCheck)}
                        onChange={() => onToggleTurn?.(turn.id)}
                        aria-label={`${copy.includeTurnLabel}: ${turn.role === 'user' ? copy.turnUserLabel : copy.turnAssistantLabel}`}
                      />
                      <span>
                        {turn.role === 'user' ? copy.turnUserLabel : copy.turnAssistantLabel}
                      </span>
                    </label>
                    <span className={styles.turnMeta}>
                      {SMRITI_LANGUAGE_LABELS[turn.language]} · {copy.revisionLabel} {turn.revision}
                    </span>
                  </div>

                  {turn.status === 'insufficient_evidence' ? (
                    <div className={styles.insufficientBox} role="note">
                      <p className={styles.warningText}>{copy.insufficientEvidenceTitle}</p>
                      {turn.reason && (
                        <p className={styles.turnText} dir="auto">
                          {turn.reason}
                        </p>
                      )}
                      {turn.suggestions && turn.suggestions.length > 0 && (
                        <ul className={styles.suggestionList}>
                          {turn.suggestions.map((suggestion, idx) => (
                            <li key={`${turn.id}-sug-${idx}`} dir="auto">
                              {suggestion}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ) : (
                    <p className={styles.turnText} dir="auto">
                      {turn.text}
                    </p>
                  )}

                  {(verified.length > 0 || viewCitations.length > 0) && (
                    <div className={styles.citations}>
                      {verified.map((citation, idx) => (
                        <div key={`${turn.id}-vc-${idx}`} className={styles.citation}>
                          <p className={styles.quoteText} dir="auto">
                            “{citation.quote}”
                          </p>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.compactBtn}`}
                            onClick={() => onShowSource(verifiedCitationToView(citation), 'primary')}
                          >
                            {copy.showSource}
                          </button>
                        </div>
                      ))}
                      {viewCitations.map((citation, idx) => (
                        <div key={`${turn.id}-sc-${idx}`} className={styles.citation}>
                          <p className={styles.quoteText} dir="auto">
                            “{citation.quote}”
                          </p>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.compactBtn}`}
                            onClick={() => onShowSource(citation, 'primary')}
                          >
                            {copy.showSource}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {turn.role === 'assistant' && capabilities.voicePlayback && !cloudDeclined && (
                    <div className={styles.row} aria-live="polite">
                      {!isPlayingThis && !isLoadingThis && (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.compactBtn}`}
                          disabled={!onPlayTurn}
                          onClick={() => onPlayTurn?.(turn.id, turn.text, turn.language)}
                        >
                          {copy.playbackPlay}
                        </button>
                      )}
                      {isPlayingThis && onPausePlayback && (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.compactBtn}`}
                          onClick={onPausePlayback}
                        >
                          {copy.playbackPause}
                        </button>
                      )}
                      {(isPlayingThis || isPausedThis || isLoadingThis) && onStopPlayback && (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.compactBtn}`}
                          onClick={onStopPlayback}
                        >
                          {copy.playbackStop}
                        </button>
                      )}
                      {isLoadingThis && <span className={styles.muted}>{copy.playbackLoading}</span>}
                      {isPlayingThis && <span className={styles.muted}>{copy.playbackPlaying}</span>}
                      {isPausedThis && <span className={styles.muted}>{copy.playbackPaused}</span>}
                      {playbackStatus === 'error' && voicePlayback?.activeTurnId === turn.id && (
                        <span className={styles.warningText} role="alert">
                          {voicePlayback.errorMessage || copy.playbackError}
                        </span>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>

          {selectedTurnIds.length > 0 && includedTurnIds.length < selectedTurnIds.length && (
            <p className={styles.muted} role="status">
              {copy.turnLimitReached}
            </p>
          )}
        </div>
      )}

      {!cloudDeclined && (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <span className={styles.fieldLabel}>{copy.voiceHeading}</span>
          </div>

          {!capabilities.voiceInput ? (
            <p className={styles.muted}>{copy.voiceDisabledNotice}</p>
          ) : (
            <>
              <div className={styles.row}>
                {voiceStatus === 'recording' ? (
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.dangerOutline}`}
                    disabled={!onVoiceStop}
                    onClick={onVoiceStop}
                  >
                    {copy.voiceStop}
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.btn}
                    disabled={pending || voiceStatus === 'requesting' || voiceStatus === 'transcribing' || !onVoiceStart}
                    onClick={() => onVoiceStart?.(explanationLanguage)}
                  >
                    {copy.voiceStart}
                  </button>
                )}
              </div>

              {voiceStatus === 'requesting' && (
                <p className={styles.muted} role="status" aria-live="polite">
                  {copy.voiceRequesting}
                </p>
              )}
              {voiceStatus === 'recording' && (
                <p className={styles.muted} role="status" aria-live="polite">
                  {copy.voiceRecording}
                </p>
              )}
              {voiceStatus === 'transcribing' && (
                <p className={styles.muted} role="status" aria-live="polite">
                  {copy.voiceTranscribing}
                </p>
              )}
              {voiceStatus === 'denied' && (
                <p className={styles.warningText} role="alert">
                  {voiceInput?.errorMessage || copy.voiceDeniedNotice}
                </p>
              )}
              {voiceStatus === 'error' && (
                <p className={styles.warningText} role="alert">
                  {voiceInput?.errorMessage || copy.voiceErrorFallback}
                </p>
              )}
              {voiceStatus === 'review' && (
                <div className={styles.reviewBox}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>{copy.voiceReviewLabel}</span>
                    <textarea
                      className={styles.textarea}
                      rows={2}
                      dir="auto"
                      value={voiceInput?.transcript ?? ''}
                      onChange={(e) => onTranscriptChange?.(e.target.value)}
                    />
                  </label>
                  <p className={styles.muted}>{copy.voiceReviewNotice}</p>
                  <div className={styles.row}>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.primary}`}
                      disabled={!transcriptReady || !onUseTranscript}
                      onClick={() => {
                        if (voiceInput?.transcript) onUseTranscript?.(voiceInput.transcript.trim());
                      }}
                    >
                      {copy.voiceUseTranscript}
                    </button>
                    {onDiscardTranscript && (
                      <button type="button" className={styles.btn} onClick={onDiscardTranscript}>
                        {copy.voiceDiscardTranscript}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {!cloudDeclined && (
        <form
          className={styles.composer}
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
        >
          <label className={styles.field}>
            <span className={styles.fieldLabel}>{copy.composerLabel}</span>
            <textarea
              className={styles.textarea}
              rows={3}
              dir="auto"
              enterKeyHint="send"
              maxLength={SMRITI_MAX_QUESTION_CHARS}
              placeholder={copy.composerPlaceholder}
              value={draftQuestion}
              disabled={pending || !capabilities.followUp}
              onChange={(e) => onDraftChange(e.target.value)}
            />
          </label>

          {!capabilities.followUp && (
            <p className={styles.muted} role="note">
              {copy.followUpDisabledNotice}
            </p>
          )}

          <div className={styles.composerFooter}>
            <span className={styles.charCount}>
              {draftState.length}/{SMRITI_MAX_QUESTION_CHARS} {copy.charCountSuffix}
            </span>
            <div className={styles.row}>
              {pending && onCancel && (
                <button type="button" className={styles.btn} onClick={onCancel}>
                  {copy.cancelLabel}
                </button>
              )}
              {onDeclineCloud && !pending && (
                <button type="button" className={`${styles.btn} ${styles.quiet}`} onClick={onDeclineCloud}>
                  {copy.keepLocal}
                </button>
              )}
              <button
                type="submit"
                className={`${styles.btn} ${styles.primary}`}
                disabled={!submitEnabled}
              >
                {copy.submitLabel}
              </button>
            </div>
          </div>
        </form>
      )}

      {pending && (
        <p className={styles.card} role="status" aria-live="polite">
          {copy.sendingStatus}
        </p>
      )}

      {resolvedError && (
        <div className={`${styles.card} ${styles.warningCard}`} role="alert" data-error-code={resolvedError.code}>
          <p className={styles.warningText}>{resolvedError.message}</p>
          {resolvedError.retryable && onRetry && (
            <div className={styles.row}>
              <button type="button" className={styles.btn} onClick={onRetry}>
                {copy.retryLabel}
              </button>
            </div>
          )}
        </div>
      )}

      {capabilities.bilingualTerms && (
        <div className={styles.card} aria-label={copy.bilingualHeading}>
          <h3 className={styles.cardTitle}>{copy.bilingualHeading}</h3>
          {bilingualTerms.length === 0 ? (
            <p className={styles.muted}>{copy.bilingualEmpty}</p>
          ) : (
            <ul className={styles.termList}>
              {bilingualTerms.map((term) => (
                <li key={term.id} className={styles.termItem}>
                  <div className={styles.termHeader}>
                    <span className={styles.termEnglish} dir="auto">
                      {term.englishTerm}
                    </span>
                    <span className={styles.termLocalized} dir="auto">
                      {term.localizedTerm}
                    </span>
                  </div>
                  {term.note && (
                    <p className={styles.muted} dir="auto">
                      {term.note}
                    </p>
                  )}
                  {term.citation && (
                    <div>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.compactBtn}`}
                        onClick={() => onShowSource(term.citation!, 'primary')}
                      >
                        {copy.showSource}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className={styles.card} aria-label={copy.comparisonHeading}>
        <div className={styles.cardHeader}>
          <h3 className={styles.cardTitle}>{copy.comparisonHeading}</h3>
          {comparison && onClearComparison && (
            <button
              type="button"
              className={`${styles.btn} ${styles.compactBtn} ${styles.quiet}`}
              onClick={onClearComparison}
            >
              {copy.comparisonClear}
            </button>
          )}
        </div>

        {!capabilities.comparison ? (
          <p className={styles.muted}>{copy.comparisonDisabledNotice}</p>
        ) : !comparison ? (
          <p className={styles.muted}>{copy.comparisonPrivacyNote}</p>
        ) : (
          <>
            <p className={styles.muted}>{copy.comparisonPrivacyNote}</p>
            <div className={styles.comparisonGrid}>
              <div className={styles.comparisonSlot}>
                <span className={styles.fieldLabel}>{copy.comparisonSlotA}</span>
                <span className={styles.chipMeta} dir="auto">
                  {comparison.primary.label}
                  {comparison.primary.page ? ` · ${copy.pageLabel} ${comparison.primary.page}` : ''}
                  {` · ${copy.revisionLabel} ${comparison.primary.revision}`}
                </span>
                <p className={styles.excerpt} dir="auto">
                  {truncateSnippet(comparison.primary.excerpt, 160)}
                </p>
                {(comparison.primaryCitations ?? []).map((citation, idx) => (
                  <button
                    key={`cmp-a-${idx}`}
                    type="button"
                    className={`${styles.btn} ${styles.compactBtn}`}
                    onClick={() => onShowSource(citation, 'primary')}
                  >
                    {copy.showSource} ({copy.comparisonSlotA})
                  </button>
                ))}
              </div>

              <div className={styles.comparisonSlot}>
                <span className={styles.fieldLabel}>{copy.comparisonSlotB}</span>
                <span className={styles.chipMeta} dir="auto">
                  {comparison.secondary.label}
                  {comparison.secondary.page ? ` · ${copy.pageLabel} ${comparison.secondary.page}` : ''}
                  {` · ${copy.revisionLabel} ${comparison.secondary.revision}`}
                </span>
                <p className={styles.excerpt} dir="auto">
                  {truncateSnippet(comparison.secondary.excerpt, 160)}
                </p>
                {(comparison.secondaryCitations ?? []).map((citation, idx) => (
                  <button
                    key={`cmp-b-${idx}`}
                    type="button"
                    className={`${styles.btn} ${styles.compactBtn}`}
                    onClick={() => onShowSource(citation, 'secondary')}
                  >
                    {copy.showSource} ({copy.comparisonSlotB})
                  </button>
                ))}
              </div>
            </div>

            {comparisonStale && (
              <p className={styles.warningText} role="alert">
                {copy.comparisonStaleNotice}
              </p>
            )}

            <div className={styles.row}>
              {(!comparison.confirmed || comparisonStale) && onConfirmComparisonPreview && (
                <button
                  type="button"
                  className={styles.btn}
                  onClick={() =>
                    onConfirmComparisonPreview(comparison.primary, comparison.secondary)
                  }
                >
                  {copy.comparisonConfirmPreview}
                </button>
              )}
              {!cloudDeclined && (
                <button
                  type="button"
                  className={`${styles.btn} ${styles.primary}`}
                  disabled={!compareEnabled || !onCompare}
                  onClick={() =>
                    onCompare?.({
                      primary: comparison.primary,
                      secondary: comparison.secondary,
                      explanationLanguage,
                      level,
                    })
                  }
                >
                  {copy.comparisonRun}
                </button>
              )}
            </div>

            {comparison.error && (
              <p className={styles.warningText} role="alert">
                {copy.errors[comparison.error.code] ?? comparison.error.message}
              </p>
            )}

            {comparison.insufficientEvidence ? (
              <p className={styles.muted} role="note">
                {copy.comparisonInsufficientEvidence}
              </p>
            ) : (
              comparison.summary && (
                <p className={styles.turnText} dir="auto" aria-live="polite">
                  {comparison.summary}
                </p>
              )
            )}
          </>
        )}
      </div>
    </section>
  );
}
