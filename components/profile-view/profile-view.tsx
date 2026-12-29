'use client';

import Link from 'next/link';
import { useId, type FormEvent, type ReactNode } from 'react';
import {
  AlertCircle,
  Loader2,
  LogIn,
  LogOut,
  RotateCcw,
  Save,
  UserRound,
} from 'lucide-react';
import {
  getLanguageLabel,
  getProfileControls,
  MAX_DISPLAY_NAME_GRAPHEMES,
  PROFILE_LANGUAGES,
  type ProfileDraft,
  type ProfileLanguage,
  type ProfileState,
} from '@/lib/profile-view';
import styles from './profile-view.module.css';

export type { ProfileDraft };

export type ProfileProps = {
  state: ProfileState;
  value: ProfileDraft;
  onChange: (next: ProfileDraft) => void;
  paths: ReactNode;
  saving: boolean;
  dirty: boolean;
  error?: string;
  onSave: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onReplay: () => void;
  onContinue: () => void;
  appearance?: ReactNode;
  privacy?: ReactNode;
};

function joinClasses(...names: Array<string | false | undefined>): string {
  return names.filter(Boolean).join(' ');
}

function getInitials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '';
  const firstWord = trimmed.split(/\s+/)[0] ?? '';
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const first = Array.from(
      new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(firstWord),
    )[0]?.segment;
    return first ? first.toUpperCase() : '';
  }
  return Array.from(firstWord)[0]?.toUpperCase() ?? '';
}

export function ProfileView({
  state,
  value,
  onChange,
  paths,
  saving,
  dirty,
  error,
  onSave,
  onSignIn,
  onSignOut,
  onReplay,
  onContinue,
  appearance,
  privacy,
}: ProfileProps) {
  const idPrefix = useId();
  const displayNameId = `${idPrefix}-display-name`;
  const displayNameHintId = `${idPrefix}-display-name-hint`;
  const displayNameErrorId = `${idPrefix}-display-name-error`;
  const languageLegendId = `${idPrefix}-language-legend`;
  const languageHintId = `${idPrefix}-language-hint`;
  const radioName = `${idPrefix}-language`;
  const accountHeadingId = `${idPrefix}-account-heading`;
  const preferencesHeadingId = `${idPrefix}-preferences-heading`;
  const pathsHeadingId = `${idPrefix}-paths-heading`;
  const dataHeadingId = `${idPrefix}-data-heading`;

  const controls = getProfileControls({ state, value, saving, dirty, error });
  const nameValidation = controls.validation.displayName;
  const trimmedName = controls.showIdentity ? value.displayName.trim() : '';
  const initials = getInitials(trimmedName);

  const describedBy = [
    displayNameHintId,
    controls.showDisplayNameError ? displayNameErrorId : undefined,
  ]
    .filter(Boolean)
    .join(' ');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!controls.canSave) return;
    onSave();
  }

  function handleDisplayNameChange(nextDisplayName: string) {
    if (!controls.canEdit) return;
    onChange({
      ...value,
      displayName: nextDisplayName,
    });
  }

  function handleLanguageChange(nextLanguage: ProfileLanguage) {
    if (!controls.canEdit) return;
    onChange({
      ...value,
      language: nextLanguage,
    });
  }

  const showStatusNotice = controls.isPending || saving || dirty || controls.hasError;
  const statusPillClass = joinClasses(
    styles.statusNotice,
    controls.hasError && styles.statusNoticeError,
    !controls.hasError && saving && styles.statusNoticeSaving,
    !controls.hasError && !saving && dirty && styles.statusNoticeDirty,
  );

  return (
    <div className={styles.root} data-profile-state={state}>
      <header className={styles.header}>
        <div className={styles.headingBlock}>
          <h1 className={styles.title}>
            <svg
              aria-hidden="true"
              className={styles.ribbon}
              viewBox="0 0 22 32"
              width="20"
              height="29"
            >
              <path d="M0 4Q0 1 4 1H21V27L13 22 5 27V5H0Z" fill="currentColor" />
              <path d="M0 5Q0 1 3 1T6 5" fill="var(--ink)" opacity=".42" />
            </svg>
            Profile
          </h1>
          <p className={styles.subtitle}>Your account, language, and learning path.</p>
        </div>

        {showStatusNotice ? (
          <p className={statusPillClass} role="status" aria-live="polite">
            {controls.isPending || saving ? (
              <Loader2 size={14} className={styles.spinner} aria-hidden="true" />
            ) : null}
            <span>{controls.statusText}</span>
          </p>
        ) : null}
      </header>

      {controls.hasError && !controls.isPending ? (
        <div className={styles.alert} role="alert" aria-live="assertive">
          <AlertCircle size={18} className={styles.alertIcon} aria-hidden="true" />
          <div className={styles.alertBody}>
            <span className={styles.alertTitle}>Could not save your changes</span>
            <span>{error}</span>
          </div>
        </div>
      ) : null}

      <div className={styles.sections}>
        <form
          className={styles.settingsForm}
          onSubmit={handleSubmit}
          noValidate
          aria-busy={controls.isPending || saving}
        >
          <section className={styles.section} aria-labelledby={accountHeadingId}>
            <div className={styles.sectionMeta}>
              <h2 id={accountHeadingId} className={styles.sectionTitle}>
                Account
              </h2>
              <p className={styles.sectionDescription}>
                {controls.isPending
                  ? 'Checking your current session.'
                  : controls.isGuest
                    ? 'Sign in to sync your library, preferences, and study progress.'
                    : 'Your account syncs your preferences and library.'}
              </p>
            </div>

            <div className={styles.panel}>
              {controls.isPending ? (
                <div className={styles.pendingPanel} role="status" aria-live="polite">
                  <p className={styles.pendingText}>
                    <Loader2 size={16} className={styles.spinner} aria-hidden="true" />
                    Checking session…
                  </p>
                  <div className={styles.pendingBar} aria-hidden="true" />
                  <div
                    className={joinClasses(styles.pendingBar, styles.pendingBarShort)}
                    aria-hidden="true"
                  />
                </div>
              ) : (
                <>
                  <div className={styles.identityRow}>
                    <div className={styles.identityAvatar} aria-hidden="true">
                      {initials ? (
                        <span className={styles.identityInitial}>{initials}</span>
                      ) : (
                        <UserRound size={18} />
                      )}
                    </div>
                    <div className={styles.identityCopy}>
                      <span className={styles.identityName} dir="auto">
                        {trimmedName || (controls.isGuest ? 'Guest reader' : 'Signed-in reader')}
                      </span>
                      <span className={styles.identityMeta}>
                        {controls.isGuest ? 'Guest' : 'Signed in'} ·{' '}
                        {getLanguageLabel(value.language)}
                      </span>
                    </div>
                  </div>

                  <div className={styles.fieldGroup}>
                    <div className={styles.labelRow}>
                      <label htmlFor={displayNameId} className={styles.label}>
                        Display name
                      </label>
                      <span
                        className={joinClasses(
                          styles.charCount,
                          nameValidation.graphemes > MAX_DISPLAY_NAME_GRAPHEMES &&
                            styles.charCountOver,
                        )}
                      >
                        {nameValidation.graphemes}/{MAX_DISPLAY_NAME_GRAPHEMES}
                      </span>
                    </div>

                    <input
                      id={displayNameId}
                      name="displayName"
                      type="text"
                      className={joinClasses(
                        styles.input,
                        controls.showDisplayNameError && styles.inputInvalid,
                      )}
                      value={value.displayName}
                      onChange={(event) => handleDisplayNameChange(event.target.value)}
                      disabled={!controls.canEdit}
                      autoComplete="name"
                      enterKeyHint="done"
                      spellCheck={false}
                      dir="auto"
                      placeholder="Your name (English, ಕನ್ನಡ, or हिन्दी)"
                      aria-invalid={controls.showDisplayNameError ? true : undefined}
                      aria-describedby={describedBy}
                    />

                    <p id={displayNameHintId} className={styles.hint}>
                      Shown only in your profile.
                    </p>

                    {controls.showDisplayNameError && !nameValidation.ok ? (
                      <p id={displayNameErrorId} className={styles.fieldError} role="alert">
                        {nameValidation.message}
                      </p>
                    ) : null}
                  </div>
                </>
              )}

              <div className={styles.accountActions}>
                {controls.showSignInButton ? (
                  <button
                    type="button"
                    className={joinClasses(
                      styles.button,
                      controls.canSave ? styles.buttonOutline : styles.buttonPrimary,
                    )}
                    onClick={onSignIn}
                    disabled={!controls.canSignIn}
                  >
                    <LogIn size={16} aria-hidden="true" />
                    Sign in
                  </button>
                ) : null}

                {controls.showContinueButton ? (
                  <button
                    type="button"
                    className={joinClasses(styles.button, styles.buttonOutline)}
                    onClick={onContinue}
                    disabled={!controls.canContinue}
                  >
                    Continue as guest
                  </button>
                ) : null}

                {controls.showSignOutButton ? (
                  <button
                    type="button"
                    className={joinClasses(styles.button, styles.buttonOutline)}
                    onClick={onSignOut}
                    disabled={!controls.canSignOut}
                  >
                    <LogOut size={16} aria-hidden="true" />
                    Sign out
                  </button>
                ) : null}

                {controls.isPending ? (
                  <button
                    type="button"
                    className={joinClasses(styles.button, styles.buttonQuiet)}
                    onClick={onReplay}
                    disabled={!controls.canReplay}
                  >
                    <RotateCcw size={15} aria-hidden="true" />
                    Replay tutorial
                  </button>
                ) : null}
              </div>
            </div>
          </section>

          <section className={styles.section} aria-labelledby={preferencesHeadingId}>
            <div className={styles.sectionMeta}>
              <h2 id={preferencesHeadingId} className={styles.sectionTitle}>
                Preferences
              </h2>
              <p className={styles.sectionDescription}>
                Choose your explanation language and reading appearance.
              </p>
            </div>

            <div className={styles.panel}>
              {controls.isPending ? (
                <div className={styles.pendingPanel} aria-hidden="true">
                  <div className={styles.pendingBar} />
                </div>
              ) : (
                <>
                  <fieldset
                    className={styles.fieldset}
                    disabled={!controls.canEdit}
                    aria-describedby={languageHintId}
                  >
                    <legend id={languageLegendId} className={styles.legend}>
                      Explanation language
                    </legend>
                    <div className={styles.languageGrid}>
                      {PROFILE_LANGUAGES.map((option) => {
                        const selected = value.language === option.code;
                        return (
                          <label
                            key={option.code}
                            className={joinClasses(
                              styles.languageOption,
                              selected && styles.languageOptionSelected,
                              !controls.canEdit && styles.languageOptionDisabled,
                            )}
                          >
                            <input
                              type="radio"
                              name={radioName}
                              value={option.code}
                              checked={selected}
                              onChange={() => handleLanguageChange(option.code)}
                              disabled={!controls.canEdit}
                              className={styles.radioInput}
                            />
                            <span className={styles.languageNative} lang={option.langTag}>
                              {option.nativeLabel}
                            </span>
                            <span className={styles.languageSub}>
                              {option.nativeLabel !== option.label ? option.label : 'Default'}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    <p id={languageHintId} className={styles.hint}>
                      Used for explanations, quizzes, and study guidance.
                    </p>
                  </fieldset>

                  {appearance ? <div className={styles.appearanceSlot}>{appearance}</div> : null}

                  <div className={styles.actions}>
                    <button
                      type="submit"
                      className={joinClasses(styles.button, styles.buttonPrimary)}
                      disabled={!controls.canSave}
                    >
                      {saving ? (
                        <Loader2 size={16} className={styles.spinner} aria-hidden="true" />
                      ) : (
                        <Save size={16} aria-hidden="true" />
                      )}
                      {controls.saveLabel}
                    </button>

                    <button
                      type="button"
                      className={joinClasses(styles.button, styles.buttonQuiet)}
                      onClick={onReplay}
                      disabled={!controls.canReplay}
                    >
                      <RotateCcw size={15} aria-hidden="true" />
                      Replay tutorial
                    </button>
                  </div>
                </>
              )}
            </div>
          </section>
        </form>

        <section className={styles.section} aria-labelledby={pathsHeadingId}>
          <div className={styles.sectionMeta}>
            <h2 id={pathsHeadingId} className={styles.sectionTitle}>
              Learning track
            </h2>
            <p className={styles.sectionDescription}>
              Personalizes explanations and joins your matching study room.
            </p>
          </div>

          <div className={styles.panel}>
            {controls.isPending ? (
              <div className={styles.pendingPanel} aria-hidden="true">
                <div className={styles.pendingBar} />
              </div>
            ) : (
              <div className={styles.pathsSlot}>{paths}</div>
            )}
          </div>
        </section>

        {!controls.isPending ? (
          <section className={styles.section} aria-labelledby={dataHeadingId}>
            <div className={styles.sectionMeta}>
              <h2 id={dataHeadingId} className={styles.sectionTitle}>
                Data &amp; legal
              </h2>
              <p className={styles.sectionDescription}>
                Export your data, manage saved memory, or read our policies.
              </p>
            </div>

            <div className={styles.dataColumn}>
              {privacy ? <div className={styles.privacySlot}>{privacy}</div> : null}

              <nav className={styles.legalPanel} aria-label="Policies">
                <Link href="/privacy" className={styles.legalLink}>
                  Privacy Policy
                </Link>
                <Link href="/terms" className={styles.legalLink}>
                  Terms of Service
                </Link>
                <Link href="/cookies" className={styles.legalLink}>
                  Cookie Policy
                </Link>
              </nav>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
