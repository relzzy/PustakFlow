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
import styles from './privacy-view.module.css';

export type PrivacyProps = {
  state: PrivacyState;
  scopeKey: string;
  capabilities: PrivacyCapabilities;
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

export function PrivacyView(props: PrivacyProps) {
  const headingId = useId();

  if (props.state === 'pending') {
    return (
      <div className={styles.root} data-privacy-state="pending">
        <section className={styles.card} aria-labelledby={headingId} aria-busy="true">
          <div className={styles.cardHeader}>
            <div className={styles.cardHeadingCopy}>
              <h2 id={headingId} className={styles.cardTitle}>
                <ShieldAlert size={20} className={styles.cardTitleIcon} aria-hidden="true" />
                Privacy, memory &amp; data
              </h2>
              <p className={styles.cardDescription}>
                Checking your session before showing memory items and privacy controls.
              </p>
            </div>
          </div>

          <div className={styles.pendingPanel} role="status" aria-live="polite">
            <p className={styles.pendingText}>
              <Loader2 size={16} className={styles.spinner} aria-hidden="true" />
              Checking your session before loading privacy controls…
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
  const [goalDraftError, setGoalDraftError] = useState<string | null>(null);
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
  const interfaceLanguageBusy =
    isOperationBusy(busy, 'interfaceLanguage') || isOperationBusy(busy, 'preferences');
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

  function clearConfirmation() {
    setLocalConfirm(null);
    onCancelConfirmation?.();
  }

  function handleLanguageSelect(
    key: 'interfaceLanguage' | 'explanationLanguage',
    code: ProfileLanguage,
  ) {
    if (!onChangePreferences) return;
    const isBusy = key === 'interfaceLanguage' ? interfaceLanguageBusy : explanationLanguageBusy;
    if (isBusy) return;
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
      setGoalDraftError(itemCheck.message);
      return;
    }
    const nextGoals = [...goals, itemCheck.value];
    const listCheck = validateProfileGoals(nextGoals);
    if (!listCheck.ok) {
      setGoalDraftError(listCheck.message);
      return;
    }
    setGoalDraftError(null);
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

  if (!effective.hasAnyControl && !hasError && !lastResult) {
    return null;
  }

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
              <span className={styles.bannerTitle}>You are offline</span>
              <p className={styles.bannerText}>
                Device-local controls remain available. Cloud actions such as progress sync and
                account deletion are paused until you reconnect.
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
              <span className={styles.bannerTitle}>Re-authentication required</span>
              <p className={styles.bannerText}>
                For your protection, confirm your sign-in again before requesting account deletion.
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
                Re-authenticate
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
                {error.partial ? 'Partial failure — some changes did not finish' : 'Action could not be completed'}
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
                Retry
              </button>
            ) : null}
            {onDismissError ? (
              <button
                type="button"
                className={joinClasses(styles.button, styles.buttonQuiet)}
                onClick={onDismissError}
              >
                Dismiss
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
                ? 'Confirmed'
                : lastResult.status === 'pending-host'
                  ? 'Waiting for confirmation'
                  : lastResult.status === 'partial'
                    ? 'Partially completed'
                    : 'Cancelled'}
            </span>
            <span>{lastResult.message}</span>
            {lastResult.timestamp ? (
              <span className={styles.resultMeta}>{lastResult.timestamp}</span>
            ) : null}
          </div>
        </div>
      ) : null}

      {effective.hasPreferencesSection ? (
        <section
          className={styles.card}
          aria-labelledby={prefsHeadingId}
          aria-busy={
            interfaceLanguageBusy ||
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
                Reading preferences &amp; privacy choices
              </h2>
              <p className={styles.cardDescription}>
                Control how PustakFlow speaks to you, what counts as temporary reading, and what
                stays on this device.
              </p>
            </div>
          </div>

          <div className={styles.sectionGrid}>
            {effective.interfaceLanguage ? (
              <fieldset className={styles.fieldset} disabled={interfaceLanguageBusy}>
                <legend className={styles.legend}>Interface language</legend>
                <div className={styles.optionGrid}>
                  {PROFILE_LANGUAGES.map((option) => {
                    const selected = preferences.interfaceLanguage === option.code;
                    return (
                      <label
                        key={option.code}
                        className={joinClasses(
                          styles.optionCard,
                          selected && styles.optionCardSelected,
                          interfaceLanguageBusy && styles.optionCardDisabled,
                        )}
                      >
                        <input
                          type="radio"
                          name={`${idPrefix}-interface-language`}
                          value={option.code}
                          checked={selected}
                          onChange={() => handleLanguageSelect('interfaceLanguage', option.code)}
                          disabled={interfaceLanguageBusy}
                          className={styles.radioInput}
                        />
                        <span className={styles.optionLabel} lang={option.langTag}>
                          {option.nativeLabel}
                        </span>
                        <span className={styles.optionHint}>
                          {option.nativeLabel === option.label ? 'Default' : option.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}

            {effective.explanationLanguage ? (
              <fieldset className={styles.fieldset} disabled={explanationLanguageBusy}>
                <legend className={styles.legend}>Explanation language</legend>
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
                          {option.nativeLabel === option.label ? 'Default' : option.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}

            {effective.level ? (
              <fieldset className={styles.fieldset} disabled={levelBusy}>
                <legend className={styles.legend}>Explanation depth</legend>
                <div className={styles.optionGrid}>
                  {PROFILE_LEVELS.map((option) => {
                    const selected = preferences.level === option.code;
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
                        <span className={styles.optionLabel}>{option.label}</span>
                        <span className={styles.optionHint}>{option.description}</span>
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
                    Study goals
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
                          aria-label={`Remove goal: ${goal}`}
                        >
                          <X size={15} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={styles.hint}>No study goals added yet.</p>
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
                      if (goalDraftError) setGoalDraftError(null);
                    }}
                    disabled={goalsBusy || goals.length >= MAX_PROFILE_GOALS}
                    dir="auto"
                    enterKeyHint="done"
                    placeholder="Add a goal (e.g. Read 2 chapters a week)"
                    aria-invalid={goalDraftError ? true : undefined}
                    aria-describedby={goalDraftError ? `${goalHintId} ${goalErrorId}` : goalHintId}
                  />
                  <button
                    type="submit"
                    className={joinClasses(styles.button, styles.buttonOutline)}
                    disabled={goalsBusy || goals.length >= MAX_PROFILE_GOALS}
                  >
                    <Plus size={16} aria-hidden="true" />
                    Add goal
                  </button>
                </form>

                <p id={goalHintId} className={styles.hint}>
                  Up to {MAX_PROFILE_GOALS} goals, each within {MAX_GOAL_GRAPHEMES} characters.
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
                        Temporary reading
                      </span>
                      <p id={`${idPrefix}-temp-desc`} className={styles.toggleDescription}>
                        While turned on, new reading activity will not be added to Smriti memory.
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
                      <span>{preferences.temporaryReading ? 'On' : 'Off'}</span>
                    </button>
                  </div>
                ) : null}

                {effective.clearOnSignOut ? (
                  <div className={styles.toggleRow}>
                    <div className={styles.toggleCopy}>
                      <span id={`${idPrefix}-signout-title`} className={styles.toggleTitle}>
                        Clear on sign-out
                      </span>
                      <p id={`${idPrefix}-signout-desc`} className={styles.toggleDescription}>
                        Removes device-local reading data from this browser when you sign out.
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
                      <span>{preferences.clearOnSignOut ? 'On' : 'Off'}</span>
                    </button>
                  </div>
                ) : null}

                {effective.optInProgressSync ? (
                  <div className={styles.toggleRow}>
                    <div className={styles.toggleCopy}>
                      <span id={`${idPrefix}-sync-title`} className={styles.toggleTitle}>
                        Opt-in progress sync
                      </span>
                      <p id={`${idPrefix}-sync-desc`} className={styles.toggleDescription}>
                        Choose whether reading progress milestones sync to your signed-in account.
                        {offline ? ' Unavailable while offline.' : ''}
                      </p>
                      <ul className={styles.syncBoundaryList}>
                        <li className={styles.syncBoundaryItem}>
                          <strong>Syncs when on:</strong> study preferences and reading progress
                          milestones.
                        </li>
                        <li className={styles.syncBoundaryItem}>
                          <strong>Stays device-local:</strong> imported books, PDFs, raw text, and
                          private notes.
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
                      <span>{preferences.optInProgressSync ? 'On' : 'Off'}</span>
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
                What Smriti remembers
              </h2>
              <p className={styles.cardDescription}>
                Review, edit, pause, or forget the study context Smriti uses to adapt guidance.
                {memoryIsCloudAndOffline ? ' Memory changes are paused while offline.' : ''}
              </p>
            </div>
            <span className={joinClasses(styles.badge, memoryPaused && styles.badgePaused)}>
              {memoryPaused ? 'Memory paused' : `${memoryItems.length} saved`}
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
                  {memoryPaused ? 'Resume memory' : 'Pause memory'}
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
                  Clear all memory
                </button>
              ) : null}
            </div>
          ) : null}

          {effective.memoryClearAll && clearAllConfirmation ? (
            <div
              className={styles.confirmBox}
              role="group"
              aria-label="Confirm clearing all Smriti memory"
            >
              <span className={styles.confirmStepMeta}>
                Step {clearAllConfirmation.stage === 2 ? '2' : '1'} of 2
              </span>
              <h3 className={styles.confirmTitle}>Clear all Smriti memory?</h3>
              {clearAllConfirmation.stage === 2 ? (
                <>
                  <p className={styles.confirmBody}>
                    This will ask to forget all {memoryItems.length} saved Smriti memory item
                    {memoryItems.length === 1 ? '' : 's'}. Your books, PDFs, and notes are not
                    removed by this action.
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
                      I understand this clears all saved Smriti memory items.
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
                      {memoryClearAllBusy ? 'Clearing memory…' : 'Confirm clear all memory'}
                    </button>
                    <button
                      type="button"
                      className={joinClasses(styles.button, styles.buttonQuiet)}
                      onClick={clearConfirmation}
                      disabled={memoryClearAllBusy}
                    >
                      Cancel
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className={styles.confirmBody}>
                    Clearing removes everything listed in &ldquo;What Smriti remembers&rdquo;. Your
                    local books, PDFs, and notes stay untouched.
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
                      Continue to final step
                    </button>
                    <button
                      type="button"
                      className={joinClasses(styles.button, styles.buttonQuiet)}
                      onClick={clearConfirmation}
                      disabled={memoryClearAllBusy}
                    >
                      Cancel
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : null}

          {memoryItems.length === 0 ? (
            <div className={styles.emptyNotice}>
              Smriti is not holding any saved memory items right now.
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
                            Edit memory note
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
                            {draftCheck.message}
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
                            {itemEditBusy ? 'Saving…' : 'Save memory'}
                          </button>
                          <button
                            type="button"
                            className={joinClasses(styles.button, styles.buttonQuiet)}
                            onClick={cancelEditingMemory}
                            disabled={itemEditBusy}
                          >
                            Cancel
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
                            aria-label={`Confirm forgetting ${item.label}`}
                          >
                            <p className={styles.confirmBody}>
                              Forget &ldquo;<span dir="auto">{item.label}</span>&rdquo;? Smriti will
                              stop using this item once confirmed.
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
                                {itemForgetBusy ? 'Forgetting…' : 'Confirm forget'}
                              </button>
                              <button
                                type="button"
                                className={joinClasses(styles.button, styles.buttonQuiet)}
                                onClick={clearConfirmation}
                                disabled={itemForgetBusy}
                              >
                                Cancel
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
                                Edit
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
                                Forget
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
                Export &amp; deletion
              </h2>
              <p className={styles.cardDescription}>
                Device-local data and your signed-in account are managed separately so you always
                know what each action affects.
              </p>
            </div>
          </div>

          <div className={styles.dataGrid}>
            {effective.localExport ? (
              <div className={styles.dataRow}>
                <div className={styles.dataRowHeader}>
                  <div className={styles.dataRowCopy}>
                    <span className={styles.scopeTag}>This device only</span>
                    <h3 className={styles.dataRowTitle}>Export local reading data</h3>
                    <p className={styles.dataRowBody}>
                      Download a copy of the reading data and notes stored on this device. Works
                      offline.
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
                    {localExportBusy ? 'Exporting…' : 'Export local data'}
                  </button>
                </div>
              </div>
            ) : null}

            {effective.localErase ? (
              <div className={joinClasses(styles.dataRow, styles.dataRowDanger)}>
                <div className={styles.dataRowHeader}>
                  <div className={styles.dataRowCopy}>
                    <span className={styles.scopeTag}>This device only</span>
                    <h3 className={joinClasses(styles.dataRowTitle, styles.dataRowTitleDanger)}>
                      Remove from this device
                    </h3>
                    <p className={styles.dataRowBody}>
                      Erases books, PDFs, notes, reading progress, and local preferences from this
                      browser. Does <strong>not</strong> delete your cloud account or signed-in
                      preferences.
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
                      Remove from this device
                    </button>
                  ) : null}
                </div>

                {localEraseConfirmation ? (
                  <div
                    className={styles.confirmBox}
                    role="group"
                    aria-label="Confirm removing data from this device"
                  >
                    <span className={styles.confirmStepMeta}>
                      Step {localEraseConfirmation.stage === 2 ? '2' : '1'} of 2
                    </span>
                    <h4 className={styles.confirmTitle}>Remove local data from this device?</h4>
                    <ul className={styles.confirmList}>
                      <li>Removes local books, PDFs, notes, and reading progress in this browser.</li>
                      <li>Does not delete your signed-in cloud account.</li>
                      {effective.localExport ? (
                        <li>Consider exporting local data first if you want a backup.</li>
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
                            I understand this removes data from this device only and does not delete
                            my cloud account.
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
                            {localEraseBusy ? 'Removing…' : 'Confirm remove from this device'}
                          </button>
                          <button
                            type="button"
                            className={joinClasses(styles.button, styles.buttonQuiet)}
                            onClick={clearConfirmation}
                            disabled={localEraseBusy}
                          >
                            Cancel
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
                          Continue to final step
                        </button>
                        <button
                          type="button"
                          className={joinClasses(styles.button, styles.buttonQuiet)}
                          onClick={clearConfirmation}
                          disabled={localEraseBusy}
                        >
                          Cancel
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
                      Cloud account
                    </span>
                    <h3 className={joinClasses(styles.dataRowTitle, styles.dataRowTitleDanger)}>
                      Delete my account
                    </h3>
                    <p className={styles.dataRowBody}>
                      Requests permanent deletion of your signed-in account and cloud-stored
                      preferences. Your account is not deleted until the server confirms the
                      request.
                      {effective.localErase
                        ? ' Device-local books and notes are cleared separately with "Remove from this device".'
                        : ''}
                      {offline ? ' Unavailable while offline.' : ''}
                      {reauthRequired ? ' Re-authentication required before proceeding.' : ''}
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
                      Delete my account
                    </button>
                  ) : null}
                </div>

                {accountDeletionConfirmation ? (
                  <div
                    className={styles.confirmBox}
                    role="group"
                    aria-label="Confirm requesting account deletion"
                  >
                    <span className={styles.confirmStepMeta}>
                      Step {accountDeletionConfirmation.stage === 2 ? '2' : '1'} of 2
                    </span>
                    <h4 className={styles.confirmTitle}>Request permanent account deletion?</h4>
                    <ul className={styles.confirmList}>
                      <li>
                        Submits a deletion request for your signed-in account and cloud preferences.
                      </li>
                      <li>
                        Deletion is <strong>not</strong> complete until confirmation arrives from
                        the server.
                      </li>
                      <li>
                        Does not automatically erase device-local files in this browser unless you
                        remove them separately.
                      </li>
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
                            I understand this requests permanent account deletion and cannot be
                            undone once confirmed.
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
                              ? 'Requesting deletion…'
                              : 'Request account deletion'}
                          </button>
                          <button
                            type="button"
                            className={joinClasses(styles.button, styles.buttonQuiet)}
                            onClick={clearConfirmation}
                            disabled={accountDeletionBusy}
                          >
                            Cancel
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
                          Continue to final step
                        </button>
                        <button
                          type="button"
                          className={joinClasses(styles.button, styles.buttonQuiet)}
                          onClick={clearConfirmation}
                          disabled={accountDeletionBusy}
                        >
                          Cancel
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
