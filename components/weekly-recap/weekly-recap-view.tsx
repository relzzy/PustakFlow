'use client';

import {
  CalendarClock,
  ChevronRight,
  Info,
  NotebookText,
  ShieldCheck,
} from 'lucide-react';
import type { MissedConcept, WeeklyRecap } from '@/lib/insights';
import styles from './weekly-recap-view.module.css';

export type WeeklyRecapViewProps = {
  recap: WeeklyRecap;
  title?: string;
  onOpenConcept?: (concept: MissedConcept) => void;
  onStartReview?: () => void;
  reviewActionLabel?: string;
  className?: string;
};

function formatUtcDate(ts: number): string {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function formatMissSummary(concept: MissedConcept): string {
  const parts: string[] = [];
  if (concept.delayedMissCount > 0) {
    parts.push(
      `${concept.delayedMissCount} delayed ${concept.delayedMissCount === 1 ? 'miss' : 'misses'}`,
    );
  }
  if (concept.immediateMissCount > 0) {
    parts.push(
      `${concept.immediateMissCount} immediate ${
        concept.immediateMissCount === 1 ? 'retry miss' : 'retry misses'
      }`,
    );
  }
  return parts.join(' · ');
}

function formatConceptMeta(concept: MissedConcept): string {
  const parts: string[] = [];
  if (concept.docTitle) parts.push(concept.docTitle);
  if (concept.page > 0) parts.push(`Page ${concept.page}`);
  parts.push(`Last missed ${formatUtcDate(concept.lastMissedAt)}`);
  return parts.join(' · ');
}

function formatDelayedPercent(recap: WeeklyRecap): string | null {
  if (recap.firstDelayedRate === null || recap.firstDelayedTotal === 0) return null;
  return `${Math.round(recap.firstDelayedRate * 100)}%`;
}

function formatNextReviewText(recap: WeeklyRecap): string {
  const next = recap.nextReview;
  if (!next) return 'No reviews scheduled yet.';
  const parts: string[] = [];
  if (next.dueNowCount > 0) {
    parts.push(
      `${next.dueNowCount} ${next.dueNowCount === 1 ? 'card' : 'cards'} due now`,
    );
  }
  if (next.nextScheduledAt !== null) {
    const noun = next.nextScheduledCount === 1 ? 'card' : 'cards';
    parts.push(
      `Next scheduled: ${formatUtcDate(next.nextScheduledAt)} (${next.nextScheduledCount} ${noun})`,
    );
  } else if (next.dueNowCount === 0) {
    parts.push('No upcoming reviews scheduled.');
  }
  return parts.join(' · ');
}

export function WeeklyRecapView({
  recap,
  title = 'Weekly recap',
  onOpenConcept,
  onStartReview,
  reviewActionLabel = 'Start review',
  className,
}: WeeklyRecapViewProps) {
  const rootClassName = className ? `${styles.root} ${className}` : styles.root;
  const percentLabel = formatDelayedPercent(recap);
  const windowLabel = `${formatUtcDate(recap.windowStart)} – ${formatUtcDate(recap.windowEnd)} UTC · Last ${recap.windowDays} days`;

  const exclusionNotes: string[] = [];
  if (recap.excludedRemovedDocCount > 0) {
    exclusionNotes.push(
      `${recap.excludedRemovedDocCount} removed-document ${
        recap.excludedRemovedDocCount === 1 ? 'card' : 'cards'
      } excluded`,
    );
  }
  if (recap.excludedOutdatedRevisionCount > 0) {
    exclusionNotes.push(
      `${recap.excludedOutdatedRevisionCount} outdated-revision ${
        recap.excludedOutdatedRevisionCount === 1 ? 'card' : 'cards'
      } excluded`,
    );
  }
  if (recap.deduplicatedAttemptCount > 0 || recap.deduplicatedCardCount > 0) {
    const dupes = recap.deduplicatedAttemptCount + recap.deduplicatedCardCount;
    exclusionNotes.push(`${dupes} duplicate ${dupes === 1 ? 'event' : 'events'} deduplicated`);
  }

  return (
    <section className={rootClassName} aria-label={title}>
      <header className={styles.header}>
        <div className={styles.headingGroup}>
          <h2 className={styles.title}>
            <NotebookText aria-hidden="true" />
            <span>{title}</span>
          </h2>
          <p className={styles.subtitle}>{windowLabel}</p>
        </div>
        <p className={styles.privacyBadge}>
          <ShieldCheck aria-hidden="true" />
          <span>{recap.privacyNote}</span>
        </p>
      </header>

      {recap.historyStatus === 'empty' ? (
        <p className={styles.emptyBlock}>
          No review cards yet. Save questions from your reading to build a local 7-day recall recap.
        </p>
      ) : (
        <>
          {recap.historyStatus === 'insufficient' && (
            <p className={styles.notice} role="status">
              <Info aria-hidden="true" />
              <span>
                Not enough delayed recall evidence yet. Immediate retries are tracked separately and
                do not count as delayed recall.
              </span>
            </p>
          )}
          {recap.historyStatus === 'short' && (
            <p className={styles.notice} role="status">
              <Info aria-hidden="true" />
              <span>
                Short history: {recap.observedSpanDays}{' '}
                {recap.observedSpanDays === 1 ? 'day' : 'days'} recorded so far out of a 7-day
                window.
              </span>
            </p>
          )}

          <div className={styles.metricsGrid}>
            <div className={styles.metricCard}>
              <p className={styles.metricLabel}>First delayed answers</p>
              <p
                className={
                  percentLabel === null
                    ? `${styles.metricValue} ${styles.metricValueMuted}`
                    : styles.metricValue
                }
              >
                {percentLabel ?? '—'}
              </p>
              <p className={styles.metricDetail}>
                {recap.firstDelayedTotal > 0
                  ? recap.firstDelayedLabel
                  : 'No delayed recall attempts yet (0 / 0)'}
              </p>
            </div>

            <div className={styles.metricCard}>
              <p className={styles.metricLabel}>Immediate retries</p>
              <p className={styles.metricValue}>{recap.immediateRetryCount}</p>
              <p className={styles.metricDetail}>
                {recap.immediateRetryCount > 0
                  ? `${recap.immediateRetryCorrect} / ${recap.immediateRetryCount} right · Separate from delayed recall`
                  : 'Separate from delayed recall'}
              </p>
            </div>

            <div className={styles.metricCard}>
              <p className={styles.metricLabel}>Total delayed attempts</p>
              <p className={styles.metricValue}>{recap.delayedAttemptCount}</p>
              <p className={styles.metricDetail}>
                {recap.delayedAttemptCount > 0
                  ? `${recap.delayedCorrectCount} / ${recap.delayedAttemptCount} delayed answers correct`
                  : 'No delayed attempts recorded in window'}
              </p>
            </div>
          </div>

          <section className={styles.section} aria-label="Missed concepts">
            <div className={styles.sectionHeader}>
              <h3 className={styles.sectionTitle}>Missed concepts</h3>
              <span className={styles.sectionCount}>{recap.missedConcepts.length}</span>
            </div>

            {recap.missedConcepts.length === 0 ? (
              <p className={styles.emptyBlock}>
                No missed answers recorded in the last {recap.windowDays} days.
              </p>
            ) : (
              <ul className={styles.conceptList}>
                {recap.missedConcepts.map((concept) => (
                  <li key={concept.key} className={styles.conceptItem}>
                    {onOpenConcept ? (
                      <button
                        type="button"
                        className={styles.conceptButton}
                        onClick={() => onOpenConcept(concept)}
                      >
                        <span className={styles.conceptCopy}>
                          <span className={styles.conceptTitle}>{concept.label}</span>
                          <span className={styles.conceptMeta}>{formatConceptMeta(concept)}</span>
                        </span>
                        <span className={styles.conceptAside}>
                          <span className={styles.missBadge}>{formatMissSummary(concept)}</span>
                          <ChevronRight className={styles.chevron} aria-hidden="true" />
                        </span>
                      </button>
                    ) : (
                      <div className={styles.conceptRow}>
                        <div className={styles.conceptCopy}>
                          <span className={styles.conceptTitle}>{concept.label}</span>
                          <span className={styles.conceptMeta}>{formatConceptMeta(concept)}</span>
                        </div>
                        <div className={styles.conceptAside}>
                          <span className={styles.missBadge}>{formatMissSummary(concept)}</span>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <div className={styles.nextReviewBar}>
        <div className={styles.nextReviewInfo}>
          <p className={styles.nextReviewHeading}>
            <CalendarClock aria-hidden="true" />
            <span>Next review</span>
          </p>
          <p className={styles.nextReviewText}>{formatNextReviewText(recap)}</p>
        </div>
        {onStartReview && recap.nextReview && (
          <button
            type="button"
            className={styles.reviewButton}
            onClick={onStartReview}
          >
            {reviewActionLabel}
          </button>
        )}
      </div>

      {exclusionNotes.length > 0 && (
        <p className={styles.footnotes}>
          {exclusionNotes.map((note) => (
            <span key={note}>{note}</span>
          ))}
        </p>
      )}
    </section>
  );
}
