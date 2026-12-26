'use client';

import { useId, useMemo, useState } from 'react';
import { BookOpen, Check, Filter, Search, Sparkles, Users, X } from 'lucide-react';
import type { LearningPath } from '@/lib/learning-paths';
import {
  rankRooms,
  type EligibleRoomSummary,
  type InterestIntent,
  type RankedRoom,
  type RoomFilters,
} from '@/lib/room-directory';
import styles from './room-directory.module.css';

export type RoomDirectoryProps = {
  rooms: readonly EligibleRoomSummary[];
  paths: readonly LearningPath[];
  filters?: RoomFilters;
  onFiltersChange?: (filters: RoomFilters) => void;
  selectedRoomId?: string | null;
  onSelectRoom: (roomId: string) => void;
  onInterest: (intent: InterestIntent) => void;
  localLibraryHref?: string;
};

const LANGUAGE_OPTIONS = [
  'English',
  'Kannada',
  'Hindi',
  'Tamil',
  'Telugu',
  'Malayalam',
  'Marathi',
  'Bengali',
  'Gujarati',
  'Urdu',
  'Sanskrit',
];

const STREAM_OPTIONS = [
  'Science',
  'Commerce',
  'Humanities',
  'Engineering',
  'Medical',
  'Law',
  'Management',
  'Design',
  'Vocational',
];

function uniqueReasonLabels(match: RankedRoom): string[] {
  const labels = match.reasons.map((reason) => reason.label);
  return [...new Set(labels)].slice(0, 6);
}

function RoomCard({
  match,
  selected,
  onSelectRoom,
  onInterest,
}: {
  match: RankedRoom;
  selected: boolean;
  onSelectRoom: (roomId: string) => void;
  onInterest: (intent: InterestIntent) => void;
}) {
  const { room } = match;
  const reasonLabels = uniqueReasonLabels(match);
  const quiet = match.quiet;

  return (
    <li className={styles.card} data-selected={selected ? 'true' : undefined}>
      <div className={styles.cardHead}>
        <div className={styles.cardTitleWrap}>
          <h4 className={styles.cardTitle}>{room.title}</h4>
          {room.subject && <p className={styles.cardSubject}>{room.subject}</p>}
        </div>
        <div className={styles.badges}>
          {selected && (
            <span className={styles.badge} data-tone="primary">
              <Check aria-hidden="true" />
              Selected
            </span>
          )}
          {quiet && (
            <span className={styles.badge} data-tone="clay">
              Quiet topic
            </span>
          )}
          {room.inviteRequired || room.accessState === 'invite-required' ? (
            <span className={styles.badge}>Invite required</span>
          ) : null}
        </div>
      </div>

      {room.topicSummary && <p className={styles.cardSummary}>{room.topicSummary}</p>}

      {reasonLabels.length > 0 && (
        <ul className={styles.reasons} aria-label="Why this room matches">
          {reasonLabels.map((label) => (
            <li key={label} className={styles.reason}>
              <Sparkles aria-hidden="true" />
              {label}
            </li>
          ))}
        </ul>
      )}

      {match.matchedThreads.length > 0 && (
        <div className={styles.threads}>
          <p className={styles.threadsLabel}>Matching threads</p>
          <ul className={styles.threadList}>
            {match.matchedThreads.slice(0, 4).map((thread) => (
              <li key={thread.thread.threadId} className={styles.thread}>
                <span>{thread.thread.title}</span>
                {thread.thread.chapter && (
                  <span className={styles.threadChapter}>{thread.thread.chapter}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={styles.cardMeta}>
        {room.eligibilityLabel && <span>{room.eligibilityLabel}</span>}
        {typeof room.memberCount === 'number' && (
          <span className={styles.memberCount}>
            <Users aria-hidden="true" />
            {room.memberCount}
          </span>
        )}
      </div>

      <div className={styles.cardActions}>
        <button
          type="button"
          className={styles.primaryButton}
          onClick={() => onSelectRoom(room.roomId)}
          aria-pressed={selected}
        >
          {selected ? 'Selected room' : 'Select room'}
        </button>
        {quiet && (
          <button
            type="button"
            className={styles.quietButton}
            onClick={() =>
              onInterest({
                topicKey: `room:${room.roomId}`,
                label: room.title,
                pathIndex: match.matchedPathIndexes[0] ?? 0,
                reason: 'Quiet topic — register interest for a future room.',
              })
            }
          >
            Register interest
          </button>
        )}
      </div>
    </li>
  );
}

export function RoomDirectory({
  rooms,
  paths,
  filters,
  onFiltersChange,
  selectedRoomId,
  onSelectRoom,
  onInterest,
  localLibraryHref,
}: RoomDirectoryProps) {
  const headingId = useId();
  const [internalFilters, setInternalFilters] = useState<RoomFilters>({});
  const activeFilters = filters ?? internalFilters;
  const ranking = useMemo(
    () => rankRooms({ rooms, paths, filters: activeFilters }),
    [rooms, paths, activeFilters],
  );

  const hasActiveFilters = Boolean(
    activeFilters.query ||
      activeFilters.language ||
      activeFilters.semester ||
      activeFilters.stream ||
      activeFilters.examYear,
  );

  function updateFilters(next: RoomFilters) {
    if (onFiltersChange) onFiltersChange(next);
    else setInternalFilters(next);
  }

  function setFilter<K extends keyof RoomFilters>(key: K, value: RoomFilters[K]) {
    updateFilters({ ...activeFilters, [key]: value === '' ? undefined : value });
  }

  function clearFilters() {
    updateFilters({});
  }

  const resultCount = ranking.matches.length;

  return (
    <section className={styles.directory} aria-labelledby={headingId}>
      <header className={styles.header}>
        <h2 id={headingId} className={styles.title}>
          Find a room
        </h2>
        <p className={styles.intro}>
          Only rooms the server has marked eligible for this account are shown. A saved learning path
          ranks rooms and threads; it never grants membership, age verification or staff privileges.
        </p>
      </header>

      <div className={styles.filters} role="group" aria-label="Room filters">
        <div className={styles.searchWrap}>
          <label className={styles.fieldLabel} htmlFor={`${headingId}-search`}>
            Search rooms
          </label>
          <div className={styles.searchRow}>
            <Search className={styles.searchIcon} aria-hidden="true" />
            <input
              id={`${headingId}-search`}
              className={styles.searchInput}
              type="search"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
              placeholder="Search subject, chapter or room"
              value={activeFilters.query ?? ''}
              onChange={(event) => setFilter('query', event.target.value)}
            />
            {activeFilters.query && (
              <button
                type="button"
                className={styles.clearIconButton}
                onClick={() => setFilter('query', undefined)}
                aria-label="Clear search"
              >
                <X aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Language</span>
          <select
            className={styles.select}
            value={activeFilters.language ?? ''}
            onChange={(event) => setFilter('language', event.target.value || undefined)}
          >
            <option value="">Any language</option>
            {LANGUAGE_OPTIONS.map((language) => (
              <option key={language} value={language}>
                {language}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Semester</span>
          <select
            className={styles.select}
            value={activeFilters.semester ?? ''}
            onChange={(event) =>
              setFilter('semester', event.target.value ? Number(event.target.value) : undefined)
            }
          >
            <option value="">Any semester</option>
            {Array.from({ length: 10 }, (_, index) => index + 1).map((semester) => (
              <option key={semester} value={semester}>
                Semester {semester}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Stream</span>
          <select
            className={styles.select}
            value={activeFilters.stream ?? ''}
            onChange={(event) => setFilter('stream', event.target.value || undefined)}
          >
            <option value="">Any stream</option>
            {STREAM_OPTIONS.map((stream) => (
              <option key={stream} value={stream}>
                {stream}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Exam year</span>
          <input
            className={styles.input}
            type="number"
            inputMode="numeric"
            min={2000}
            max={2100}
            placeholder="e.g. 2027"
            value={activeFilters.examYear ?? ''}
            onChange={(event) =>
              setFilter('examYear', event.target.value ? Number(event.target.value) : undefined)
            }
          />
        </label>

        {hasActiveFilters && (
          <button type="button" className={styles.clearButton} onClick={clearFilters}>
            <Filter aria-hidden="true" />
            Clear filters
          </button>
        )}
      </div>

      <p className={styles.resultSummary} role="status" aria-live="polite">
        {resultCount === 0
          ? 'No eligible rooms match your saved paths and filters.'
          : `${resultCount} eligible room${resultCount === 1 ? '' : 's'} matched.`}
      </p>

      {ranking.matches.length > 0 && (
        <section className={styles.section} aria-label="Ranked rooms">
          <h3 className={styles.sectionTitle}>Best matches</h3>
          <ul className={styles.list}>
            {ranking.matches.map((match) => (
              <RoomCard
                key={match.room.roomId}
                match={match}
                selected={selectedRoomId === match.room.roomId}
                onSelectRoom={onSelectRoom}
                onInterest={onInterest}
              />
            ))}
          </ul>
        </section>
      )}

      {ranking.matches.length === 0 && (
        <div className={styles.empty}>
          <p>
            {hasActiveFilters
              ? 'Try clearing a filter or searching for a broader subject.'
              : 'No eligible room matches your saved paths yet. You can register interest for a quiet topic below.'}
          </p>
          {hasActiveFilters && (
            <button type="button" className={styles.quietButton} onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>
      )}

      {ranking.matches.length === 0 && ranking.alternatives.length > 0 && (
        <section className={styles.section} aria-label="Other eligible rooms">
          <h3 className={styles.sectionTitle}>Other eligible rooms</h3>
          <ul className={styles.list}>
            {ranking.alternatives.map((match) => (
              <RoomCard
                key={match.room.roomId}
                match={match}
                selected={selectedRoomId === match.room.roomId}
                onSelectRoom={onSelectRoom}
                onInterest={onInterest}
              />
            ))}
          </ul>
        </section>
      )}

      {ranking.interest.length > 0 && (
        <section className={styles.section} aria-label="Register interest">
          <h3 className={styles.sectionTitle}>Register interest</h3>
          <ul className={styles.interestList}>
            {ranking.interest.map((intent) => (
              <li key={`${intent.pathIndex}-${intent.topicKey}`} className={styles.interestItem}>
                <div>
                  <p className={styles.interestLabel}>{intent.label}</p>
                  <p className={styles.interestReason}>{intent.reason}</p>
                </div>
                <button
                  type="button"
                  className={styles.quietButton}
                  onClick={() => onInterest(intent)}
                >
                  I&apos;m interested
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {ranking.excluded.length > 0 && (
        <p className={styles.excludedNote}>
          {ranking.excluded.length} room{ranking.excluded.length === 1 ? '' : 's'} unavailable for
          this account or filtered out.
        </p>
      )}

      <footer className={styles.footer}>
        <p>
          Selecting a room only opens its preview. Joining is a separate server-checked step, and a
          learning path never proves age or grants staff or guardian privileges.
        </p>
        {localLibraryHref && (
          <a className={styles.libraryLink} href={localLibraryHref}>
            <BookOpen aria-hidden="true" />
            Back to Library
          </a>
        )}
      </footer>
    </section>
  );
}
