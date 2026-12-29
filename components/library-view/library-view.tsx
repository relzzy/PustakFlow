'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Clock,
  FileText,
  HardDrive,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { BookArt } from '@/components/artwork';
import type { Entry } from '@/lib/repository';
import {
  DEFAULT_LESSONS_PAGE_SIZE,
  DEFAULT_LIBRARY_PAGE_SIZE,
  formatEntryExcerpt,
  formatEntryProgress,
  formatLessonMeta,
  getEntryActivityLabel,
  getLibraryPaginationSlice,
  searchLibrary,
  type LibraryLessonSummary,
  type LibraryRemoveError,
  type LibraryScope,
} from '@/lib/library-view';
import styles from './library-view.module.css';
import { pageCopy } from '@/lib/interface-copy/page-copy';
import {
  formatLocalizedAddedDate,
  localizeLessonMeta,
  localizeLibraryProgressLabel,
  todayExtraCopy,
} from '@/lib/interface-copy/today-extra-copy';

export type LibraryProps = {
  /** Whether the host storage layer has finished initializing. */
  ready: boolean;
  /** Active storage scope: persistent device-only storage or session-temporary mode. */
  scope: LibraryScope;
  /** True when IndexedDB / browser storage is unavailable. */
  unavailable: boolean;
  /** True when browser storage quota is exceeded (QuotaExceededError). */
  storageFull?: boolean;
  /** Real library entries from IndexedDB (and/or temporary session entries). */
  entries: Entry[];
  /** Real saved lesson summaries; stale lessons whose docId is absent from entries are ignored. */
  lessons: LibraryLessonSummary[];
  /** Validated only against entries currently present; never substitutes created timestamp as last read. */
  lastOpenedId?: string;
  /** Entry IDs whose local file/blob is missing and needs recovery/re-import. */
  missingFileIds?: readonly string[];
  /** Entry ID currently being deleted by the host (keeps row pending until confirmed). */
  removingId?: string | null;
  /** Deletion failure reported by the host for inline retry and dismissal. */
  removeError?: LibraryRemoveError | null;
  /** Open a document in the reader. */
  onOpen: (docId: string) => void;
  /** Trigger the host import / add document flow. */
  onImport: () => void;
  /** Open a saved lesson in the reader. Receives the full lesson summary. */
  onOpenLesson: (lesson: LibraryLessonSummary) => void;
  /** Confirm removal of a document after two-step inline confirmation. */
  onRemove: (docId: string) => void;
  /** Optional dedicated recovery callback for entries missing local files; falls back to onImport. */
  onRecover?: (docId: string) => void;
  /** Optional callback to clear host-managed removeError state. */
  onDismissRemoveError?: () => void;
  /** Initial number of document entries rendered before "Show more". Defaults to 24. */
  initialPageSize?: number;
  /** Initial number of saved lessons rendered before "Show more". Defaults to 12. */
  initialLessonsPageSize?: number;
  /** Optional initial search query (useful for controlled tests or URL-backed search). */
  initialQuery?: string;
  /** Optional active UI locale (defaults to 'en' for SSR tests). */
  locale?: string;
};

function EntryProgressBlock({ entry, locale = 'en' }: { entry: Entry; locale?: string }) {
  const progress = formatEntryProgress(entry);
  if (!progress.showPercent || progress.percent === undefined) {
    return null;
  }
  return (
    <div
      className={styles.progressWrap}
      aria-label={pageCopy('library.percentRead', locale, { pct: progress.percent })}
    >
      <div className={styles.progressTrack} aria-hidden="true">
        <div className={styles.progressFill} style={{ width: `${progress.percent}%` }} />
      </div>
      <span className={styles.progressPct}>{progress.percent}%</span>
    </div>
  );
}

function LibraryHeader({
  showAddButton,
  onImport,
  headingId,
  locale = 'en',
}: {
  showAddButton: boolean;
  onImport: () => void;
  headingId: string;
  locale?: string;
}) {
  return (
    <div className={styles.pageTop}>
      <div className={styles.heading}>
        <h1 id={headingId} className={styles.titleRow}>
          <svg
            aria-hidden="true"
            className={styles.titleRibbon}
            viewBox="0 0 22 32"
            width="20"
            height="28"
          >
            <path d="M0 4Q0 1 4 1H21V27L13 22 5 27V5H0Z" fill="currentColor" />
            <path d="M0 5Q0 1 3 1T6 5" fill="var(--ink)" opacity=".42" />
          </svg>
          {pageCopy('common.library', locale)}
        </h1>
        <p className={styles.subtitle}>{pageCopy('library.quietLessonsSubtitle', locale)}</p>
      </div>
      {showAddButton && (
        <div className={styles.headerActions}>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={onImport}>
            <Plus size={18} aria-hidden="true" />
            {pageCopy('library.addDocument', locale)}
          </button>
        </div>
      )}
    </div>
  );
}

function PrivacyNotices({
  scope,
  unavailable,
  storageFull,
  locale = 'en',
}: {
  scope: LibraryScope;
  unavailable: boolean;
  storageFull: boolean;
  locale?: string;
}) {
  if (!unavailable && !storageFull && scope !== 'temporary') {
    return null;
  }

  return (
    <div className={styles.notices}>
      {unavailable && (
        <div className={`${styles.banner} ${styles.bannerAlert}`} role="alert">
          <div className={styles.bannerContent}>
            <AlertTriangle className={styles.bannerIcon} size={18} aria-hidden="true" />
            <p className={styles.bannerText}>
              <strong>{pageCopy('library.storageUnavailableTitle', locale)}</strong>{' '}
              {pageCopy('library.storageUnavailableBody', locale)}
            </p>
          </div>
        </div>
      )}
      {storageFull && (
        <div className={`${styles.banner} ${styles.bannerAlert}`} role="alert">
          <div className={styles.bannerContent}>
            <HardDrive className={styles.bannerIcon} size={18} aria-hidden="true" />
            <p className={styles.bannerText}>
              <strong>{pageCopy('library.storageFullTitle', locale)}</strong>{' '}
              {pageCopy('library.storageFullBody', locale)}
            </p>
          </div>
        </div>
      )}
      {scope === 'temporary' && (
        <div className={`${styles.banner} ${styles.bannerTemp}`} role="status">
          <div className={styles.bannerContent}>
            <Clock className={styles.bannerIcon} size={18} aria-hidden="true" />
            <p className={styles.bannerText}>
              <strong>{pageCopy('library.tempModeTitle', locale)}</strong>{' '}
              {pageCopy('library.tempModeBody', locale)}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function PrivacyFooter() {
  return null;
}

export function LibraryView({
  ready,
  scope,
  unavailable,
  storageFull = false,
  entries,
  lessons,
  lastOpenedId,
  missingFileIds,
  removingId = null,
  removeError = null,
  onOpen,
  onImport,
  onOpenLesson,
  onRemove,
  onRecover,
  onDismissRemoveError,
  initialPageSize = DEFAULT_LIBRARY_PAGE_SIZE,
  initialLessonsPageSize = DEFAULT_LESSONS_PAGE_SIZE,
  initialQuery = '',
  locale = 'en',
}: LibraryProps) {
  const headingId = useId();
  const searchInputId = useId();
  const docsHeadingId = useId();
  const lessonsHeadingId = useId();

  const [query, setQuery] = useState(initialQuery);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [dismissedError, setDismissedError] = useState<LibraryRemoveError | null>(null);
  const [visibleDocCount, setVisibleDocCount] = useState(Math.max(1, initialPageSize));
  const [visibleLessonCount, setVisibleLessonCount] = useState(
    Math.max(1, initialLessonsPageSize),
  );

  const removeButtonRefs = useRef(new Map<string, HTMLButtonElement | null>());
  const cancelButtonRefs = useRef(new Map<string, HTMLButtonElement | null>());
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const result = useMemo(
    () => searchLibrary(entries, lessons, query, { lastOpenedId, missingFileIds }),
    [entries, lessons, query, lastOpenedId, missingFileIds],
  );

  const docSlice = useMemo(
    () => getLibraryPaginationSlice(result.entries, visibleDocCount),
    [result.entries, visibleDocCount],
  );

  const lessonSlice = useMemo(
    () => getLibraryPaginationSlice(result.lessons, visibleLessonCount),
    [result.lessons, visibleLessonCount],
  );

  const activeRemoveError =
    removeError && removeError !== dismissedError ? removeError : null;

  const isVisibleDocError = Boolean(
    activeRemoveError && docSlice.visible.some((entry) => entry.id === activeRemoveError.docId),
  );

  useEffect(() => {
    if (!confirmingId) return;
    cancelButtonRefs.current.get(confirmingId)?.focus();
  }, [confirmingId]);

  const effectiveConfirmingId =
    confirmingId && entries.some((entry) => entry.id === confirmingId) ? confirmingId : null;

  function handleDismissError() {
    if (activeRemoveError) setDismissedError(activeRemoveError);
    onDismissRemoveError?.();
  }

  function handleRequestRemove(docId: string) {
    setConfirmingId(docId);
  }

  function handleCancelRemove(docId: string) {
    setConfirmingId(null);
    removeButtonRefs.current.get(docId)?.focus();
  }

  function handleConfirmRemove(docId: string) {
    setConfirmingId((current) => (current === docId ? null : current));
    onRemove(docId);
  }

  function handleClearSearch() {
    setQuery('');
    setVisibleDocCount(Math.max(1, initialPageSize));
    setVisibleLessonCount(Math.max(1, initialLessonsPageSize));
    searchInputRef.current?.focus();
  }

  function handleRecover(docId: string) {
    if (onRecover) onRecover(docId);
    else onImport();
  }

  if (!ready) {
    return (
      <section className={styles.root} aria-labelledby={headingId} aria-busy="true">
        <LibraryHeader showAddButton={false} onImport={onImport} headingId={headingId} locale={locale} />
        <PrivacyNotices scope={scope} unavailable={unavailable} storageFull={storageFull} locale={locale} />
        <div className={styles.loadingCard} role="status" aria-live="polite">
          <span className={styles.loadingPulse} aria-hidden="true" />
          <p>{pageCopy('library.opening', locale)}</p>
        </div>
        <PrivacyFooter />
      </section>
    );
  }

  if (result.state === 'empty') {
    return (
      <section className={styles.root} aria-labelledby={headingId}>
        <LibraryHeader showAddButton={false} onImport={onImport} headingId={headingId} locale={locale} />
        <PrivacyNotices scope={scope} unavailable={unavailable} storageFull={storageFull} locale={locale} />
        <div className={styles.invitation}>
          <span className={styles.invitationRibbon} aria-hidden="true" />
          <BookArt />
          <div className={styles.invitationCopy}>
            <h2>{pageCopy('library.emptyHeading', locale)}</h2>
            <p>
              {unavailable
                ? pageCopy('library.emptyUnavailSub', locale)
                : scope === 'temporary'
                  ? pageCopy('library.emptyTempSub', locale)
                  : pageCopy('library.emptySub', locale)}
            </p>
            <div className={styles.invitationActions}>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                onClick={onImport}
              >
                <Plus size={18} aria-hidden="true" />
                {pageCopy('library.addDocument', locale)}
              </button>
            </div>
          </div>
        </div>
        <PrivacyFooter />
      </section>
    );
  }

  const showResumeCard = Boolean(result.lastOpenedEntry && !result.normalizedQuery);
  const resumeEntry = result.lastOpenedEntry;
  const resumeProgress = resumeEntry ? formatEntryProgress(resumeEntry) : null;
  const resumeMissing = resumeEntry ? result.missingFileSet.has(resumeEntry.id) : false;

  const trimmedQuery = query.trim();
  const docCountLabel = (n: number) =>
    pageCopy(n === 1 ? 'library.docCountOne' : 'library.docCount', locale, { count: n });
  const savedLessonCountLabel = (n: number) =>
    pageCopy(n === 1 ? 'library.savedLessonCountOne' : 'library.savedLessonCount', locale, { count: n });
  const statusSummary = result.normalizedQuery
    ? docCountLabel(result.entries.length) +
      (result.lessons.length > 0 ? `, ${savedLessonCountLabel(result.lessons.length)}` : '') +
      ` ${pageCopy('library.matchingQuery', locale, { query: trimmedQuery })}`
    : docCountLabel(result.totalEntries) +
      (result.totalValidLessons > 0 ? ` · ${savedLessonCountLabel(result.totalValidLessons)}` : '');

  return (
    <section className={styles.root} aria-labelledby={headingId}>
      <LibraryHeader showAddButton onImport={onImport} headingId={headingId} locale={locale} />
      <PrivacyNotices scope={scope} unavailable={unavailable} storageFull={storageFull} locale={locale} />

      {activeRemoveError && !isVisibleDocError && (
        <div className={`${styles.banner} ${styles.bannerAlert}`} role="alert">
          <div className={styles.bannerContent}>
            <AlertTriangle className={styles.bannerIcon} size={18} aria-hidden="true" />
            <p className={styles.bannerText}>
              <strong>{pageCopy('library.couldNotRemove', locale)}</strong> {activeRemoveError.message}
            </p>
          </div>
          <div className={styles.inlineStripActions}>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnOutline}`}
              disabled={removingId === activeRemoveError.docId}
              onClick={() => handleConfirmRemove(activeRemoveError.docId)}
            >
              {pageCopy('common.retry', locale)}
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnQuiet}`}
              onClick={handleDismissError}
            >
              {pageCopy('common.dismiss', locale)}
            </button>
          </div>
        </div>
      )}

      {showResumeCard && resumeEntry && resumeProgress && (
        <article
          className={`${styles.resumeCard} ${resumeMissing ? styles.resumeCardMissing : ''}`}
          aria-label={`${pageCopy('today.continueReading', locale)} ${resumeEntry.title}`}
        >
          <div className={styles.resumeTop}>
            <div className={styles.resumeBody}>
              <span className={styles.eyebrow}>
                <BookOpen size={15} aria-hidden="true" />
                {pageCopy('library.lastOpened', locale)}
                {resumeEntry.temporary && (
                  <span className={`${styles.badge} ${styles.badgeTemp}`}>
                    {pageCopy('common.temporary', locale)}
                  </span>
                )}
                {resumeMissing && (
                  <span className={`${styles.badge} ${styles.badgeClay}`}>
                    {pageCopy('library.missingFile', locale)}
                  </span>
                )}
              </span>
              <h2 className={styles.resumeTitle} dir="auto">
                {resumeEntry.title}
              </h2>
              <div className={styles.metaRow}>
                <span className={styles.badge}>
                  {resumeEntry.kind === 'Notes'
                    ? todayExtraCopy('lib.notesLabel', locale)
                    : resumeEntry.kind}
                </span>
                <span>{localizeLibraryProgressLabel(resumeEntry.kind, resumeProgress, locale)}</span>
              </div>
              <EntryProgressBlock entry={resumeEntry} locale={locale} />
            </div>
            <div className={styles.resumeActions}>
              {resumeMissing ? (
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => handleRecover(resumeEntry.id)}
                >
                  <RefreshCw size={17} aria-hidden="true" />
                  {pageCopy('library.recoverFile', locale)}
                </button>
              ) : (
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  disabled={removingId === resumeEntry.id}
                  onClick={() => onOpen(resumeEntry.id)}
                >
                  {pageCopy('library.resumeReading', locale)}
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </article>
      )}

      <div className={styles.toolbar}>
        <div className={styles.searchWrap}>
          <Search className={styles.searchIcon} size={18} aria-hidden="true" />
          <label className={styles.srOnly} htmlFor={searchInputId}>
            {pageCopy('library.searchAllLabel', locale)}
          </label>
          <input
            ref={searchInputRef}
            id={searchInputId}
            type="search"
            className={styles.searchInput}
            dir="auto"
            value={query}
            placeholder={pageCopy('library.searchAll', locale)}
            onChange={(event) => {
              setQuery(event.target.value);
              setVisibleDocCount(Math.max(1, initialPageSize));
              setVisibleLessonCount(Math.max(1, initialLessonsPageSize));
            }}
          />
          {query && (
            <button
              type="button"
              className={styles.clearBtn}
              aria-label={pageCopy('common.clearSearch', locale)}
              onClick={handleClearSearch}
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
        <p className={styles.resultStatus} role="status" aria-live="polite">
          {statusSummary}
        </p>
      </div>

      {result.state === 'filtered-empty' ? (
        <div className={styles.filteredEmpty} role="status">
          <h2>{pageCopy('library.noMatchingAll', locale)}</h2>
          <p>{pageCopy('library.noMatchingBody', locale, { query: trimmedQuery })}</p>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnOutline}`}
            onClick={handleClearSearch}
          >
            {pageCopy('common.clearSearch', locale)}
          </button>
        </div>
      ) : (
        <>
          {result.entries.length > 0 && (
            <div className={styles.section} role="region" aria-labelledby={docsHeadingId}>
              <div className={styles.sectionHeader}>
                <h2 id={docsHeadingId} className={styles.sectionTitle}>
                  {pageCopy('library.documents', locale)}
                </h2>
                <span className={styles.sectionCount}>
                  {result.normalizedQuery
                    ? pageCopy('library.ofTotal', locale, {
                        count: result.entries.length,
                        total: result.totalEntries,
                      })
                    : `${result.totalEntries}`}
                </span>
              </div>

              <ul className={styles.entryList}>
                {docSlice.visible.map((entry) => {
                  const isLastOpened = entry.id === result.validLastOpenedId;
                  const isMissing = result.missingFileSet.has(entry.id);
                  const isRemoving = removingId === entry.id;
                  const isConfirming = effectiveConfirmingId === entry.id;
                  const rowError =
                    activeRemoveError?.docId === entry.id ? activeRemoveError : null;
                  const progress = formatEntryProgress(entry);
                  const excerpt = formatEntryExcerpt(entry.excerpt);
                  const activity = isLastOpened
                    ? pageCopy('library.lastOpened', locale)
                    : typeof entry.created === 'number' &&
                        Number.isFinite(entry.created) &&
                        entry.created > 0
                      ? locale === 'en'
                        ? getEntryActivityLabel(entry, isLastOpened)
                        : formatLocalizedAddedDate(entry.created, locale)
                      : todayExtraCopy('lib.notOpenedYet', locale);
                  const docLessons = result.lessonsByDoc.get(entry.id) ?? [];
                  const confirmGroupId = `confirm-remove-${entry.id}`;

                  return (
                    <li
                      key={entry.id}
                      className={`${styles.entryCard} ${isMissing ? styles.entryCardMissing : ''} ${isRemoving ? styles.entryCardRemoving : ''}`}
                      aria-busy={isRemoving || undefined}
                    >
                      <div className={styles.entryRow}>
                        <button
                          type="button"
                          className={styles.entryMainBtn}
                          disabled={isRemoving}
                          aria-label={`${todayExtraCopy('lib.openDocAria', locale, { title: entry.title })}${isLastOpened ? todayExtraCopy('lib.lastOpenedSuffix', locale) : ''}${isMissing ? todayExtraCopy('lib.missingFileSuffix', locale) : ''}`}
                          onClick={() => onOpen(entry.id)}
                        >
                          <span
                            className={`${styles.entryIconWrap} ${isMissing ? styles.entryIconMissing : ''}`}
                            aria-hidden="true"
                          >
                            {isMissing ? <AlertTriangle size={20} /> : <FileText size={20} />}
                          </span>
                          <span className={styles.entryContent}>
                            <span className={styles.entryTitle} dir="auto">
                              {entry.title}
                            </span>
                            <span className={styles.metaRow}>
                              <span className={styles.badge}>
                                {entry.kind === 'Notes'
                                  ? todayExtraCopy('lib.notesLabel', locale)
                                  : entry.kind}
                              </span>
                              {entry.temporary && (
                                <span className={`${styles.badge} ${styles.badgeTemp}`}>
                                  {pageCopy('common.temporary', locale)}
                                </span>
                              )}
                              {isMissing && (
                                <span className={`${styles.badge} ${styles.badgeClay}`}>
                                  {pageCopy('library.missingFile', locale)}
                                </span>
                              )}
                              <span>{localizeLibraryProgressLabel(entry.kind, progress, locale)}</span>
                              <span aria-hidden="true">·</span>
                              <span>{activity}</span>
                              {docLessons.length > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {pageCopy(
                                      docLessons.length === 1
                                        ? 'library.lessonCountShortOne'
                                        : 'library.lessonCountShort',
                                      locale,
                                      { count: docLessons.length },
                                    )}
                                  </span>
                                </>
                              )}
                            </span>
                            <EntryProgressBlock entry={entry} locale={locale} />
                            {excerpt && (
                              <span className={styles.excerpt} dir="auto">
                                {excerpt}
                              </span>
                            )}
                          </span>
                        </button>

                        <div className={styles.entryActions}>
                          <button
                            ref={(node) => {
                              removeButtonRefs.current.set(entry.id, node);
                            }}
                            type="button"
                            className={`${styles.btn} ${styles.btnDangerGhost}`}
                            aria-label={`${pageCopy('common.remove', locale)} ${entry.title}`}
                            aria-expanded={isConfirming && !isRemoving && !rowError}
                            aria-controls={
                              isConfirming && !isRemoving && !rowError ? confirmGroupId : undefined
                            }
                            disabled={isRemoving}
                            onClick={() => handleRequestRemove(entry.id)}
                          >
                            <Trash2 size={17} aria-hidden="true" />
                            {isRemoving ? pageCopy('common.removing', locale) : pageCopy('common.remove', locale)}
                          </button>
                        </div>
                      </div>

                      {isMissing && (
                        <div className={`${styles.inlineStrip} ${styles.inlineStripMissing}`}>
                          <p className={styles.inlineStripCopy}>
                            <AlertTriangle size={17} aria-hidden="true" />
                            <span>{pageCopy('library.missingFileBody', locale)}</span>
                          </p>
                          <div className={styles.inlineStripActions}>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnOutline}`}
                              disabled={isRemoving}
                              onClick={() => handleRecover(entry.id)}
                            >
                              <RefreshCw size={16} aria-hidden="true" />
                              {pageCopy('library.recoverFile', locale)}
                            </button>
                          </div>
                        </div>
                      )}

                      {isConfirming && !isRemoving && !rowError && (
                        <div
                          id={confirmGroupId}
                          className={`${styles.inlineStrip} ${styles.inlineStripConfirm}`}
                          role="group"
                          aria-label={pageCopy('library.confirmRemove', locale)}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') {
                              event.stopPropagation();
                              handleCancelRemove(entry.id);
                            }
                          }}
                        >
                          <p className={styles.inlineStripCopy}>
                            <AlertTriangle size={17} aria-hidden="true" />
                            <span>
                              {pageCopy('library.confirmRemoveRow', locale, { title: entry.title })}
                            </span>
                          </p>
                          <div className={styles.inlineStripActions}>
                            <button
                              ref={(node) => {
                                cancelButtonRefs.current.set(entry.id, node);
                              }}
                              type="button"
                              className={`${styles.btn} ${styles.btnQuiet}`}
                              onClick={() => handleCancelRemove(entry.id)}
                            >
                              {pageCopy('common.cancel', locale)}
                            </button>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnDanger}`}
                              onClick={() => handleConfirmRemove(entry.id)}
                            >
                              {pageCopy('library.confirmRemove', locale)}
                            </button>
                          </div>
                        </div>
                      )}

                      {isRemoving && (
                        <div className={styles.inlineStrip} role="status" aria-live="polite">
                          <p className={styles.inlineStripCopy}>
                            <span>{pageCopy('common.removing', locale)}</span>
                          </p>
                        </div>
                      )}

                      {rowError && (
                        <div
                          className={`${styles.inlineStrip} ${styles.inlineStripError}`}
                          role="alert"
                        >
                          <p className={styles.inlineStripCopy}>
                            <AlertTriangle size={17} aria-hidden="true" />
                            <span>
                              <strong>{pageCopy('library.removeFailed', locale)}</strong>{' '}
                              {rowError.message}
                            </span>
                          </p>
                          <div className={styles.inlineStripActions}>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnOutline}`}
                              disabled={isRemoving}
                              onClick={() => handleConfirmRemove(entry.id)}
                            >
                              {pageCopy('common.retry', locale)}
                            </button>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnQuiet}`}
                              disabled={isRemoving}
                              onClick={handleDismissError}
                            >
                              {pageCopy('common.dismiss', locale)}
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>

              {docSlice.hasMore && (
                <div className={styles.loadMoreRow}>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnOutline}`}
                    onClick={() =>
                      setVisibleDocCount((count) => count + Math.max(1, initialPageSize))
                    }
                  >
                    {pageCopy('library.showMoreDocs', locale, { count: docSlice.remaining })}
                  </button>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnQuiet}`}
                    onClick={() => setVisibleDocCount(result.entries.length)}
                  >
                    {pageCopy('library.showAll', locale, { count: result.entries.length })}
                  </button>
                </div>
              )}
            </div>
          )}

          {(result.lessons.length > 0 || !result.normalizedQuery) && (
            <div className={styles.section} role="region" aria-labelledby={lessonsHeadingId}>
              <div className={styles.sectionHeader}>
                <h2 id={lessonsHeadingId} className={styles.sectionTitle}>
                  {pageCopy('library.savedLessons', locale)}
                </h2>
                {result.totalValidLessons > 0 && (
                  <span className={styles.sectionCount}>
                    {result.normalizedQuery
                      ? pageCopy('library.ofTotal', locale, {
                          count: result.lessons.length,
                          total: result.totalValidLessons,
                        })
                      : `${result.totalValidLessons}`}
                  </span>
                )}
              </div>

              {lessonSlice.visible.length > 0 ? (
                <>
                  <ul className={styles.lessonList}>
                    {lessonSlice.visible.map((lesson) => {
                      const parent = result.entryById.get(lesson.docId);
                      const meta = locale === 'en' ? formatLessonMeta(lesson) : localizeLessonMeta(lesson, locale);
                      return (
                        <li key={lesson.id} className={styles.lessonCard}>
                          <button
                            type="button"
                            className={styles.lessonMainBtn}
                            aria-label={`${pageCopy('library.openLesson', locale)} ${lesson.title}${parent ? ` · ${parent.title}` : ''}`}
                            onClick={() => onOpenLesson(lesson)}
                          >
                            <span className={styles.lessonBody}>
                              <span className={styles.lessonTitle} dir="auto">
                                {lesson.title}
                              </span>
                              {parent && (
                                <span className={styles.lessonParent} dir="auto">
                                  {parent.title}
                                </span>
                              )}
                              {meta && <span className={styles.lessonMeta}>{meta}</span>}
                            </span>
                            <span className={styles.lessonActionLabel} aria-hidden="true">
                              <Sparkles size={16} />
                              {pageCopy('library.openLesson', locale)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>

                  {lessonSlice.hasMore && (
                    <div className={styles.loadMoreRow}>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnOutline}`}
                        onClick={() =>
                          setVisibleLessonCount(
                            (count) => count + Math.max(1, initialLessonsPageSize),
                          )
                        }
                      >
                        {pageCopy('library.showMoreLessons', locale, { count: lessonSlice.remaining })}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <p className={styles.emptyLessonsNote}>
                  {pageCopy('library.emptyLessonsNote', locale)}
                </p>
              )}
            </div>
          )}
        </>
      )}

      <PrivacyFooter />
    </section>
  );
}
