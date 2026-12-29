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
  type LearningPath,
} from '@/lib/learning-paths';
import {
  localizeLearningPathGroup,
  localizeLearningPathNodeLabel,
  localizeLearningPathRole,
  localizeLearningPathRoleNote,
  profileSubCopy,
  type ProfileSubCopyKey,
} from '@/lib/interface-copy/profile-sub-copy';
import styles from './learning-path-picker.module.css';

export type LearningPathPickerProps = {
  value: LearningPath[];
  onChange: (next: LearningPath[]) => void;
  onSkip: () => void;
  locale?: string;
};

const EMPTY_DRAFT: LearningPath = { role: '', steps: [] };

export function LearningPathPicker({
  value,
  onChange,
  onSkip,
  locale = 'en',
}: LearningPathPickerProps) {
  const headingId = useId();
  const questionId = useId();
  const searchHelpId = useId();
  const [draft, setDraft] = useState<LearningPath | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingStepIndex, setEditingStepIndex] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [noticeKey, setNoticeKey] = useState<ProfileSubCopyKey | ''>('');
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
    setNoticeKey('');
  }

  function editPath(index: number) {
    const path = value[index];
    if (!path) return;
    setDraft({ role: path.role, steps: [...path.steps] });
    setEditingIndex(index);
    setEditingStepIndex(null);
    setQuery('');
    setNoticeKey('');
  }

  function cancelDraft() {
    setDraft(null);
    setEditingIndex(null);
    setEditingStepIndex(null);
    setQuery('');
    setNoticeKey('');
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
    setNoticeKey('');
  }

  function selectShortcut(path: LearningPath) {
    setDraft({ role: path.role, steps: [...path.steps] });
    setEditingStepIndex(null);
    setQuery('');
    setNoticeKey('lp.noticeShortcutLoaded');
  }

  function goBack() {
    if (!draft) return;
    if (editingStepIndex !== null) {
      setEditingStepIndex(null);
      setQuery('');
      setNoticeKey('');
      return;
    }
    setDraft(backtrackPath(draft));
    setQuery('');
    setNoticeKey('');
  }

  function editRole() {
    if (!draft) return;
    setDraft({ role: '', steps: [] });
    setEditingStepIndex(null);
    setQuery('');
    setNoticeKey('');
  }

  function editStep(index: number) {
    if (!draft) return;
    setEditingStepIndex(index);
    setQuery('');
    setNoticeKey('');
  }

  function saveDraft() {
    if (!draft || !complete) return;
    if (editingIndex !== null) {
      const next = updatePath(value, editingIndex, draft);
      if (next === value) {
        setNoticeKey('lp.noticeAlreadySaved');
        return;
      }
      onChange(next);
      setDraft(null);
      setEditingIndex(null);
      setEditingStepIndex(null);
      setNoticeKey('lp.noticeUpdated');
      return;
    }
    const next = addPath(value, draft);
    if (next === value) {
      setNoticeKey('lp.noticeAlreadySaved');
      return;
    }
    onChange(next);
    setDraft(null);
    setEditingIndex(null);
    setEditingStepIndex(null);
    setNoticeKey('lp.noticeAdded');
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
    setNoticeKey('lp.noticeRemoved');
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

  const roleLabel = draft?.role
    ? localizeLearningPathRole(locale, draft.role, describePath({ role: draft.role, steps: [] }))
    : '';
  const breadcrumbSteps = resolved?.steps ?? [];
  const notice = noticeKey ? profileSubCopy(locale, noticeKey) : '';
  const questionTitle = draft?.role
    ? node
      ? localizeLearningPathNodeLabel(locale, node.id, node.label)
      : profileSubCopy(locale, 'lp.chooseOption')
    : profileSubCopy(locale, 'lp.whatDescribesYou');

  return (
    <section className={styles.picker} aria-labelledby={headingId}>
      <header className={styles.header}>
        <h2 id={headingId} className={styles.title}>
          {profileSubCopy(locale, 'lp.title')}
        </h2>
        <p className={styles.intro}>{profileSubCopy(locale, 'lp.intro')}</p>
      </header>

      <div className={styles.savedSection}>
        <div className={styles.savedHeader}>
          <h3 className={styles.sectionTitle}>{profileSubCopy(locale, 'lp.savedPaths')}</h3>
          {value.length > 0 && (
            <span
              className={styles.count}
              aria-label={profileSubCopy(locale, 'lp.countSaved', { count: value.length })}
            >
              {value.length}
            </span>
          )}
        </div>
        {value.length === 0 ? (
          <p className={styles.empty}>{profileSubCopy(locale, 'lp.empty')}</p>
        ) : (
          <ul className={styles.savedList}>
            {value.map((path, index) => {
              const label = describePath(path) || profileSubCopy(locale, 'lp.unnamedPath');
              return (
                <li
                  key={`${path.role}-${path.steps.join('-')}-${index}`}
                  className={styles.savedItem}
                >
                  <span className={styles.savedLabel}>{label}</span>
                  <span className={styles.savedActions}>
                    <button
                      type="button"
                      className={styles.iconButton}
                      onClick={() => editPath(index)}
                      aria-label={profileSubCopy(locale, 'lp.editAria', { label })}
                    >
                      <Pencil aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={styles.iconButton}
                      onClick={() => removeSaved(index)}
                      aria-label={profileSubCopy(locale, 'lp.removeAria', { label })}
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
            {profileSubCopy(locale, 'lp.addPath')}
          </button>
          <button type="button" className={styles.quietButton} onClick={onSkip}>
            {profileSubCopy(locale, 'lp.skip')}
          </button>
        </div>
      ) : (
        <div className={styles.draft}>
          <nav className={styles.breadcrumbs} aria-label={profileSubCopy(locale, 'lp.stepsAria')}>
            <ol className={styles.crumbList}>
              <li>
                <button
                  type="button"
                  className={styles.crumbButton}
                  onClick={editRole}
                  aria-current={!draft.role ? 'step' : undefined}
                >
                  {profileSubCopy(locale, 'lp.start')}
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
                  {profileSubCopy(locale, 'lp.searchLabel')}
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
                    placeholder={profileSubCopy(locale, 'lp.searchPlaceholder')}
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
                      aria-label={profileSubCopy(locale, 'lp.clearSearch')}
                    >
                      <X aria-hidden="true" />
                    </button>
                  )}
                </div>
                <p id={searchHelpId} className={styles.searchHelp}>
                  {profileSubCopy(locale, 'lp.searchHelp')}
                </p>
              </form>

              {shortcuts.length > 0 && (
                <div className={styles.shortcuts}>
                  <p className={styles.shortcutHeading}>{profileSubCopy(locale, 'lp.shortcuts')}</p>
                  <ul className={styles.shortcutList}>
                    {shortcuts.map((shortcut) => (
                      <li key={`${shortcut.path.role}-${shortcut.path.steps.join('-')}`}>
                        <button
                          type="button"
                          className={styles.shortcutButton}
                          onClick={() => selectShortcut(shortcut.path)}
                        >
                          <span>{shortcut.label}</span>
                          <span className={styles.shortcutHint}>
                            {profileSubCopy(locale, 'lp.useShortcut')}
                          </span>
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
                  {questionTitle}
                </h3>
                {draft.role && node?.help && <p className={styles.questionHelp}>{node.help}</p>}
              </div>

              {filtered.length === 0 ? (
                shortcuts.length > 0 ? (
                  <p className={styles.questionHelp} role="status">
                    {profileSubCopy(locale, 'lp.noAdditionalOptionsMatch', { query })}
                  </p>
                ) : (
                  <div className={styles.empty}>
                    <p>{profileSubCopy(locale, 'lp.noMatches', { query })}</p>
                    <button
                      type="button"
                      className={styles.quietButton}
                      onClick={() => {
                        setQuery('');
                        searchRef.current?.focus();
                      }}
                    >
                      {profileSubCopy(locale, 'lp.clearSearch')}
                    </button>
                  </div>
                )
              ) : (
                <ul className={styles.options} aria-labelledby={questionId}>
                  {filtered.map((option) => {
                    const isRoleStep = questionNodeId === 'role';
                    const optionLabel = isRoleStep
                      ? localizeLearningPathRole(locale, option.id, option.label)
                      : option.label;
                    const optionNote = isRoleStep
                      ? localizeLearningPathRoleNote(locale, option.id, option.note)
                      : option.note;
                    const groupLabel = localizeLearningPathGroup(locale, option.group);
                    const showGroup =
                      groupLabel.length > 0 &&
                      groupLabel.toLowerCase() !== optionLabel.toLowerCase();
                    return (
                      <li key={option.id}>
                        <button
                          type="button"
                          className={styles.optionButton}
                          onClick={() => selectOption(option.id)}
                        >
                          <span className={styles.optionMain}>
                            <span className={styles.optionLabel}>{optionLabel}</span>
                            {optionNote && <span className={styles.optionNote}>{optionNote}</span>}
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
              <p className={styles.summaryLabel}>{profileSubCopy(locale, 'lp.selectedPath')}</p>
              <p className={styles.summaryValue}>{describePath(draft)}</p>
              {(flags.gated || flags.familyGuided) && (
                <p className={styles.gatedNote}>{profileSubCopy(locale, 'lp.gatedNote')}</p>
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
              {profileSubCopy(locale, 'lp.back')}
            </button>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={saveDraft}
              disabled={!complete}
            >
              <Check aria-hidden="true" />
              {editingIndex !== null
                ? profileSubCopy(locale, 'lp.saveChanges')
                : profileSubCopy(locale, 'lp.savePath')}
            </button>
            <button type="button" className={styles.quietButton} onClick={cancelDraft}>
              {profileSubCopy(locale, 'lp.cancel')}
            </button>
            <button type="button" className={styles.quietButton} onClick={onSkip}>
              {profileSubCopy(locale, 'lp.skip')}
            </button>
          </div>
        </div>
      )}

      <p className={styles.notice} role="status" aria-live="polite">
        {notice}
      </p>
    </section>
  );
}
