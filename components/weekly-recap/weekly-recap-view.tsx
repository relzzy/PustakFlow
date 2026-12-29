'use client';

import {
  CalendarClock,
  ChevronRight,
  Info,
  NotebookText,
  ShieldCheck,
} from 'lucide-react';
import type { MissedConcept, WeeklyRecap } from '@/lib/insights';
import { formatProfileSubDate, profileSubCopy } from '@/lib/interface-copy/profile-sub-copy';
import styles from './weekly-recap-view.module.css';

export type WeeklyRecapViewProps = {
  recap: WeeklyRecap;
  title?: string;
  locale?: string;
  onOpenConcept?: (concept: MissedConcept) => void;
  onStartReview?: () => void;
  reviewActionLabel?: string;
  className?: string;
};

function formatMissSummary(concept: MissedConcept, locale: string): string {
  const parts: string[] = [];
  if (concept.delayedMissCount > 0) {
    parts.push(
      profileSubCopy(
        locale,
        concept.delayedMissCount === 1 ? 'recap.delayedMissOne' : 'recap.delayedMissOther',
        { count: concept.delayedMissCount },
      ),
    );
  }
  if (concept.immediateMissCount > 0) {
    parts.push(
      profileSubCopy(
        locale,
        concept.immediateMissCount === 1 ? 'recap.immediateMissOne' : 'recap.immediateMissOther',
        { count: concept.immediateMissCount },
      ),
    );
  }
  return parts.join(' · ');
}

function formatConceptMeta(concept: MissedConcept, locale: string): string {
  const parts: string[] = [];
  if (concept.docTitle) parts.push(concept.docTitle);
  if (concept.page > 0) {
    parts.push(profileSubCopy(locale, 'recap.page', { page: concept.page }));
  }
  parts.push(
    profileSubCopy(locale, 'recap.lastMissed', {
      date: formatProfileSubDate(locale, concept.lastMissedAt),
    }),
  );
  return parts.join(' · ');
}

function formatDelayedPercent(recap: WeeklyRecap): string | null {
  if (recap.firstDelayedRate === null || recap.firstDelayedTotal === 0) return null;
  return `${Math.round(recap.firstDelayedRate * 100)}%`;
}

function formatNextReviewText(recap: WeeklyRecap, locale: string): string {
  const next = recap.nextReview;
  if (!next) return profileSubCopy(locale, 'recap.noReviewsScheduled');
  const parts: string[] = [];
  if (next.dueNowCount > 0) {
    parts.push(
      profileSubCopy(locale, next.dueNowCount === 1 ? 'recap.dueNowOne' : 'recap.dueNowOther', {
        count: next.dueNowCount,
      }),
    );
  }
  if (next.nextScheduledAt !== null) {
    parts.push(
      profileSubCopy(
        locale,
        next.nextScheduledCount === 1 ? 'recap.nextScheduledOne' : 'recap.nextScheduledOther',
        {
          date: formatProfileSubDate(locale, next.nextScheduledAt),
          count: next.nextScheduledCount,
        },
      ),
    );
  } else if (next.dueNowCount === 0) {
    parts.push(profileSubCopy(locale, 'recap.noUpcomingScheduled'));
  }
  return parts.join(' · ');
}

export function WeeklyRecapView({
  recap,
  title,
  locale = 'en',
  onOpenConcept,
  onStartReview,
  reviewActionLabel,
  className,
}: WeeklyRecapViewProps) {
  const resolvedTitle = title ?? profileSubCopy(locale, 'recap.title');
  const resolvedReviewLabel = reviewActionLabel ?? profileSubCopy(locale, 'recap.startReview');
  const rootClassName = className ? `${styles.root} ${className}` : styles.root;
  const percentLabel = formatDelayedPercent(recap);
  const windowLabel = profileSubCopy(locale, 'recap.windowLabel', {
    start: formatProfileSubDate(locale, recap.windowStart),
    end: formatProfileSubDate(locale, recap.windowEnd),
    days: recap.windowDays,
  });

  const exclusionNotes: string[] = [];
  if (recap.excludedRemovedDocCount > 0) {
    exclusionNotes.push(
      profileSubCopy(
        locale,
        recap.excludedRemovedDocCount === 1
          ? 'recap.excludedRemovedOne'
          : 'recap.excludedRemovedOther',
        { count: recap.excludedRemovedDocCount },
      ),
    );
  }
  if (recap.excludedOutdatedRevisionCount > 0) {
    exclusionNotes.push(
      profileSubCopy(
        locale,
        recap.excludedOutdatedRevisionCount === 1
          ? 'recap.excludedOutdatedOne'
          : 'recap.excludedOutdatedOther',
        { count: recap.excludedOutdatedRevisionCount },
      ),
    );
  }
  if (recap.deduplicatedAttemptCount > 0 || recap.deduplicatedCardCount > 0) {
    const dupes = recap.deduplicatedAttemptCount + recap.deduplicatedCardCount;
    exclusionNotes.push(
      profileSubCopy(locale, dupes === 1 ? 'recap.dedupedOne' : 'recap.dedupedOther', {
        count: dupes,
      }),
    );
  }

  return (
    <section className={rootClassName} aria-label={resolvedTitle}>
      <header className={styles.header}>
        <div className={styles.headingGroup}>
          <h2 className={styles.title}>
            <NotebookText aria-hidden="true" />
            <span>{resolvedTitle}</span>
          </h2>
          <p className={styles.subtitle}>{windowLabel}</p>
        </div>
        <p className={styles.privacyBadge}>
          <ShieldCheck aria-hidden="true" />
          <span>{profileSubCopy(locale, 'recap.privacyNote')}</span>
        </p>
      </header>

      {recap.historyStatus === 'empty' ? (
        <p className={styles.emptyBlock}>{profileSubCopy(locale, 'recap.empty')}</p>
      ) : (
        <>
          {recap.historyStatus === 'insufficient' && (
            <p className={styles.notice} role="status">
              <Info aria-hidden="true" />
              <span>{profileSubCopy(locale, 'recap.insufficient')}</span>
            </p>
          )}
          {recap.historyStatus === 'short' && (
            <p className={styles.notice} role="status">
              <Info aria-hidden="true" />
              <span>
                {profileSubCopy(
                  locale,
                  recap.observedSpanDays === 1 ? 'recap.shortOne' : 'recap.shortOther',
                  { days: recap.observedSpanDays },
                )}
              </span>
            </p>
          )}

          <div className={styles.metricsGrid}>
            <div className={styles.metricCard}>
              <p className={styles.metricLabel}>
                {profileSubCopy(locale, 'recap.firstDelayedTitle')}
              </p>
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
                  ? profileSubCopy(
                      locale,
                      recap.firstDelayedTotal === 1
                        ? 'recap.firstDelayedOne'
                        : 'recap.firstDelayedOther',
                      {
                        correct: recap.firstDelayedCorrect,
                        total: recap.firstDelayedTotal,
                      },
                    )
                  : profileSubCopy(locale, 'recap.noDelayedAttempts')}
              </p>
            </div>

            <div className={styles.metricCard}>
              <p className={styles.metricLabel}>
                {profileSubCopy(locale, 'recap.immediateRetriesTitle')}
              </p>
              <p className={styles.metricValue}>{recap.immediateRetryCount}</p>
              <p className={styles.metricDetail}>
                {recap.immediateRetryCount > 0
                  ? profileSubCopy(locale, 'recap.immediateRetryDetail', {
                      correct: recap.immediateRetryCorrect,
                      total: recap.immediateRetryCount,
                    })
                  : profileSubCopy(locale, 'recap.separateFromDelayed')}
              </p>
            </div>

            <div className={styles.metricCard}>
              <p className={styles.metricLabel}>
                {profileSubCopy(locale, 'recap.totalDelayedTitle')}
              </p>
              <p className={styles.metricValue}>{recap.delayedAttemptCount}</p>
              <p className={styles.metricDetail}>
                {recap.delayedAttemptCount > 0
                  ? profileSubCopy(locale, 'recap.delayedAttemptDetail', {
                      correct: recap.delayedCorrectCount,
                      total: recap.delayedAttemptCount,
                    })
                  : profileSubCopy(locale, 'recap.noDelayedInWindow')}
              </p>
            </div>
          </div>

          <section
            className={styles.section}
            aria-label={profileSubCopy(locale, 'recap.missedConcepts')}
          >
            <div className={styles.sectionHeader}>
              <h3 className={styles.sectionTitle}>
                {profileSubCopy(locale, 'recap.missedConcepts')}
              </h3>
              <span className={styles.sectionCount}>{recap.missedConcepts.length}</span>
            </div>

            {recap.missedConcepts.length === 0 ? (
              <p className={styles.emptyBlock}>
                {profileSubCopy(locale, 'recap.noMissedAnswers', { days: recap.windowDays })}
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
                          <span className={styles.conceptMeta}>
                            {formatConceptMeta(concept, locale)}
                          </span>
                        </span>
                        <span className={styles.conceptAside}>
                          <span className={styles.missBadge}>
                            {formatMissSummary(concept, locale)}
                          </span>
                          <ChevronRight className={styles.chevron} aria-hidden="true" />
                        </span>
                      </button>
                    ) : (
                      <div className={styles.conceptRow}>
                        <div className={styles.conceptCopy}>
                          <span className={styles.conceptTitle}>{concept.label}</span>
                          <span className={styles.conceptMeta}>
                            {formatConceptMeta(concept, locale)}
                          </span>
                        </div>
                        <div className={styles.conceptAside}>
                          <span className={styles.missBadge}>
                            {formatMissSummary(concept, locale)}
                          </span>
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
            <span>{profileSubCopy(locale, 'recap.nextReview')}</span>
          </p>
          <p className={styles.nextReviewText}>{formatNextReviewText(recap, locale)}</p>
        </div>
        {onStartReview && recap.nextReview && (
          <button
            type="button"
            className={styles.reviewButton}
            onClick={onStartReview}
          >
            {resolvedReviewLabel}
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
