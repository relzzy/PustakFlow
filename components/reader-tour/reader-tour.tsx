'use client';
import { SmritiMascot } from '../smriti/mascot';
import { normalizeLocale } from '@/lib/interface-copy';
import { getTourCopy } from '@/lib/reader-tour/copy';
import {
  TOUR_STEPS,
  normalizeCheckpoint,
  stepIndex,
  type TourCheckpoint,
  type TourEvent,
  type TourLanguage,
  type TourStepId,
} from '@/lib/reader-tour/steps';
import { getTourReplayExtensions } from './replay-extensions';
import styles from './reader-tour.module.css';

export type ReaderTourProps = {
  checkpoint: TourCheckpoint;
  language: TourLanguage;
  onEvent: (event: TourEvent) => void;
  inline?: boolean;
  /** Optional host signal when the target control is currently offscreen or absent. */
  targetAvailable?: boolean;
  /** Show due review & optional room preview guidance inside skipped/complete replay cards. */
  showReplayExtensions?: boolean;
};

/**
 * Controlled, non-blocking tutorial card across all 11 supported interface languages.
 * Never intercepts pointer events on targets, never runs timers, never writes storage.
 */
export function ReaderTour({
  checkpoint,
  language,
  onEvent,
  inline = false,
  targetAvailable = true,
  showReplayExtensions = true,
}: ReaderTourProps) {
  const current = normalizeCheckpoint(checkpoint);
  const locale = normalizeLocale(language);
  const copy = getTourCopy(locale);
  const replayExtensions = getTourReplayExtensions(locale);
  const stepId = current.step as TourStepId;
  const stepCopy = copy.steps[stepId] ?? copy.steps.import;
  const containerClass = inline ? `${styles.tour} ${styles.inline}` : styles.tour;

  const renderReplayExtensions = () => {
    if (!showReplayExtensions) return null;
    return (
      <div className={styles.replayExtensions} data-tour-replay-extensions="true">
        <p className={styles.replayHeading} lang={locale} dir="auto">
          {replayExtensions.heading}
        </p>
        <ul className={styles.replayList}>
          {replayExtensions.items.map((item) => (
            <li key={item.id} className={styles.replayItem} data-tour-extension={item.id}>
              <p className={styles.replayItemTitle} lang={locale} dir="auto">
                {item.title}
              </p>
              <p className={styles.replayItemBody} lang={locale} dir="auto">
                {item.body}
              </p>
              <p className={styles.replayItemNote} lang={locale} dir="auto">
                {item.optionalNote}
              </p>
            </li>
          ))}
        </ul>
        <p className={styles.hint} lang={locale} dir="auto">
          {replayExtensions.localOnlySummary}
        </p>
      </div>
    );
  };

  if (current.status === 'skipped') {
    return (
      <section
        className={containerClass}
        role="region"
        aria-label={copy.regionLabel}
        data-tour-status="skipped"
        data-tour-step={current.step}
      >
        <h3 className={styles.title} lang={locale} dir="auto">
          {copy.skippedTitle}
        </h3>
        <p className={styles.body} lang={locale} dir="auto">
          {copy.skippedBody}
        </p>
        {renderReplayExtensions()}
        <div className={styles.actions}>
          <button
            type="button"
            className={`${styles.actionBtn} ${styles.primaryBtn}`}
            onClick={() => onEvent('replay')}
          >
            {copy.actions.replay}
          </button>
        </div>
      </section>
    );
  }

  if (current.status === 'complete' || stepId === 'complete') {
    return (
      <section
        className={containerClass}
        role="region"
        aria-label={copy.regionLabel}
        data-tour-status="complete"
        data-tour-step="complete"
      >
        <h3 className={styles.title} lang={locale} dir="auto">
          {copy.steps.complete.title}
        </h3>
        <p className={styles.body} lang={locale} dir="auto">
          {copy.steps.complete.body}
        </p>
        {renderReplayExtensions()}
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.actionBtn}
            onClick={() => onEvent('replay')}
          >
            {copy.actions.replay}
          </button>
        </div>
      </section>
    );
  }

  const position = stepIndex(stepId);
  const canGoBack = position > 1;
  const supportsLocalFinish = stepId !== 'import';

  return (
    <section
      className={containerClass}
      role="region"
      aria-label={copy.regionLabel}
      aria-live="polite"
      data-tour-status="active"
      data-tour-step={stepId}
      data-tour-target={targetAvailable ? 'present' : 'absent'}
    >
      <div className={styles.header}>
        <span style={{ width: 38, flexShrink: 0 }}><SmritiMascot portrait mood="read" /></span>
        <p className={styles.meta} lang={locale} dir="auto">
          {copy.progressLabel(position, TOUR_STEPS.length)}
        </p>
      </div>

      <h3 className={styles.title} lang={locale} dir="auto">
        {stepCopy.title}
      </h3>
      <p className={styles.body} lang={locale} dir="auto">
        {targetAvailable ? stepCopy.body : stepCopy.fallback}
      </p>

      {stepCopy.localFinishHint && (
        <p className={styles.hint} lang={locale} dir="auto">
          {stepCopy.localFinishHint}
        </p>
      )}

      <div className={styles.actions}>
        {canGoBack && (
          <button
            type="button"
            className={styles.actionBtn}
            onClick={() => onEvent('back')}
          >
            {copy.actions.back}
          </button>
        )}
        {supportsLocalFinish && (
          <button
            type="button"
            className={styles.actionBtn}
            onClick={() => onEvent('bookmarked')}
          >
            {copy.actions.localBookmark}
          </button>
        )}
        <button
          type="button"
          className={`${styles.actionBtn} ${styles.quietBtn}`}
          onClick={() => onEvent('skip')}
        >
          {copy.actions.skip}
        </button>
      </div>
    </section>
  );
}
