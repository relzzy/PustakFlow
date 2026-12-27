'use client';
import Link from 'next/link';

import { useId, type FormEvent, type ReactNode } from 'react';
import {
  AlertCircle,
  BookMarked,
  Check,
  Loader2,
  LockKeyhole,
  LogIn,
  LogOut,
  MessagesSquare,
  RotateCcw,
  Save,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import {
  getLanguageLabel,
  getProfileControls,
  MAX_DISPLAY_NAME_GRAPHEMES,
  PRIVACY_ITEMS,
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
  privacy?: ReactNode;
};

function joinClasses(...names: Array<string | false | undefined>): string {
  return names.filter(Boolean).join(' ');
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
  privacy,
}: ProfileProps) {
  const idPrefix = useId();
  const displayNameId = `${idPrefix}-display-name`;
  const displayNameHintId = `${idPrefix}-display-name-hint`;
  const displayNameErrorId = `${idPrefix}-display-name-error`;
  const languageLegendId = `${idPrefix}-language-legend`;
  const languageHintId = `${idPrefix}-language-hint`;
  const radioName = `${idPrefix}-language`;
  const preferencesHeadingId = `${idPrefix}-preferences-heading`;
  const pathsHeadingId = `${idPrefix}-paths-heading`;
  const accountHeadingId = `${idPrefix}-account-heading`;
  const privacyHeadingId = `${idPrefix}-privacy-heading`;

  const controls = getProfileControls({ state, value, saving, dirty, error });
  const nameValidation = controls.validation.displayName;
  const trimmedName = controls.showIdentity ? value.displayName.trim() : '';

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

  const statusPillClass = joinClasses(
    styles.statusPill,
    controls.hasError && styles.statusPillError,
    !controls.hasError && saving && styles.statusPillSaving,
    !controls.hasError && !saving && dirty && styles.statusPillDirty,
    !controls.hasError && !saving && !dirty && controls.isSignedIn && styles.statusPillSignedIn,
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
          <p className={styles.subtitle}>
            Manage your private preferences, learning path, and local-first privacy settings.
          </p>
          <Link prefetch={false} className={styles.roomsLink} data-guide="rooms" href="/rooms">
            <MessagesSquare size={18} aria-hidden="true" /> Explore Rooms
          </Link>
        </div>

        <p className={statusPillClass} role="status" aria-live="polite">
          {controls.isPending || saving ? (
            <Loader2 size={15} className={styles.spinner} aria-hidden="true" />
          ) : controls.isSignedIn && !dirty && !controls.hasError ? (
            <Check size={15} aria-hidden="true" />
          ) : null}
          <span>{controls.statusText}</span>
        </p>
      </header>

      {controls.hasError && !controls.isPending ? (
        <div className={styles.alert} role="alert" aria-live="assertive">
          <AlertCircle size={18} className={styles.alertIcon} aria-hidden="true" />
          <div className={styles.alertBody}>
            <span className={styles.alertTitle}>Could not save your preferences</span>
            <span>{error}</span>
          </div>
        </div>
      ) : null}

      <div className={styles.layout}>
        <div className={styles.primaryColumn}>
          <section
            className={styles.card}
            aria-labelledby={preferencesHeadingId}
            aria-busy={controls.isPending || saving}
          >
            <div className={styles.cardHeader}>
              <div className={styles.cardTitleRow}>
                <h2 id={preferencesHeadingId} className={styles.cardTitle}>
                  <UserRound size={20} className={styles.cardTitleIcon} aria-hidden="true" />
                  Identity &amp; preferences
                </h2>
                <span className={styles.privateBadge}>
                  <LockKeyhole size={12} aria-hidden="true" />
                  Private only
                </span>
              </div>
              <p className={styles.cardDescription}>
                Your display name is private to your account and preferences — not a public room
                identity.
              </p>
            </div>

            {controls.isPending ? (
              <div className={styles.pendingPanel} role="status" aria-live="polite">
                <p className={styles.pendingText}>
                  <Loader2 size={16} className={styles.spinner} aria-hidden="true" />
                  Checking your session before loading profile details…
                </p>
                <div className={styles.pendingBar} aria-hidden="true" />
                <div className={joinClasses(styles.pendingBar, styles.pendingBarShort)} aria-hidden="true" />
              </div>
            ) : (
              <>
                <div className={styles.identitySummary}>
                  <div className={styles.identityAvatar} aria-hidden="true">
                    <UserRound size={19} />
                  </div>
                  <div className={styles.identityCopy}>
                    <span className={styles.identityName} dir="auto">
                      {trimmedName || (controls.isGuest ? 'Guest reader' : 'Signed-in reader')}
                    </span>
                    <span className={styles.identityMeta}>
                      {controls.isGuest ? 'Guest session on this device' : 'Signed-in account'} ·{' '}
                      {getLanguageLabel(value.language)}
                    </span>
                  </div>
                </div>

                <form className={styles.form} onSubmit={handleSubmit} noValidate>
                  <div className={styles.fieldGroup}>
                    <div className={styles.labelRow}>
                      <label htmlFor={displayNameId} className={styles.label}>
                        Private display name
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
                      Used only for your private profile on this device or account. Never shown
                      publicly in rooms.
                    </p>

                    {controls.showDisplayNameError && !nameValidation.ok ? (
                      <p id={displayNameErrorId} className={styles.fieldError} role="alert">
                        {nameValidation.message}
                      </p>
                    ) : null}
                  </div>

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
                            {option.nativeLabel !== option.label ? (
                              <span className={styles.languageSub}>{option.label}</span>
                            ) : (
                              <span className={styles.languageSub}>Default</span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                    <p id={languageHintId} className={styles.hint}>
                      Sets the preferred language for explanations and study guidance.
                    </p>
                  </fieldset>

                  <div className={styles.actions}>
                    <button
                      type="submit"
                      className={joinClasses(styles.button, styles.buttonPrimary)}
                      disabled={!controls.canSave}
                    >
                      {saving ? (
                        <Loader2 size={17} className={styles.spinner} aria-hidden="true" />
                      ) : (
                        <Save size={17} aria-hidden="true" />
                      )}
                      {controls.saveLabel}
                    </button>

                    <button
                      type="button"
                      className={joinClasses(styles.button, styles.buttonQuiet)}
                      onClick={onReplay}
                      disabled={!controls.canReplay}
                    >
                      <RotateCcw size={16} aria-hidden="true" />
                      Replay tutorial
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>

          <section className={styles.card} aria-labelledby={pathsHeadingId}>
            <div className={styles.cardHeader}>
              <h2 id={pathsHeadingId} className={styles.cardTitle}>
                <BookMarked size={20} className={styles.cardTitleIcon} aria-hidden="true" />
                Learning path
              </h2>
              <p className={styles.cardDescription}>
                Choose the focus that shapes your reading suggestions.
              </p>
            </div>

            {controls.isPending ? (
              <div className={styles.pendingPanel} aria-hidden="true">
                <div className={styles.pendingBar} />
              </div>
            ) : (
              <div className={styles.pathsSlot}>{paths}</div>
            )}
          </section>
        </div>

        <div className={styles.sideColumn}>
          <section className={styles.card} aria-labelledby={accountHeadingId}>
            <div className={styles.cardHeader}>
              <h2 id={accountHeadingId} className={styles.cardTitle}>
                {controls.isPending
                  ? 'Checking session'
                  : controls.isGuest
                    ? 'Guest session'
                    : 'Account'}
              </h2>
              <p className={styles.cardDescription}>
                {controls.isPending
                  ? 'Hold on while we verify your session status.'
                  : controls.isGuest
                    ? 'You can keep reading locally as a guest or sign in to save limited account preferences.'
                    : 'Your limited account preferences are tied to this signed-in session.'}
              </p>
            </div>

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
                  <LogIn size={17} aria-hidden="true" />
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
                  <LogOut size={17} aria-hidden="true" />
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
                  <RotateCcw size={16} aria-hidden="true" />
                  Replay tutorial
                </button>
              ) : null}
            </div>
          </section>

          <section className={styles.card} aria-labelledby={privacyHeadingId}>
            <div className={styles.cardHeader}>
              <h2 id={privacyHeadingId} className={styles.cardTitle}>
                <ShieldCheck size={20} className={styles.cardTitleIcon} aria-hidden="true" />
                Privacy &amp; storage
              </h2>
              <p className={styles.cardDescription}>
                How PustakFlow handles your reading library and preferences.
              </p>
            </div>

            <ul className={styles.privacyList}>
              {PRIVACY_ITEMS.map((item) => (
                <li key={item.id} className={styles.privacyItem}>
                  <span className={styles.privacyItemTitle}>{item.title}</span>
                  <p className={styles.privacyItemBody}>{item.body}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {privacy && !controls.isPending ? (
        <div className={styles.privacySlot}>{privacy}</div>
      ) : null}
    </div>
  );
}
