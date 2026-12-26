'use client';

import type { ConceptMastery, Entry } from '@/lib/repository';
import type { StudyBlock } from '@/lib/study-plan';
import { deriveTodayView } from '@/lib/today';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Coffee,
  Compass,
  FileText,
  NotebookText,
  Plus,
  Sparkles,
  Target,
  Upload,
  UserCheck,
  UserRound,
} from 'lucide-react';
import styles from './today-view.module.css';

export type TodayProps = {
  ready: boolean;
  guest: boolean;
  unavailable: boolean;
  entries: Entry[];
  mastery: ConceptMastery[];
  blocks: StudyBlock[];
  lastOpenedId?: string;
  onImport: () => void;
  onResume: (docId: string) => void;
  onPlan: () => void;
  onTutorial: () => void;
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

export function TodayView({
  ready,
  guest,
  unavailable,
  entries,
  mastery,
  blocks,
  lastOpenedId,
  onImport,
  onResume,
  onPlan,
  onTutorial,
}: TodayProps) {
  if (!ready) {
    return (
      <section className={styles.root} aria-busy="true" aria-label="Today">
        <header className={styles.header}>
          <div className={styles.headingGroup}>
            <h1 className={styles.title}>
              <BookmarkGlyph />
              Today
            </h1>
            <p className={styles.loadingStatus} role="status">
              Opening your reading desk…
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

  const sessionNote = guest
    ? 'Guest session · Stored only in this browser'
    : 'Signed in · Stored locally in this browser';

  return (
    <section className={styles.root} aria-label="Today">
      <header className={styles.header}>
        <div className={styles.headingGroup}>
          <h1 className={styles.title}>
            <BookmarkGlyph />
            Today
          </h1>
          <p className={styles.subtitle}>
            Your current reading, scheduled blocks, and real quiz priorities.
          </p>
        </div>
        <div className={styles.headerActions}>
          {view.hasBooks && (
            <button type="button" className={styles.outlineButton} onClick={onImport}>
              <Plus size={18} aria-hidden="true" />
              Import reading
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
            {view.documentCount} {view.documentCount === 1 ? 'document' : 'documents'} in library
          </span>
        )}
      </div>

      {unavailable && (
        <div className={styles.alertBanner} role="alert">
          <AlertTriangle size={18} aria-hidden="true" />
          <span>
            Browser storage is unavailable right now. Changes cannot be saved permanently in this
            browser.
          </span>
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
                {currentReading.statusLabel}
              </span>
              <span className={styles.meta}>{currentReading.metaLabel}</span>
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

          {currentReading.progress && (
            <div className={styles.progressWrap}>
              <div className={styles.progressMeta}>
                <span>{currentReading.progress.label}</span>
                <strong>{currentReading.progress.percent}% through pages</strong>
              </div>
              <div
                className={styles.progressTrack}
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={currentReading.progress.percent}
                aria-label={`${currentReading.progress.label} (${currentReading.progress.percent}%)`}
              >
                <div
                  className={styles.progressFill}
                  style={{ width: `${currentReading.progress.percent}%` }}
                />
              </div>
            </div>
          )}

          <div className={styles.heroActions}>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={() => onResume(currentReading.entry.id)}
            >
              {currentReading.actionLabel}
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
              Ready when you are
            </span>
            <h2 id="today-empty-heading" className={styles.heroTitle}>
              Import something to start reading
            </h2>
            <p className={styles.emptyLead}>
              Add a PDF, a UTF-8 TXT file, or pasted study notes. Everything stays in this browser
              until you ask to explain, translate, or parse a passage.
            </p>
          </div>
          <div className={styles.heroActions}>
            <button type="button" className={styles.primaryButton} onClick={onImport}>
              <Upload size={18} aria-hidden="true" />
              Import reading
            </button>
          </div>
        </section>
      )}

      <div className={styles.grid}>
        <section className={styles.card} aria-labelledby="today-plan-heading">
          <div className={styles.cardHeader}>
            <div className={styles.cardTitleGroup}>
              <h2 id="today-plan-heading" className={styles.cardTitle}>
                <CalendarDays size={19} aria-hidden="true" />
                Study plan
              </h2>
              <p className={styles.cardMeta}>
                {plan.totalCount === 0
                  ? 'No study blocks scheduled yet.'
                  : `${plan.studyBlockCount} study ${plan.studyBlockCount === 1 ? 'block' : 'blocks'}${
                      plan.breakBlockCount > 0
                        ? ` · ${plan.breakBlockCount} ${plan.breakBlockCount === 1 ? 'break' : 'breaks'}`
                        : ''
                    }`}
              </p>
            </div>
            {plan.totalCount > 0 && (
              <button type="button" className={styles.quietButton} onClick={onPlan}>
                View full plan
              </button>
            )}
          </div>

          {plan.totalCount === 0 ? (
            <div className={styles.cardEmpty}>
              <p>
                {view.hasBooks
                  ? 'Build a schedule from your imported reading and quiz history.'
                  : 'Once you add a document, build a schedule around your target exam date.'}
              </p>
              <button type="button" className={styles.outlineButton} onClick={onPlan}>
                <CalendarDays size={17} aria-hidden="true" />
                {view.hasBooks ? 'Build study plan' : 'Open study plan'}
              </button>
            </div>
          ) : (
            <>
              <ol className={styles.list}>
                {plan.visibleBlocks.map(({ block, hasValidDoc, displayMinutes, isBreak, isPriority }) => (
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
                          {block.label}
                        </span>
                        {displayMinutes !== null && (
                          <span className={styles.chip}>{displayMinutes} min</span>
                        )}
                        {isPriority && <span className={`${styles.chip} ${styles.chipClay}`}>Priority</span>}
                      </div>
                      {block.detail && (
                        <p className={styles.blockDetail} dir="auto">
                          {block.detail}
                        </p>
                      )}
                    </div>
                    {!isBreak && hasValidDoc && block.docId && (
                      <button
                        type="button"
                        className={`${styles.quietButton} ${styles.rowAction}`}
                        aria-label={`Open ${block.label}`}
                        onClick={() => onResume(block.docId!)}
                      >
                        Open
                      </button>
                    )}
                  </li>
                ))}
              </ol>
              {plan.hiddenCount > 0 && (
                <p className={styles.overflowNote}>
                  Showing {plan.visibleBlocks.length} of {plan.totalCount} scheduled blocks in
                  order.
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
                Weak concepts
              </h2>
              <p className={styles.cardMeta}>
                {weakConcepts.state === 'has-weak'
                  ? `From real quiz counts below 60% accuracy (${weakConcepts.totalQuizAnswers} quiz ${
                      weakConcepts.totalQuizAnswers === 1 ? 'answer' : 'answers'
                    }).`
                  : 'Derived strictly from real quiz answers for current books.'}
              </p>
            </div>
          </div>

          {weakConcepts.state === 'no-books' && (
            <div className={styles.cardEmpty}>
              <p>Import a document and take a quiz to see concepts that need extra revision.</p>
            </div>
          )}

          {weakConcepts.state === 'no-attempts' && (
            <div className={styles.cardEmpty}>
              <p>
                No quiz answers recorded for your current documents yet. Missed concepts will appear
                here with exact counts after your first quiz.
              </p>
            </div>
          )}

          {weakConcepts.state === 'none-weak' && (
            <div className={styles.cardEmpty}>
              <p>
                No weak concepts right now across {weakConcepts.totalQuizAnswers} quiz{' '}
                {weakConcepts.totalQuizAnswers === 1 ? 'answer' : 'answers'} in{' '}
                {weakConcepts.attemptedConceptCount}{' '}
                {weakConcepts.attemptedConceptCount === 1 ? 'concept' : 'concepts'}.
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
                            Adaptive note
                          </span>
                        )}
                      </div>
                      <p className={styles.weakReason}>{item.reason}</p>
                      <p className={styles.weakDoc} dir="auto">
                        {item.docTitle}
                      </p>
                    </div>
                    <button
                      type="button"
                      className={`${styles.quietButton} ${styles.rowAction}`}
                      aria-label={`Revise ${item.concept} in ${item.docTitle}`}
                      onClick={() => onResume(item.docId)}
                    >
                      Revise
                    </button>
                  </li>
                ))}
              </ul>
              {weakConcepts.hiddenCount > 0 && (
                <p className={styles.overflowNote}>
                  Plus {weakConcepts.hiddenCount} more weak{' '}
                  {weakConcepts.hiddenCount === 1 ? 'concept' : 'concepts'} from quiz history.
                </p>
              )}
            </>
          )}
        </section>
      </div>

      <aside className={styles.tutorialCard} aria-label="Optional quick tour">
        <div className={styles.tutorialCopy}>
          <Compass size={20} aria-hidden="true" />
          <div>
            <h3>{view.hasBooks ? 'Want a refresher?' : 'New to PustakFlow?'}</h3>
            <p>
              Optional quick tour of reading modes, visual lessons, source-grounded quizzes, and
              study planning.
            </p>
          </div>
        </div>
        <button type="button" className={styles.outlineButton} onClick={onTutorial}>
          {view.hasBooks ? 'Quick tour' : 'Take a quick tour'}
        </button>
      </aside>
    </section>
  );
}
