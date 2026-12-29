'use client';

import { useId, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BrainCircuit,
  Check,
  Clock,
  Download,
  Loader2,
  LockKeyhole,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  MAX_GOAL_GRAPHEMES,
  MAX_PROFILE_GOALS,
  PROFILE_LANGUAGES,
  PROFILE_LEVELS,
  validateGoalText,
  validateProfileGoals,
  type ProfileLanguage,
  type ProfileLevel,
} from '@/lib/profile-view';
import {
  formatPreferenceLanguageChange,
  formatPreferenceLevelChange,
  getEffectivePrivacyCapabilities,
  isAnyOperationBusy,
  isOperationBusy,
  MAX_MEMORY_VALUE_GRAPHEMES,
  validateMemoryValue,
  type PrivacyBusyState,
  type PrivacyCapabilities,
  type PrivacyConfirmationState,
  type PrivacyErrorState,
  type PrivacyMemoryItem,
  type PrivacyOperationKey,
  type PrivacyPreferences,
  type PrivacyResultState,
  type PrivacyState,
} from './privacy-model';
import {
  profileSubCopy,
  type ProfileSubCopyKey,
} from '@/lib/interface-copy/profile-sub-copy';
import styles from './privacy-view.module.css';

export type PrivacyProps = {
  state: PrivacyState;
  scopeKey: string;
  capabilities: PrivacyCapabilities;
  locale?: string;
  preferences?: PrivacyPreferences;
  memoryItems?: readonly PrivacyMemoryItem[];
  memoryPaused?: boolean;
  memoryScope?: 'local' | 'cloud';
  offline?: boolean;
  reauthRequired?: boolean;
  busy?: PrivacyBusyState;
  error?: PrivacyErrorState | null;
  lastResult?: PrivacyResultState | null;
  confirmation?: PrivacyConfirmationState | null;
  onChangePreferences?: (next: PrivacyPreferences) => void;
  onEditMemory?: (id: string, nextValue: string) => void;
  onSetMemoryPaused?: (paused: boolean) => void;
  onForgetMemory?: (id: string) => void;
  onClearAllMemory?: () => void;
  onExportLocal?: () => void;
  onEraseLocal?: () => void;
  onRequestAccountDeletion?: () => void;
  onReauthenticate?: () => void;
  onRetry?: (operation?: PrivacyOperationKey) => void;
  onDismissError?: () => void;
  onCancelConfirmation?: () => void;
};

function joinClasses(...names: Array<string | false | undefined>): string {
  return names.filter(Boolean).join(' ');
}

function goalErrorMessage(locale: string, code: string): string {
  switch (code) {
    case 'empty':
      return profileSubCopy(locale, 'privacy.goalErr.empty');
    case 'control-chars':
      return profileSubCopy(locale, 'privacy.goalErr.controlChars');
    case 'whitespace':
      return profileSubCopy(locale, 'privacy.goalErr.whitespace');
    case 'too-long':
      return profileSubCopy(locale, 'privacy.goalErr.tooLong', { max: MAX_GOAL_GRAPHEMES });
    case 'too-many':
      return profileSubCopy(locale, 'privacy.goalErr.tooMany', { max: MAX_PROFILE_GOALS });
    case 'duplicate':
      return profileSubCopy(locale, 'privacy.goalErr.duplicate');
    default:
      return profileSubCopy(locale, 'privacy.goalErr.empty');
  }
}

function memoryErrorMessage(locale: string, code: string): string {
  switch (code) {
    case 'empty':
      return profileSubCopy(locale, 'privacy.memErr.empty');
    case 'control-chars':
      return profileSubCopy(locale, 'privacy.memErr.controlChars');
    case 'whitespace':
      return profileSubCopy(locale, 'privacy.memErr.whitespace');
    case 'too-long':
      return profileSubCopy(locale, 'privacy.memErr.tooLong', {
        max: MAX_MEMORY_VALUE_GRAPHEMES,
      });
    default:
      return profileSubCopy(locale, 'privacy.memErr.empty');
  }
}

export function PrivacyView(props: PrivacyProps) {
  const headingId = useId();
  const locale = props.locale ?? 'en';

  if (props.state === 'pending') {
    return (
      <div className={styles.root} data-privacy-state="pending">
        <section className={styles.card} aria-labelledby={headingId} aria-busy="true">
          <div className={styles.cardHeader}>
            <div className={styles.cardHeadingCopy}>
              <h2 id={headingId} className={styles.cardTitle}>
                <ShieldAlert size={20} className={styles.cardTitleIcon} aria-hidden="true" />
                {profileSubCopy(locale, 'privacy.pendingTitle')}
              </h2>
              <p className={styles.cardDescription}>
                {profileSubCopy(locale, 'privacy.pendingDesc')}
              </p>
            </div>
          </div>

          <div className={styles.pendingPanel} role="status" aria-live="polite">
            <p className={styles.pendingText}>
              <Loader2 size={16} className={styles.spinner} aria-hidden="true" />
              {profileSubCopy(locale, 'privacy.pendingStatus')}
            </p>
            <div className={styles.pendingBar} aria-hidden="true" />
            <div
              className={joinClasses(styles.pendingBar, styles.pendingBarShort)}
              aria-hidden="true"
            />
          </div>
        </section>
      </div>
    );
  }

  return <PrivacyViewInner key={props.scopeKey} {...props} />;
}

function PrivacyViewInner({
  state,
  scopeKey,
  capabilities,
  locale = 'en',
  preferences = {},
  memoryItems = [],
  memoryPaused = false,
  memoryScope = 'local',
  offline = false,
  reauthRequired = false,
  busy,
  error,
  lastResult,
  confirmation,
  onChangePreferences,
  onEditMemory,
  onSetMemoryPaused,
  onForgetMemory,
  onClearAllMemory,
  onExportLocal,
  onEraseLocal,
  onRequestAccountDeletion,
  onReauthenticate,
  onRetry,
  onDismissError,
  onCancelConfirmation,
}: PrivacyProps) {
  const idPrefix = useId();
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [memoryDraft, setMemoryDraft] = useState('');
  const [memoryDraftDirty, setMemoryDraftDirty] = useState(false);
  const [goalDraft, setGoalDraft] = useState('');
  const [goalDraftErrorCode, setGoalDraftErrorCode] = useState<string | null>(null);
  const [localConfirm, setLocalConfirm] = useState<PrivacyConfirmationState | null>(null);

  const effective = getEffectivePrivacyCapabilities({
    state,
    capabilities,
    hasOnChangePreferences: Boolean(onChangePreferences),
    hasOnEditMemory: Boolean(onEditMemory),
    hasOnSetMemoryPaused: Boolean(onSetMemoryPaused),
    hasOnForgetMemory: Boolean(onForgetMemory),
    hasOnClearAllMemory: Boolean(onClearAllMemory),
    hasOnExportLocal: Boolean(onExportLocal),
    hasOnEraseLocal: Boolean(onEraseLocal),
    hasOnRequestAccountDeletion: Boolean(onRequestAccountDeletion),
  });

  const activeConfirmation = confirmation !== undefined ? confirmation : localConfirm;
  const anyBusy = isAnyOperationBusy(busy);
  const hasError = Boolean(error && error.message.trim().length > 0);
  const memoryIsCloudAndOffline = memoryScope === 'cloud' && offline;

  const goals = preferences.goals ?? [];
  const explanationLanguageBusy =
    isOperationBusy(busy, 'explanationLanguage') || isOperationBusy(busy, 'preferences');
  const levelBusy = isOperationBusy(busy, 'level') || isOperationBusy(busy, 'preferences');
  const goalsBusy = isOperationBusy(busy, 'goals') || isOperationBusy(busy, 'preferences');
  const temporaryReadingBusy =
    isOperationBusy(busy, 'temporaryReading') || isOperationBusy(busy, 'preferences');
  const clearOnSignOutBusy =
    isOperationBusy(busy, 'clearOnSignOut') || isOperationBusy(busy, 'preferences');
  const progressSyncBusy =
    isOperationBusy(busy, 'optInProgressSync') || isOperationBusy(busy, 'preferences');
  const memoryPauseBusy = isOperationBusy(busy, 'memoryPause');
  const memoryClearAllBusy = isOperationBusy(busy, 'memoryClearAll');
  const localExportBusy = isOperationBusy(busy, 'localExport');
  const localEraseBusy = isOperationBusy(busy, 'localErase');
  const accountDeletionBusy = isOperationBusy(busy, 'accountDeletion');

  // Interface language lives in the top Profile dropdown; exclude it here so it never duplicates.
  const hasVisiblePreferencesSection =
    effective.explanationLanguage ||
    effective.level ||
    effective.goals ||
    effective.temporaryReading ||
    effective.clearOnSignOut ||
    effective.optInProgressSync;

  function clearConfirmation() {
    setLocalConfirm(null);
    onCancelConfirmation?.();
  }

  function handleLanguageSelect(key: 'explanationLanguage', code: ProfileLanguage) {
    if (!onChangePreferences || explanationLanguageBusy) return;
    onChangePreferences(formatPreferenceLanguageChange(preferences, key, code));
  }

  function handleLevelSelect(level: ProfileLevel) {
    if (!onChangePreferences || levelBusy) return;
    onChangePreferences(formatPreferenceLevelChange(preferences, level));
  }

  function handleTogglePreference(
    key: 'temporaryReading' | 'clearOnSignOut' | 'optInProgressSync',
  ) {
    if (!onChangePreferences) return;
    if (key === 'temporaryReading' && temporaryReadingBusy) return;
    if (key === 'clearOnSignOut' && clearOnSignOutBusy) return;
    if (key === 'optInProgressSync' && (progressSyncBusy || offline)) return;
    onChangePreferences({
      ...preferences,
      [key]: !Boolean(preferences[key]),
    });
  }

  function handleAddGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onChangePreferences || goalsBusy) return;
    const itemCheck = validateGoalText(goalDraft);
    if (!itemCheck.ok) {
      setGoalDraftErrorCode(itemCheck.code);
      return;
    }
    const nextGoals = [...goals, itemCheck.value];
    const listCheck = validateProfileGoals(nextGoals);
    if (!listCheck.ok) {
      setGoalDraftErrorCode(listCheck.code === 'invalid-item' ? 'empty' : listCheck.code);
      return;
    }
    setGoalDraftErrorCode(null);
    setGoalDraft('');
    onChangePreferences({
      ...preferences,
      goals: listCheck.value,
    });
  }

  function handleRemoveGoal(index: number) {
    if (!onChangePreferences || goalsBusy) return;
    const nextGoals = goals.filter((_, idx) => idx !== index);
    onChangePreferences({
      ...preferences,
      goals: nextGoals,
    });
  }

  function startEditingMemory(item: PrivacyMemoryItem) {
    if (memoryIsCloudAndOffline || isOperationBusy(busy, 'memoryEdit', item.id)) return;
    setEditingItemId(item.id);
    setMemoryDraft(item.value);
    setMemoryDraftDirty(false);
    clearConfirmation();
  }

  function cancelEditingMemory() {
    setEditingItemId(null);
    setMemoryDraft('');
    setMemoryDraftDirty(false);
  }

  function submitMemoryEdit(event: FormEvent<HTMLFormElement>, itemId: string) {
    event.preventDefault();
    if (!onEditMemory || memoryIsCloudAndOffline || isOperationBusy(busy, 'memoryEdit', itemId)) {
      return;
    }
    const check = validateMemoryValue(memoryDraft);
    setMemoryDraftDirty(true);
    if (!check.ok) return;
    onEditMemory(itemId, check.value);
    setEditingItemId(null);
    setMemoryDraft('');
    setMemoryDraftDirty(false);
  }

  function handleToggleMemoryPaused() {
    if (!onSetMemoryPaused || memoryPauseBusy || memoryIsCloudAndOffline) return;
    onSetMemoryPaused(!memoryPaused);
  }

  function handleConfirmForget(itemId: string) {
    if (
      !onForgetMemory ||
      memoryIsCloudAndOffline ||
      isOperationBusy(busy, 'memoryForget', itemId)
    ) {
      return;
    }
    onForgetMemory(itemId);
  }

  function handleConfirmClearAll() {
    if (
      !onClearAllMemory ||
      memoryIsCloudAndOffline ||
      memoryClearAllBusy ||
      !clearAllConfirmation ||
      clearAllConfirmation.stage !== 2 ||
      !clearAllConfirmation.acknowledged
    ) {
      return;
    }
    onClearAllMemory();
  }

  function handleExportLocal() {
    if (!onExportLocal || localExportBusy) return;
    onExportLocal();
  }

  function handleConfirmLocalErase() {
    if (
      !onEraseLocal ||
      localEraseBusy ||
      !localEraseConfirmation ||
      localEraseConfirmation.stage !== 2 ||
      !localEraseConfirmation.acknowledged
    ) {
      return;
    }
    onEraseLocal();
  }

  function handleConfirmAccountDeletion() {
    if (
      !onRequestAccountDeletion ||
      accountDeletionBusy ||
      offline ||
      reauthRequired ||
      !accountDeletionConfirmation ||
      accountDeletionConfirmation.stage !== 2 ||
      !accountDeletionConfirmation.acknowledged
    ) {
      return;
    }
    onRequestAccountDeletion();
  }

  function canRetryError(): boolean {
    if (!error || error.retryable === false || !onRetry) return false;
    if (error.operation && isOperationBusy(busy, error.operation, error.memoryItemId)) {
      return false;
    }
    if (error.operation === 'accountDeletion' && (offline || reauthRequired)) return false;
    if (error.operation === 'optInProgressSync' && offline) return false;
    if (
      memoryIsCloudAndOffline &&
      (error.operation === 'memoryEdit' ||
        error.operation === 'memoryPause' ||
        error.operation === 'memoryForget' ||
        error.operation === 'memoryClearAll')
    ) {
      return false;
    }
    return !anyBusy;
  }

  if (
    !hasVisiblePreferencesSection &&
    !effective.memory &&
    !effective.hasDataSection &&
    !hasError &&
    !lastResult
  ) {
    return null;
  }

  const levelCopyKeys: Record<ProfileLevel, { label: ProfileSubCopyKey; desc: ProfileSubCopyKey }> =
    {
      simple: { label: 'privacy.level.simple', desc: 'privacy.level.simpleDesc' },
      standard: { label: 'privacy.level.standard', desc: 'privacy.level.standardDesc' },
      deep: { label: 'privacy.level.deep', desc: 'privacy.level.deepDesc' },
    };
  const goalDraftError = goalDraftErrorCode ? goalErrorMessage(locale, goalDraftErrorCode) : null;

  const prefsHeadingId = `${idPrefix}-prefs-heading`;
  const memoryHeadingId = `${idPrefix}-memory-heading`;
  const dataHeadingId = `${idPrefix}-data-heading`;
  const goalInputId = `${idPrefix}-goal-input`;
  const goalHintId = `${idPrefix}-goal-hint`;
  const goalErrorId = `${idPrefix}-goal-error`;

  const forgetConfirmation =
    activeConfirmation?.kind === 'forget-memory' && activeConfirmation.itemId
      ? activeConfirmation
      : null;
  const clearAllConfirmation =
    activeConfirmation?.kind === 'clear-memory' ? activeConfirmation : null;
  const localEraseConfirmation =
    activeConfirmation?.kind === 'local-erase' ? activeConfirmation : null;
  const accountDeletionConfirmation =
    activeConfirmation?.kind === 'account-deletion' ? activeConfirmation : null;

  return (
    <div
      className={styles.root}
      data-privacy-state={state}
      data-privacy-scope={scopeKey}
      data-offline={offline ? 'true' : undefined}
    >
      {offline ? (
        <div className={styles.banner} role="status" aria-live="polite">
          <div className={styles.bannerContent}>
            <WifiOff size={18} className={styles.bannerIcon} aria-hidden="true" />
            <div className={styles.bannerBody}>
              <span className={styles.bannerTitle}>
                {profileSubCopy(locale, 'privacy.offlineTitle')}
              </span>
              <p className={styles.bannerText}>
                {profileSubCopy(locale, 'privacy.offlineBody')}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {reauthRequired && effective.accountDeletion ? (
        <div className={styles.banner} role="status" aria-live="polite">
          <div className={styles.bannerContent}>
            <LockKeyhole size={18} className={styles.bannerIcon} aria-hidden="true" />
            <div className={styles.bannerBody}>
              <span className={styles.bannerTitle}>
                {profileSubCopy(locale, 'privacy.reauthTitle')}
              </span>
              <p className={styles.bannerText}>
                {profileSubCopy(locale, 'privacy.reauthBody')}
              </p>
            </div>
          </div>
          {onReauthenticate ? (
            <div className={styles.bannerActions}>
              <button
                type="button"
                className={joinClasses(styles.button, styles.buttonOutline)}
                onClick={onReauthenticate}
                disabled={offline || anyBusy}
              >
                <LockKeyhole size={16} aria-hidden="true" />
                {profileSubCopy(locale, 'privacy.reauthBtn')}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {hasError && error ? (
        <div className={styles.alert} role="alert" aria-live="assertive">
          <div className={styles.alertContent}>
            <AlertCircle size={18} className={styles.alertIcon} aria-hidden="true" />
            <div className={styles.alertBody}>
              <span className={styles.alertTitle}>
                {error.partial
                  ? profileSubCopy(locale, 'privacy.errorPartialTitle')
                  : profileSubCopy(locale, 'privacy.errorTitle')}
              </span>
              <span>{error.message}</span>
              {error.details ? <p className={styles.alertDetails}>{error.details}</p> : null}
            </div>
          </div>
          <div className={styles.alertActions}>
            {canRetryError() ? (
              <button
                type="button"
                className={joinClasses(styles.button, styles.buttonDangerOutline)}
                onClick={() => onRetry?.(error.operation)}
              >
                <RotateCcw size={16} aria-hidden="true" />
                {profileSubCopy(locale, 'privacy.retry')}
              </button>
            ) : null}
            {onDismissError ? (
              <button
                type="button"
                className={joinClasses(styles.button, styles.buttonQuiet)}
                onClick={onDismissError}
              >
                {profileSubCopy(locale, 'privacy.dismiss')}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {lastResult ? (
        <div
          className={joinClasses(
            styles.resultNotice,
            lastResult.status === 'pending-host' && styles.resultPending,
            lastResult.status === 'partial' && styles.resultPartial,
          )}
          role="status"
          aria-live="polite"
        >
          {lastResult.status === 'confirmed' ? (
            <Check size={18} className={styles.resultIcon} aria-hidden="true" />
          ) : lastResult.status === 'partial' ? (
            <AlertCircle size={18} className={styles.resultIcon} aria-hidden="true" />
          ) : (
            <Clock size={18} className={styles.resultIcon} aria-hidden="true" />
          )}
          <div className={styles.resultBody}>
            <span className={styles.resultTitle}>
              {lastResult.status === 'confirmed'
                ? profileSubCopy(locale, 'privacy.resultConfirmed')
                : lastResult.status === 'pending-host'
                  ? profileSubCopy(locale, 'privacy.resultPending')
                  : lastResult.status === 'partial'
                    ? profileSubCopy(locale, 'privacy.resultPartial')
                    : profileSubCopy(locale, 'privacy.resultCancelled')}
            </span>
            <span>{lastResult.message}</span>
            {lastResult.timestamp ? (
              <span className={styles.resultMeta}>{lastResult.timestamp}</span>
            ) : null}
          </div>
        </div>
      ) : null}

      {hasVisiblePreferencesSection ? (
        <section
          className={styles.card}
          aria-labelledby={prefsHeadingId}
          aria-busy={
            explanationLanguageBusy ||
            levelBusy ||
            goalsBusy ||
            temporaryReadingBusy ||
            clearOnSignOutBusy ||
            progressSyncBusy
          }
        >
          <div className={styles.cardHeader}>
            <div className={styles.cardHeadingCopy}>
              <h2 id={prefsHeadingId} className={styles.cardTitle}>
                <SlidersHorizontal size={20} className={styles.cardTitleIcon} aria-hidden="true" />
                {profileSubCopy(locale, 'privacy.prefsTitle')}
              </h2>
              <p className={styles.cardDescription}>
                {profileSubCopy(locale, 'privacy.prefsDesc')}
              </p>
            </div>
          </div>

          <div className={styles.sectionGrid}>
            {effective.explanationLanguage ? (
              <fieldset className={styles.fieldset} disabled={explanationLanguageBusy}>
                <legend className={styles.legend}>
                  {profileSubCopy(locale, 'privacy.explanationLanguage')}
                </legend>
                <div className={styles.optionGrid}>
                  {PROFILE_LANGUAGES.map((option) => {
                    const selected = preferences.explanationLanguage === option.code;
                    return (
                      <label
                        key={option.code}
                        className={joinClasses(
                          styles.optionCard,
                          selected && styles.optionCardSelected,
                          explanationLanguageBusy && styles.optionCardDisabled,
                        )}
                      >
                        <input
                          type="radio"
                          name={`${idPrefix}-explanation-language`}
                          value={option.code}
                          checked={selected}
                          onChange={() => handleLanguageSelect('explanationLanguage', option.code)}
                          disabled={explanationLanguageBusy}
                          className={styles.radioInput}
                        />
                        <span className={styles.optionLabel} lang={option.langTag}>
                          {option.nativeLabel}
                        </span>
                        <span className={styles.optionHint}>
                          {option.nativeLabel === option.label
                            ? profileSubCopy(locale, 'privacy.defaultHint')
                            : option.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}

            {effective.level ? (
              <fieldset className={styles.fieldset} disabled={levelBusy}>
                <legend className={styles.legend}>
                  {profileSubCopy(locale, 'privacy.explanationDepth')}
                </legend>
                <div className={styles.optionGrid}>
                  {PROFILE_LEVELS.map((option) => {
                    const selected = preferences.level === option.code;
                    const keys = levelCopyKeys[option.code];
                    return (
                      <label
                        key={option.code}
                        className={joinClasses(
                          styles.optionCard,
                          selected && styles.optionCardSelected,
                          levelBusy && styles.optionCardDisabled,
                        )}
                      >
                        <input
                          type="radio"
                          name={`${idPrefix}-level`}
                          value={option.code}
                          checked={selected}
                          onChange={() => handleLevelSelect(option.code)}
                          disabled={levelBusy}
                          className={styles.radioInput}
                        />
                        <span className={styles.optionLabel}>
                          {profileSubCopy(locale, keys.label)}
                        </span>
                        <span className={styles.optionHint}>
                          {profileSubCopy(locale, keys.desc)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}

            {effective.goals ? (
              <div className={styles.goalsBlock}>
                <div className={styles.goalHeader}>
                  <label htmlFor={goalInputId} className={styles.label}>
                    {profileSubCopy(locale, 'privacy.studyGoals')}
                  </label>
                  <span className={styles.counter}>
                    {goals.length}/{MAX_PROFILE_GOALS}
                  </span>
                </div>

                {goals.length > 0 ? (
                  <ul className={styles.goalList}>
                    {goals.map((goal, index) => (
                      <li key={`${goal}-${index}`} className={styles.goalChip}>
                        <span dir="auto">{goal}</span>
                        <button
                          type="button"
                          className={styles.goalRemoveButton}
                          onClick={() => handleRemoveGoal(index)}
                          disabled={goalsBusy}
                          aria-label={profileSubCopy(locale, 'privacy.removeGoalAria', { goal })}
                        >
                          <X size={15} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={styles.hint}>{profileSubCopy(locale, 'privacy.noGoals')}</p>
                )}

                <form className={styles.goalAddRow} onSubmit={handleAddGoal} noValidate>
                  <input
                    id={goalInputId}
                    type="text"
                    className={joinClasses(
                      styles.input,
                      goalDraftError ? styles.inputInvalid : undefined,
                    )}
                    value={goalDraft}
                    onChange={(event) => {
                      setGoalDraft(event.target.value);
                      if (goalDraftErrorCode) setGoalDraftErrorCode(null);
                    }}
                    disabled={goalsBusy || goals.length >= MAX_PROFILE_GOALS}
                    dir="auto"
                    enterKeyHint="done"
                    placeholder={profileSubCopy(locale, 'privacy.goalPlaceholder')}
                    aria-invalid={goalDraftError ? true : undefined}
                    aria-describedby={goalDraftError ? `${goalHintId} ${goalErrorId}` : goalHintId}
                  />
                  <button
                    type="submit"
                    className={joinClasses(styles.button, styles.buttonOutline)}
                    disabled={goalsBusy || goals.length >= MAX_PROFILE_GOALS}
                  >
                    <Plus size={16} aria-hidden="true" />
                    {profileSubCopy(locale, 'privacy.addGoal')}
                  </button>
                </form>

                <p id={goalHintId} className={styles.hint}>
                  {profileSubCopy(locale, 'privacy.goalHint', {
                    max: MAX_PROFILE_GOALS,
                    chars: MAX_GOAL_GRAPHEMES,
                  })}
                </p>

                {goalDraftError ? (
                  <p id={goalErrorId} className={styles.fieldError} role="alert">
                    {goalDraftError}
                  </p>
                ) : null}
              </div>
            ) : null}

            {effective.temporaryReading ||
            effective.clearOnSignOut ||
            effective.optInProgressSync ? (
              <div className={styles.toggleList}>
                {effective.temporaryReading ? (
                  <div className={styles.toggleRow}>
                    <div className={styles.toggleCopy}>
                      <span id={`${idPrefix}-temp-title`} className={styles.toggleTitle}>
                        {profileSubCopy(locale, 'privacy.tempReadingTitle')}
                      </span>
                      <p id={`${idPrefix}-temp-desc`} className={styles.toggleDescription}>
                        {profileSubCopy(locale, 'privacy.tempReadingDesc')}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(preferences.temporaryReading)}
                      aria-labelledby={`${idPrefix}-temp-title`}
                      aria-describedby={`${idPrefix}-temp-desc`}
                      className={styles.switchButton}
                      onClick={() => handleTogglePreference('temporaryReading')}
                      disabled={temporaryReadingBusy}
                    >
                      <span className={styles.switchDot} aria-hidden="true" />
                      <span>
                        {profileSubCopy(
                          locale,
                          preferences.temporaryReading ? 'privacy.on' : 'privacy.off',
                        )}
                      </span>
                    </button>
                  </div>
                ) : null}

                {effective.clearOnSignOut ? (
                  <div className={styles.toggleRow}>
                    <div className={styles.toggleCopy}>
                      <span id={`${idPrefix}-signout-title`} className={styles.toggleTitle}>
                        {profileSubCopy(locale, 'privacy.clearOnSignOutTitle')}
                      </span>
                      <p id={`${idPrefix}-signout-desc`} className={styles.toggleDescription}>
                        {profileSubCopy(locale, 'privacy.clearOnSignOutDesc')}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(preferences.clearOnSignOut)}
                      aria-labelledby={`${idPrefix}-signout-title`}
                      aria-describedby={`${idPrefix}-signout-desc`}
                      className={styles.switchButton}
                      onClick={() => handleTogglePreference('clearOnSignOut')}
                      disabled={clearOnSignOutBusy}
                    >
                      <span className={styles.switchDot} aria-hidden="true" />
                      <span>
                        {profileSubCopy(
                          locale,
                          preferences.clearOnSignOut ? 'privacy.on' : 'privacy.off',
                        )}
                      </span>
                    </button>
                  </div>
                ) : null}

                {effective.optInProgressSync ? (
                  <div className={styles.toggleRow}>
                    <div className={styles.toggleCopy}>
                      <span id={`${idPrefix}-sync-title`} className={styles.toggleTitle}>
                        {profileSubCopy(locale, 'privacy.syncTitle')}
                      </span>
                      <p id={`${idPrefix}-sync-desc`} className={styles.toggleDescription}>
                        {profileSubCopy(locale, 'privacy.syncDesc')}
                        {offline ? ` ${profileSubCopy(locale, 'privacy.unavailableOffline')}` : ''}
                      </p>
                      <ul className={styles.syncBoundaryList}>
                        <li className={styles.syncBoundaryItem}>
                          <strong>{profileSubCopy(locale, 'privacy.syncOnLabel')}</strong>{' '}
                          {profileSubCopy(locale, 'privacy.syncOnBody')}
                        </li>
                        <li className={styles.syncBoundaryItem}>
                          <strong>{profileSubCopy(locale, 'privacy.syncLocalLabel')}</strong>{' '}
                          {profileSubCopy(locale, 'privacy.syncLocalBody')}
                        </li>
                      </ul>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(preferences.optInProgressSync)}
                      aria-labelledby={`${idPrefix}-sync-title`}
                      aria-describedby={`${idPrefix}-sync-desc`}
                      className={styles.switchButton}
                      onClick={() => handleTogglePreference('optInProgressSync')}
                      disabled={progressSyncBusy || offline}
                    >
                      <span className={styles.switchDot} aria-hidden="true" />
                      <span>
                        {profileSubCopy(
                          locale,
                          preferences.optInProgressSync ? 'privacy.on' : 'privacy.off',
                        )}
                      </span>
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {effective.memory ? (
        <section
          className={styles.card}
          aria-labelledby={memoryHeadingId}
          aria-busy={memoryPauseBusy || memoryClearAllBusy}
        >
          <div className={styles.cardHeader}>
            <div className={styles.cardHeadingCopy}>
              <h2 id={memoryHeadingId} className={styles.cardTitle}>
                <BrainCircuit size={20} className={styles.cardTitleIcon} aria-hidden="true" />
                {profileSubCopy(locale, 'privacy.memoryTitle')}
              </h2>
              <p className={styles.cardDescription}>
                {profileSubCopy(locale, 'privacy.memoryDesc')}
                {memoryIsCloudAndOffline
                  ? ` ${profileSubCopy(locale, 'privacy.memoryOfflineNote')}`
                  : ''}
              </p>
            </div>
            <span className={joinClasses(styles.badge, memoryPaused && styles.badgePaused)}>
              {memoryPaused
                ? profileSubCopy(locale, 'privacy.memoryPausedBadge')
                : profileSubCopy(locale, 'privacy.memorySavedBadge', {
                    count: memoryItems.length,
                  })}
            </span>
          </div>

          {effective.memoryPause || (effective.memoryClearAll && memoryItems.length > 0) ? (
            <div className={styles.memoryToolbar}>
              {effective.memoryPause ? (
                <button
                  type="button"
                  className={joinClasses(styles.button, styles.buttonOutline)}
                  onClick={handleToggleMemoryPaused}
                  disabled={memoryPauseBusy || memoryIsCloudAndOffline}
                >
                  {memoryPauseBusy ? (
                    <Loader2 size={16} className={styles.spinner} aria-hidden="true" />
                  ) : memoryPaused ? (
                    <Play size={16} aria-hidden="true" />
                  ) : (
                    <Pause size={16} aria-hidden="true" />
                  )}
                  {memoryPaused
                    ? profileSubCopy(locale, 'privacy.resumeMemory')
                    : profileSubCopy(locale, 'privacy.pauseMemory')}
                </button>
              ) : null}

              {effective.memoryClearAll && memoryItems.length > 0 && !clearAllConfirmation ? (
                <button
                  type="button"
                  className={joinClasses(styles.button, styles.buttonDangerOutline)}
                  onClick={() =>
                    setLocalConfirm({ kind: 'clear-memory', stage: 1, acknowledged: false })
                  }
                  disabled={memoryClearAllBusy || memoryIsCloudAndOffline}
                >
                  <Trash2 size={16} aria-hidden="true" />
                  {profileSubCopy(locale, 'privacy.clearAllMemory')}
                </button>
              ) : null}
            </div>
          ) : null}

          {effective.memoryClearAll && clearAllConfirmation ? (
            <div
              className={styles.confirmBox}
              role="group"
              aria-label={profileSubCopy(locale, 'privacy.clearAllAria')}
            >
              <span className={styles.confirmStepMeta}>
                {profileSubCopy(locale, 'privacy.stepOf', {
                  step: clearAllConfirmation.stage === 2 ? '2' : '1',
                })}
              </span>
              <h3 className={styles.confirmTitle}>
                {profileSubCopy(locale, 'privacy.clearAllTitle')}
              </h3>
              {clearAllConfirmation.stage === 2 ? (
                <>
                  <p className={styles.confirmBody}>
                    {profileSubCopy(
                      locale,
                      memoryItems.length === 1
                        ? 'privacy.clearAllBody2One'
                        : 'privacy.clearAllBody2Other',
                      { count: memoryItems.length },
                    )}
                  </p>
                  <label className={styles.ackRow}>
                    <input
                      type="checkbox"
                      className={styles.ackCheckbox}
                      checked={Boolean(clearAllConfirmation.acknowledged)}
                      disabled={memoryClearAllBusy}
                      onChange={(event) =>
                        setLocalConfirm({
                          kind: 'clear-memory',
                          stage: 2,
                          acknowledged: event.target.checked,
                        })
                      }
                    />
                    <span className={styles.ackText}>
                      {profileSubCopy(locale, 'privacy.clearAllAck')}
                    </span>
                  </label>
                  <div className={styles.confirmActions}>
                    <button
                      type="button"
                      className={joinClasses(styles.button, styles.buttonDanger)}
                      onClick={handleConfirmClearAll}
                      disabled={
                        memoryClearAllBusy ||
                        memoryIsCloudAndOffline ||
                        !clearAllConfirmation.acknowledged
                      }
                    >
                      {memoryClearAllBusy ? (
                        <Loader2 size={16} className={styles.spinner} aria-hidden="true" />
                      ) : (
                        <Trash2 size={16} aria-hidden="true" />
                      )}
                      {memoryClearAllBusy
                        ? profileSubCopy(locale, 'privacy.clearingMemory')
                        : profileSubCopy(locale, 'privacy.confirmClearAll')}
                    </button>
                    <button
                      type="button"
                      className={joinClasses(styles.button, styles.buttonQuiet)}
                      onClick={clearConfirmation}
                      disabled={memoryClearAllBusy}
                    >
                      {profileSubCopy(locale, 'privacy.cancel')}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className={styles.confirmBody}>
                    {profileSubCopy(locale, 'privacy.clearAllBody1')}
                  </p>
                  <div className={styles.confirmActions}>
                    <button
                      type="button"
                      className={joinClasses(styles.button, styles.buttonDangerOutline)}
                      onClick={() =>
                        setLocalConfirm({ kind: 'clear-memory', stage: 2, acknowledged: false })
                      }
                      disabled={memoryClearAllBusy || memoryIsCloudAndOffline}
                    >
                      {profileSubCopy(locale, 'privacy.continueFinal')}
                    </button>
                    <button
                      type="button"
                      className={joinClasses(styles.button, styles.buttonQuiet)}
                      onClick={clearConfirmation}
                      disabled={memoryClearAllBusy}
                    >
                      {profileSubCopy(locale, 'privacy.cancel')}
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : null}

          {memoryItems.length === 0 ? (
            <div className={styles.emptyNotice}>
              {profileSubCopy(locale, 'privacy.memoryEmpty')}
            </div>
          ) : (
            <ul className={styles.memoryList}>
              {memoryItems.map((item) => {
                const isEditing = editingItemId === item.id;
                const itemEditBusy = isOperationBusy(busy, 'memoryEdit', item.id);
                const itemForgetBusy = isOperationBusy(busy, 'memoryForget', item.id);
                const itemForgetConfirm = forgetConfirmation?.itemId === item.id;
                const canEditItem = effective.memoryEdit && item.editable !== false;
                const draftCheck = validateMemoryValue(memoryDraft);
                const editInputId = `${idPrefix}-mem-${item.id}`;
                const editErrorId = `${idPrefix}-mem-err-${item.id}`;

                return (
                  <li
                    key={item.id}
                    className={joinClasses(
                      styles.memoryItem,
                      memoryPaused && styles.memoryItemPaused,
                    )}
                  >
                    <div className={styles.memoryItemHeader}>
                      <span className={styles.memoryLabel} dir="auto">
                        {item.label}
                      </span>
                      {item.updatedAt ? (
                        <span className={styles.memoryDate}>{item.updatedAt}</span>
                      ) : null}
                    </div>

                    {isEditing ? (
                      <form
                        className={styles.editForm}
                        onSubmit={(event) => submitMemoryEdit(event, item.id)}
                        noValidate
                      >
                        <div className={styles.goalHeader}>
                          <label htmlFor={editInputId} className={styles.label}>
                            {profileSubCopy(locale, 'privacy.editMemoryLabel')}
                          </label>
                          <span
                            className={joinClasses(
                              styles.counter,
                              draftCheck.graphemes > MAX_MEMORY_VALUE_GRAPHEMES &&
                                styles.counterOver,
                            )}
                          >
                            {draftCheck.graphemes}/{MAX_MEMORY_VALUE_GRAPHEMES}
                          </span>
                        </div>
                        <textarea
                          id={editInputId}
                          className={joinClasses(
                            styles.textarea,
                            memoryDraftDirty && !draftCheck.ok ? styles.inputInvalid : undefined,
                          )}
                          value={memoryDraft}
                          onChange={(event) => {
                            setMemoryDraft(event.target.value);
                            setMemoryDraftDirty(true);
                          }}
                          disabled={itemEditBusy || memoryIsCloudAndOffline}
                          dir="auto"
                          aria-invalid={memoryDraftDirty && !draftCheck.ok ? true : undefined}
                          aria-describedby={
                            memoryDraftDirty && !draftCheck.ok ? editErrorId : undefined
                          }
                        />
                        {memoryDraftDirty && !draftCheck.ok ? (
                          <p id={editErrorId} className={styles.fieldError} role="alert">
                            {memoryErrorMessage(locale, draftCheck.code)}
                          </p>
                        ) : null}
                        <div className={styles.memoryActions}>
                          <button
                            type="submit"
                            className={joinClasses(styles.button, styles.buttonPrimary)}
                            disabled={itemEditBusy || memoryIsCloudAndOffline || !draftCheck.ok}
                          >
                            {itemEditBusy ? (
                              <Loader2 size={16} className={styles.spinner} aria-hidden="true" />
                            ) : (
                              <Check size={16} aria-hidden="true" />
                            )}
                            {itemEditBusy
                              ? profileSubCopy(locale, 'privacy.saving')
                              : profileSubCopy(locale, 'privacy.saveMemory')}
                          </button>
                          <button
                            type="button"
                            className={joinClasses(styles.button, styles.buttonQuiet)}
                            onClick={cancelEditingMemory}
                            disabled={itemEditBusy}
                          >
                            {profileSubCopy(locale, 'privacy.cancel')}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <p className={styles.memoryValue} dir="auto">
                          {item.value}
                        </p>

                        {itemForgetConfirm ? (
                          <div
                            className={styles.confirmBox}
                            role="group"
                            aria-label={profileSubCopy(locale, 'privacy.forgetAria', {
                              label: item.label,
                            })}
                          >
                            <p className={styles.confirmBody}>
                              {profileSubCopy(locale, 'privacy.forgetBodyPrefix')}
                              <span dir="auto">{item.label}</span>
                              {profileSubCopy(locale, 'privacy.forgetBodySuffix')}
                            </p>
                            <div className={styles.confirmActions}>
                              <button
                                type="button"
                                className={joinClasses(styles.button, styles.buttonDanger)}
                                onClick={() => handleConfirmForget(item.id)}
                                disabled={itemForgetBusy || memoryIsCloudAndOffline}
                              >
                                {itemForgetBusy ? (
                                  <Loader2
                                    size={16}
                                    className={styles.spinner}
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Trash2 size={16} aria-hidden="true" />
                                )}
                                {itemForgetBusy
                                  ? profileSubCopy(locale, 'privacy.forgetting')
                                  : profileSubCopy(locale, 'privacy.confirmForget')}
                              </button>
                              <button
                                type="button"
                                className={joinClasses(styles.button, styles.buttonQuiet)}
                                onClick={clearConfirmation}
                                disabled={itemForgetBusy}
                              >
                                {profileSubCopy(locale, 'privacy.cancel')}
                              </button>
                            </div>
                          </div>
                        ) : canEditItem || effective.memoryForget ? (
                          <div className={styles.memoryActions}>
                            {canEditItem ? (
                              <button
                                type="button"
                                className={joinClasses(styles.button, styles.buttonOutline)}
                                onClick={() => startEditingMemory(item)}
                                disabled={itemEditBusy || memoryIsCloudAndOffline}
                              >
                                <Pencil size={15} aria-hidden="true" />
                                {profileSubCopy(locale, 'privacy.edit')}
                              </button>
                            ) : null}
                            {effective.memoryForget ? (
                              <button
                                type="button"
                                className={joinClasses(styles.button, styles.buttonDangerOutline)}
                                onClick={() => {
                                  cancelEditingMemory();
                                  setLocalConfirm({
                                    kind: 'forget-memory',
                                    itemId: item.id,
                                    stage: 1,
                                  });
                                }}
                                disabled={itemForgetBusy || memoryIsCloudAndOffline}
                              >
                                <Trash2 size={15} aria-hidden="true" />
                                {profileSubCopy(locale, 'privacy.forget')}
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {effective.hasDataSection ? (
        <section
          className={styles.card}
          aria-labelledby={dataHeadingId}
          aria-busy={localExportBusy || localEraseBusy || accountDeletionBusy}
        >
          <div className={styles.cardHeader}>
            <div className={styles.cardHeadingCopy}>
              <h2 id={dataHeadingId} className={styles.cardTitle}>
                <ShieldAlert size={20} className={styles.cardTitleIcon} aria-hidden="true" />
                {profileSubCopy(locale, 'privacy.dataTitle')}
              </h2>
              <p className={styles.cardDescription}>
                {profileSubCopy(locale, 'privacy.dataDesc')}
              </p>
            </div>
          </div>

          <div className={styles.dataGrid}>
            {effective.localExport ? (
              <div className={styles.dataRow}>
                <div className={styles.dataRowHeader}>
                  <div className={styles.dataRowCopy}>
                    <span className={styles.scopeTag}>
                      {profileSubCopy(locale, 'privacy.thisDeviceOnly')}
                    </span>
                    <h3 className={styles.dataRowTitle}>
                      {profileSubCopy(locale, 'privacy.exportTitle')}
                    </h3>
                    <p className={styles.dataRowBody}>
                      {profileSubCopy(locale, 'privacy.exportDesc')}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={joinClasses(styles.button, styles.buttonOutline)}
                    onClick={handleExportLocal}
                    disabled={localExportBusy}
                  >
                    {localExportBusy ? (
                      <Loader2 size={16} className={styles.spinner} aria-hidden="true" />
                    ) : (
                      <Download size={16} aria-hidden="true" />
                    )}
                    {localExportBusy
                      ? profileSubCopy(locale, 'privacy.exporting')
                      : profileSubCopy(locale, 'privacy.exportBtn')}
                  </button>
                </div>
              </div>
            ) : null}

            {effective.localErase ? (
              <div className={joinClasses(styles.dataRow, styles.dataRowDanger)}>
                <div className={styles.dataRowHeader}>
                  <div className={styles.dataRowCopy}>
                    <span className={styles.scopeTag}>
                      {profileSubCopy(locale, 'privacy.thisDeviceOnly')}
                    </span>
                    <h3 className={joinClasses(styles.dataRowTitle, styles.dataRowTitleDanger)}>
                      {profileSubCopy(locale, 'privacy.eraseTitle')}
                    </h3>
                    <p className={styles.dataRowBody}>
                      {profileSubCopy(locale, 'privacy.eraseDescPre')}
                      <strong>{profileSubCopy(locale, 'privacy.eraseDescStrong')}</strong>
                      {profileSubCopy(locale, 'privacy.eraseDescPost')}
                    </p>
                  </div>
                  {!localEraseConfirmation ? (
                    <button
                      type="button"
                      className={joinClasses(styles.button, styles.buttonDangerOutline)}
                      onClick={() =>
                        setLocalConfirm({ kind: 'local-erase', stage: 1, acknowledged: false })
                      }
                      disabled={localEraseBusy}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                      {profileSubCopy(locale, 'privacy.eraseTitle')}
                    </button>
                  ) : null}
                </div>

                {localEraseConfirmation ? (
                  <div
                    className={styles.confirmBox}
                    role="group"
                    aria-label={profileSubCopy(locale, 'privacy.eraseAria')}
                  >
                    <span className={styles.confirmStepMeta}>
                      {profileSubCopy(locale, 'privacy.stepOf', {
                        step: localEraseConfirmation.stage === 2 ? '2' : '1',
                      })}
                    </span>
                    <h4 className={styles.confirmTitle}>
                      {profileSubCopy(locale, 'privacy.eraseConfirmTitle')}
                    </h4>
                    <ul className={styles.confirmList}>
                      <li>{profileSubCopy(locale, 'privacy.eraseList1')}</li>
                      <li>{profileSubCopy(locale, 'privacy.eraseList2')}</li>
                      {effective.localExport ? (
                        <li>{profileSubCopy(locale, 'privacy.eraseList3')}</li>
                      ) : null}
                    </ul>

                    {localEraseConfirmation.stage === 2 ? (
                      <>
                        <label className={styles.ackRow}>
                          <input
                            type="checkbox"
                            className={styles.ackCheckbox}
                            checked={Boolean(localEraseConfirmation.acknowledged)}
                            disabled={localEraseBusy}
                            onChange={(event) =>
                              setLocalConfirm({
                                kind: 'local-erase',
                                stage: 2,
                                acknowledged: event.target.checked,
                              })
                            }
                          />
                          <span className={styles.ackText}>
                            {profileSubCopy(locale, 'privacy.eraseAck')}
                          </span>
                        </label>
                        <div className={styles.confirmActions}>
                          <button
                            type="button"
                            className={joinClasses(styles.button, styles.buttonDanger)}
                            onClick={handleConfirmLocalErase}
                            disabled={localEraseBusy || !localEraseConfirmation.acknowledged}
                          >
                            {localEraseBusy ? (
                              <Loader2 size={16} className={styles.spinner} aria-hidden="true" />
                            ) : (
                              <Trash2 size={16} aria-hidden="true" />
                            )}
                            {localEraseBusy
                              ? profileSubCopy(locale, 'privacy.removing')
                              : profileSubCopy(locale, 'privacy.confirmErase')}
                          </button>
                          <button
                            type="button"
                            className={joinClasses(styles.button, styles.buttonQuiet)}
                            onClick={clearConfirmation}
                            disabled={localEraseBusy}
                          >
                            {profileSubCopy(locale, 'privacy.cancel')}
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className={styles.confirmActions}>
                        <button
                          type="button"
                          className={joinClasses(styles.button, styles.buttonDangerOutline)}
                          onClick={() =>
                            setLocalConfirm({ kind: 'local-erase', stage: 2, acknowledged: false })
                          }
                          disabled={localEraseBusy}
                        >
                          {profileSubCopy(locale, 'privacy.continueFinal')}
                        </button>
                        <button
                          type="button"
                          className={joinClasses(styles.button, styles.buttonQuiet)}
                          onClick={clearConfirmation}
                          disabled={localEraseBusy}
                        >
                          {profileSubCopy(locale, 'privacy.cancel')}
                        </button>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}

            {effective.accountDeletion ? (
              <div className={joinClasses(styles.dataRow, styles.dataRowDanger)}>
                <div className={styles.dataRowHeader}>
                  <div className={styles.dataRowCopy}>
                    <span className={joinClasses(styles.scopeTag, styles.scopeTagCloud)}>
                      {profileSubCopy(locale, 'privacy.cloudAccount')}
                    </span>
                    <h3 className={joinClasses(styles.dataRowTitle, styles.dataRowTitleDanger)}>
                      {profileSubCopy(locale, 'privacy.deleteAccountTitle')}
                    </h3>
                    <p className={styles.dataRowBody}>
                      {profileSubCopy(locale, 'privacy.deleteAccountDesc')}
                      {effective.localErase
                        ? ` ${profileSubCopy(locale, 'privacy.deleteAccountLocalNote')}`
                        : ''}
                      {offline ? ` ${profileSubCopy(locale, 'privacy.unavailableOffline')}` : ''}
                      {reauthRequired
                        ? ` ${profileSubCopy(locale, 'privacy.deleteAccountReauthNote')}`
                        : ''}
                    </p>
                  </div>
                  {!accountDeletionConfirmation ? (
                    <button
                      type="button"
                      className={joinClasses(styles.button, styles.buttonDangerOutline)}
                      onClick={() =>
                        setLocalConfirm({
                          kind: 'account-deletion',
                          stage: 1,
                          acknowledged: false,
                        })
                      }
                      disabled={accountDeletionBusy || offline || reauthRequired}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                      {profileSubCopy(locale, 'privacy.deleteAccountTitle')}
                    </button>
                  ) : null}
                </div>

                {accountDeletionConfirmation ? (
                  <div
                    className={styles.confirmBox}
                    role="group"
                    aria-label={profileSubCopy(locale, 'privacy.deleteAria')}
                  >
                    <span className={styles.confirmStepMeta}>
                      {profileSubCopy(locale, 'privacy.stepOf', {
                        step: accountDeletionConfirmation.stage === 2 ? '2' : '1',
                      })}
                    </span>
                    <h4 className={styles.confirmTitle}>
                      {profileSubCopy(locale, 'privacy.deleteConfirmTitle')}
                    </h4>
                    <ul className={styles.confirmList}>
                      <li>{profileSubCopy(locale, 'privacy.deleteList1')}</li>
                      <li>
                        {profileSubCopy(locale, 'privacy.deleteList2Pre')}
                        <strong>{profileSubCopy(locale, 'privacy.deleteList2Strong')}</strong>
                        {profileSubCopy(locale, 'privacy.deleteList2Post')}
                      </li>
                      <li>{profileSubCopy(locale, 'privacy.deleteList3')}</li>
                    </ul>

                    {accountDeletionConfirmation.stage === 2 ? (
                      <>
                        <label className={styles.ackRow}>
                          <input
                            type="checkbox"
                            className={styles.ackCheckbox}
                            checked={Boolean(accountDeletionConfirmation.acknowledged)}
                            disabled={accountDeletionBusy || offline || reauthRequired}
                            onChange={(event) =>
                              setLocalConfirm({
                                kind: 'account-deletion',
                                stage: 2,
                                acknowledged: event.target.checked,
                              })
                            }
                          />
                          <span className={styles.ackText}>
                            {profileSubCopy(locale, 'privacy.deleteAck')}
                          </span>
                        </label>
                        <div className={styles.confirmActions}>
                          <button
                            type="button"
                            className={joinClasses(styles.button, styles.buttonDanger)}
                            onClick={handleConfirmAccountDeletion}
                            disabled={
                              accountDeletionBusy ||
                              offline ||
                              reauthRequired ||
                              !accountDeletionConfirmation.acknowledged
                            }
                          >
                            {accountDeletionBusy ? (
                              <Loader2 size={16} className={styles.spinner} aria-hidden="true" />
                            ) : (
                              <Trash2 size={16} aria-hidden="true" />
                            )}
                            {accountDeletionBusy
                              ? profileSubCopy(locale, 'privacy.requestingDeletion')
                              : profileSubCopy(locale, 'privacy.requestDeletion')}
                          </button>
                          <button
                            type="button"
                            className={joinClasses(styles.button, styles.buttonQuiet)}
                            onClick={clearConfirmation}
                            disabled={accountDeletionBusy}
                          >
                            {profileSubCopy(locale, 'privacy.cancel')}
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className={styles.confirmActions}>
                        <button
                          type="button"
                          className={joinClasses(styles.button, styles.buttonDangerOutline)}
                          onClick={() =>
                            setLocalConfirm({
                              kind: 'account-deletion',
                              stage: 2,
                              acknowledged: false,
                            })
                          }
                          disabled={accountDeletionBusy || offline || reauthRequired}
                        >
                          {profileSubCopy(locale, 'privacy.continueFinal')}
                        </button>
                        <button
                          type="button"
                          className={joinClasses(styles.button, styles.buttonQuiet)}
                          onClick={clearConfirmation}
                          disabled={accountDeletionBusy}
                        >
                          {profileSubCopy(locale, 'privacy.cancel')}
                        </button>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
