'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  ROLE_OPTIONS,
  addPath,
  backtrackPath,
  chooseOption,
  describePath,
  filterOptions,
  getNode,
  isCompletePath,
  pathFlags,
  removePath,
  replaceStep,
  resolvePath,
  searchShortcuts,
  setRole,
  updatePath,
  type CatalogOption,
  type LearningPath,
} from '@/lib/learning-paths';
import styles from './learning-path-picker.module.css';

export type LearningPathPickerProps = {
  value: LearningPath[];
  onChange: (next: LearningPath[]) => void;
  onSkip: () => void;
};

const EMPTY_DRAFT: LearningPath = { role: '', steps: [] };

function optionGroupLabel(group: CatalogOption['group']): string {
  if (!group || group === 'general') return '';
  return group.charAt(0).toUpperCase() + group.slice(1);
}

export function LearningPathPicker({ value, onChange, onSkip }: LearningPathPickerProps) {
  const headingId = useId();
  const questionId = useId();
  const searchHelpId = useId();
  const [draft, setDraft] = useState<LearningPath | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingStepIndex, setEditingStepIndex] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const questionRef = useRef<HTMLHeadingElement>(null);

  const resolved = useMemo(() => (draft ? resolvePath(draft) : null), [draft]);
  const questionNodeId = draft
    ? editingStepIndex !== null
      ? (resolved?.steps[editingStepIndex]?.nodeId ?? null)
      : draft.role
        ? (resolved?.nextNode ?? null)
        : 'role'
    : null;
  const questionPath = draft
    ? editingStepIndex !== null
      ? { role: draft.role, steps: draft.steps.slice(0, editingStepIndex) }
      : draft
    : EMPTY_DRAFT;
  const node =
    questionNodeId && questionNodeId !== 'role'
      ? getNode(questionNodeId, questionPath)
      : undefined;
  const filtered = useMemo(() => {
    const options = !draft
      ? []
      : questionNodeId === 'role'
        ? ROLE_OPTIONS
        : (node?.options ?? []);
    return filterOptions(options, query);
  }, [draft, node, questionNodeId, query]);
  const shortcuts = useMemo(() => (query.trim() ? searchShortcuts(query) : []), [query]);
  const complete = draft ? editingStepIndex === null && isCompletePath(draft) : false;
  const flags = draft ? pathFlags(draft) : { gated: false, familyGuided: false };

  useEffect(() => {
    if (draft) questionRef.current?.focus();
  }, [draft, editingStepIndex]);

  function startNew() {
    setDraft({ ...EMPTY_DRAFT, steps: [] });
    setEditingIndex(null);
    setEditingStepIndex(null);
    setQuery('');
    setNotice('');
  }

  function editPath(index: number) {
    const path = value[index];
    if (!path) return;
    setDraft({ role: path.role, steps: [...path.steps] });
    setEditingIndex(index);
    setEditingStepIndex(null);
    setQuery('');
    setNotice('');
  }

  function cancelDraft() {
    setDraft(null);
    setEditingIndex(null);
    setEditingStepIndex(null);
    setQuery('');
    setNotice('');
  }

  function selectOption(optionId: string) {
    if (!draft) return;
    if (editingStepIndex !== null) {
      setDraft(replaceStep(draft, editingStepIndex, optionId));
      setEditingStepIndex(null);
    } else {
      const next = draft.role ? chooseOption(draft, optionId) : setRole(draft, optionId);
      setDraft(next);
    }
    setQuery('');
    setNotice('');
  }

  function selectShortcut(path: LearningPath) {
    setDraft({ role: path.role, steps: [...path.steps] });
    setEditingStepIndex(null);
    setQuery('');
    setNotice('Shortcut loaded. Review the path and save it.');
  }

  function goBack() {
    if (!draft) return;
    if (editingStepIndex !== null) {
      setEditingStepIndex(null);
      setQuery('');
      setNotice('');
      return;
    }
    setDraft(backtrackPath(draft));
    setQuery('');
    setNotice('');
  }

  function editRole() {
    if (!draft) return;
    setDraft({ role: '', steps: [] });
    setEditingStepIndex(null);
    setQuery('');
    setNotice('');
  }

  function editStep(index: number) {
    if (!draft) return;
    setEditingStepIndex(index);
    setQuery('');
    setNotice('');
  }

  function saveDraft() {
    if (!draft || !complete) return;
    if (editingIndex !== null) {
      const next = updatePath(value, editingIndex, draft);
      if (next === value) {
        setNotice('That learning path is already saved.');
        return;
      }
      onChange(next);
      setDraft(null);
      setEditingIndex(null);
      setEditingStepIndex(null);
      setNotice('Learning path updated.');
      return;
    }
    const next = addPath(value, draft);
    if (next === value) {
      setNotice('That learning path is already saved.');
      return;
    }
    onChange(next);
    setDraft(null);
    setEditingIndex(null);
    setEditingStepIndex(null);
    setNotice('Learning path added.');
  }

  function removeSaved(index: number) {
    const next = removePath(value, index);
    if (next === value) return;
    onChange(next);
    if (editingIndex === index) {
      setDraft(null);
      setEditingIndex(null);
    } else if (editingIndex !== null && editingIndex > index) {
      setEditingIndex(editingIndex - 1);
    }
    setNotice('Learning path removed.');
  }

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (filtered.length > 0) {
      selectOption(filtered[0].id);
      return;
    }
    if (shortcuts.length > 0) selectShortcut(shortcuts[0].path);
  }

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape' && query) {
      event.preventDefault();
      setQuery('');
    }
  }

  const roleLabel = draft?.role ? describePath({ role: draft.role, steps: [] }) : '';
  const breadcrumbSteps = resolved?.steps ?? [];

  return (
    <section className={styles.picker} aria-labelledby={headingId}>
      <header className={styles.header}>
        <h2 id={headingId} className={styles.title}>
          Learning paths
        </h2>
        <p className={styles.intro}>
          Optional. Add one or more paths to tune explanations and recommendations. These choices stay
          in your profile draft and never grant room access or verify your age.
        </p>
      </header>

      <div className={styles.savedSection}>
        <div className={styles.savedHeader}>
          <h3 className={styles.sectionTitle}>Saved paths</h3>
          {value.length > 0 && (
            <span className={styles.count} aria-label={`${value.length} saved`}>
              {value.length}
            </span>
          )}
        </div>
        {value.length === 0 ? (
          <p className={styles.empty}>No learning paths saved yet.</p>
        ) : (
          <ul className={styles.savedList}>
            {value.map((path, index) => {
              const label = describePath(path) || 'Unnamed path';
              return (
                <li key={`${path.role}-${path.steps.join('-')}-${index}`} className={styles.savedItem}>
                  <span className={styles.savedLabel}>{label}</span>
                  <span className={styles.savedActions}>
                    <button
                      type="button"
                      className={styles.iconButton}
                      onClick={() => editPath(index)}
                      aria-label={`Edit ${label}`}
                    >
                      <Pencil aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={styles.iconButton}
                      onClick={() => removeSaved(index)}
                      aria-label={`Remove ${label}`}
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {draft === null ? (
        <div className={styles.actions}>
          <button type="button" className={styles.primaryButton} onClick={startNew}>
            <Plus aria-hidden="true" />
            Add learning path
          </button>
          <button type="button" className={styles.quietButton} onClick={onSkip}>
            Skip for now
          </button>
        </div>
      ) : (
        <div className={styles.draft}>
          <nav className={styles.breadcrumbs} aria-label="Learning path steps">
            <ol className={styles.crumbList}>
              <li>
                <button
                  type="button"
                  className={styles.crumbButton}
                  onClick={editRole}
                  aria-current={!draft.role ? 'step' : undefined}
                >
                  Start
                </button>
              </li>
              {draft.role && (
                <li>
                  <button
                    type="button"
                    className={styles.crumbButton}
                    onClick={editRole}
                    aria-current={
                      editingStepIndex === null && draft.steps.length === 0 ? 'step' : undefined
                    }
                  >
                    {roleLabel}
                  </button>
                </li>
              )}
              {breadcrumbSteps.map((step, index) => (
                <li key={`${step.nodeId}-${step.option.id}-${index}`}>
                  <button
                    type="button"
                    className={styles.crumbButton}
                    onClick={() => editStep(index)}
                    aria-current={
                      editingStepIndex === index ||
                      (editingStepIndex === null && index === breadcrumbSteps.length - 1)
                        ? 'step'
                        : undefined
                    }
                  >
                    {step.option.label}
                  </button>
                </li>
              ))}
            </ol>
          </nav>

          {questionNodeId ? (
            <>
              <form className={styles.searchForm} role="search" onSubmit={submitSearch}>
                <label className={styles.searchLabel} htmlFor={`${searchHelpId}-input`}>
                  Search options or shortcuts
                </label>
                <div className={styles.searchRow}>
                  <Search className={styles.searchIcon} aria-hidden="true" />
                  <input
                    ref={searchRef}
                    id={`${searchHelpId}-input`}
                    className={styles.searchInput}
                    type="search"
                    inputMode="search"
                    enterKeyHint="search"
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="e.g. ICSE 9, BTech CSE 3rd sem, Karnataka SSLC"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={handleSearchKeyDown}
                    aria-describedby={searchHelpId}
                  />
                  {query && (
                    <button
                      type="button"
                      className={styles.clearButton}
                      onClick={() => {
                        setQuery('');
                        searchRef.current?.focus();
                      }}
                      aria-label="Clear search"
                    >
                      <X aria-hidden="true" />
                    </button>
                  )}
                </div>
                <p id={searchHelpId} className={styles.searchHelp}>
                  Search by board, class, degree, branch, exam or a shortcut. Press Enter to choose the
                  first match.
                </p>
              </form>

              {shortcuts.length > 0 && (
                <div className={styles.shortcuts}>
                  <p className={styles.shortcutHeading}>Shortcuts</p>
                  <ul className={styles.shortcutList}>
                    {shortcuts.map((shortcut) => (
                      <li key={`${shortcut.path.role}-${shortcut.path.steps.join('-')}`}>
                        <button
                          type="button"
                          className={styles.shortcutButton}
                          onClick={() => selectShortcut(shortcut.path)}
                        >
                          <span>{shortcut.label}</span>
                          <span className={styles.shortcutHint}>Use shortcut</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className={styles.question}>
                <h3
                  id={questionId}
                  ref={questionRef}
                  tabIndex={-1}
                  className={styles.questionTitle}
                >
                  {draft.role ? (node?.label ?? 'Choose an option') : 'What describes you best?'}
                </h3>
                {draft.role && node?.help && <p className={styles.questionHelp}>{node.help}</p>}
              </div>

              {filtered.length === 0 ? (
                shortcuts.length > 0 ? (
                  <p className={styles.questionHelp} role="status">
                    No additional options match “{query}” at this step. Choose a shortcut above or
                    clear the search.
                  </p>
                ) : (
                  <div className={styles.empty}>
                    <p>No matches for “{query}”. Try another word or clear the search.</p>
                    <button
                      type="button"
                      className={styles.quietButton}
                      onClick={() => {
                        setQuery('');
                        searchRef.current?.focus();
                      }}
                    >
                      Clear search
                    </button>
                  </div>
                )
              ) : (
                <ul className={styles.options} aria-labelledby={questionId}>
                  {filtered.map((option) => {
                    const groupLabel = optionGroupLabel(option.group);
                    const showGroup =
                      groupLabel.length > 0 &&
                      groupLabel.toLowerCase() !== option.label.toLowerCase();
                    return (
                      <li key={option.id}>
                        <button
                          type="button"
                          className={styles.optionButton}
                          onClick={() => selectOption(option.id)}
                        >
                          <span className={styles.optionMain}>
                            <span className={styles.optionLabel}>{option.label}</span>
                            {option.note && <span className={styles.optionNote}>{option.note}</span>}
                          </span>
                          {showGroup && (
                            <span className={styles.groupBadge} aria-hidden="true">
                              {groupLabel}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          ) : (
            <div className={styles.summary}>
              <p className={styles.summaryLabel}>Selected path</p>
              <p className={styles.summaryValue}>{describePath(draft)}</p>
              {(flags.gated || flags.familyGuided) && (
                <p className={styles.gatedNote}>
                  Family-guided · Gated — self-description only; does not grant access.
                </p>
              )}
            </div>
          )}

          <div className={styles.actions}>
            <button
              type="button"
              className={styles.quietButton}
              onClick={goBack}
              disabled={!draft.role && draft.steps.length === 0}
            >
              <ArrowLeft aria-hidden="true" />
              Back
            </button>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={saveDraft}
              disabled={!complete}
            >
              <Check aria-hidden="true" />
              {editingIndex !== null ? 'Save changes' : 'Save path'}
            </button>
            <button type="button" className={styles.quietButton} onClick={cancelDraft}>
              Cancel
            </button>
            <button type="button" className={styles.quietButton} onClick={onSkip}>
              Skip for now
            </button>
          </div>
        </div>
      )}

      <p className={styles.notice} role="status" aria-live="polite">
        {notice}
      </p>

      <footer className={styles.footer}>
        <p>
          Board and programme labels are a starter catalog checked against the{' '}
          <a
            href="https://boardresults.education.gov.in/educational-boards"
            target="_blank"
            rel="noreferrer"
          >
            Ministry of Education board directory
          </a>{' '}
          and board sites. Missing or changing options are marked Other / I’m not sure instead of
          guessed. This is not a claim of nationwide coverage.
        </p>
      </footer>
    </section>
  );
}
