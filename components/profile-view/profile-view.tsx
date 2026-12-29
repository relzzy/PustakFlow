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
import { getCopy, normalizeLocale, type InterfaceLocale } from '@/lib/interface-copy';
import { extraCopy } from '@/lib/interface-copy/extra-copy';
import { useInterfaceLocale } from '@/lib/interface-copy/use-locale';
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
  locale?: InterfaceLocale;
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
  locale: localeProp,
}: ProfileProps) {
  const { locale: contextLocale } = useInterfaceLocale();
  const locale = localeProp ? normalizeLocale(localeProp) : contextLocale;
  const t = (key: string) => getCopy(key, locale);

  const idPrefix = useId();
  const displayNameId = `${idPrefix}-display-name`;
  const displayNameHintId = `${idPrefix}-display-name-hint`;
  const displayNameErrorId = `${idPrefix}-display-name-error`;
  const languageSelectId = `${idPrefix}-language-select`;
  const languageHintId = `${idPrefix}-language-hint`;
  const accountHeadingId = `${idPrefix}-account-heading`;
  const preferencesHeadingId = `${idPrefix}-preferences-heading`;
  const pathsHeadingId = `${idPrefix}-paths-heading`;
  const dataHeadingId = `${idPrefix}-data-heading`;

  const controls = getProfileControls({ state, value, saving, dirty, error });
  const nameValidation = controls.validation.displayName;
  const trimmedName = controls.showIdentity ? value.displayName.trim() : '';
  const initials = getInitials(trimmedName);

  const localizedStatusText = controls.isPending
    ? t('profile.checkingSession')
    : saving
      ? t('profile.saving')
      : controls.hasError
        ? extraCopy(locale, 'profile.errorStatus')
        : dirty
          ? t('profile.unsavedChanges')
          : controls.isGuest
            ? extraCopy(locale, 'profile.guestStatus')
            : controls.isSignedIn
              ? extraCopy(locale, 'profile.signedInStatus')
              : extraCopy(locale, 'profile.savedStatus');

  const localizedSaveLabel = saving
    ? t('profile.saving')
    : controls.hasError
      ? t('profile.retrySave')
      : extraCopy(locale, 'profile.saveChanges');

  const localizedNameError = !nameValidation.ok
    ? nameValidation.code === 'empty'
      ? extraCopy(locale, 'profile.errDisplayNameEmpty')
      : nameValidation.code === 'whitespace'
        ? extraCopy(locale, 'profile.errDisplayNameWhitespace')
        : nameValidation.code === 'control-chars'
          ? extraCopy(locale, 'profile.errDisplayNameControlChars')
          : extraCopy(locale, 'profile.errDisplayNameTooLong', {
              max: MAX_DISPLAY_NAME_GRAPHEMES,
            })
    : '';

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
            {t('profile.title')}
          </h1>
          <p className={styles.subtitle}>{extraCopy(locale, 'profile.subtitle')}</p>
        </div>

        {showStatusNotice ? (
          <p className={statusPillClass} role="status" aria-live="polite">
            {controls.isPending || saving ? (
              <Loader2 size={14} className={styles.spinner} aria-hidden="true" />
            ) : null}
            <span>{localizedStatusText}</span>
          </p>
        ) : null}
      </header>

      {controls.hasError && !controls.isPending ? (
        <div className={styles.alert} role="alert" aria-live="assertive">
          <AlertCircle size={18} className={styles.alertIcon} aria-hidden="true" />
          <div className={styles.alertBody}>
            <span className={styles.alertTitle}>{extraCopy(locale, 'profile.saveErrorTitle')}</span>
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
                {extraCopy(locale, 'profile.accountHeading')}
              </h2>
              <p className={styles.sectionDescription}>
                {controls.isPending
                  ? extraCopy(locale, 'profile.accountDescPending')
                  : controls.isGuest
                    ? extraCopy(locale, 'profile.accountDescGuest')
                    : extraCopy(locale, 'profile.accountDescSignedIn')}
              </p>
            </div>

            <div className={styles.panel}>
              {controls.isPending ? (
                <div className={styles.pendingPanel} role="status" aria-live="polite">
                  <p className={styles.pendingText}>
                    <Loader2 size={16} className={styles.spinner} aria-hidden="true" />
                    {t('profile.checkingSession')}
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
                        {trimmedName ||
                          (controls.isGuest
                            ? extraCopy(locale, 'profile.guestReader')
                            : extraCopy(locale, 'profile.signedInReader'))}
                      </span>
                      <span className={styles.identityMeta}>
                        {controls.isGuest
                          ? extraCopy(locale, 'profile.guestStatus')
                          : extraCopy(locale, 'profile.signedInStatus')}{' '}
                        · {getLanguageLabel(value.language)}
                      </span>
                    </div>
                  </div>

                  <div className={styles.fieldGroup}>
                    <div className={styles.labelRow}>
                      <label htmlFor={displayNameId} className={styles.label}>
                        {extraCopy(locale, 'profile.displayName')}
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
                      placeholder={extraCopy(locale, 'profile.displayNamePlaceholder')}
                      aria-invalid={controls.showDisplayNameError ? true : undefined}
                      aria-describedby={describedBy}
                    />

                    <p id={displayNameHintId} className={styles.hint}>
                      {extraCopy(locale, 'profile.displayNameHint')}
                    </p>

                    {controls.showDisplayNameError && !nameValidation.ok ? (
                      <p id={displayNameErrorId} className={styles.fieldError} role="alert">
                        {localizedNameError}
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
                    {t('profile.signIn')}
                  </button>
                ) : null}

                {controls.showContinueButton ? (
                  <button
                    type="button"
                    className={joinClasses(styles.button, styles.buttonOutline)}
                    onClick={onContinue}
                    disabled={!controls.canContinue}
                  >
                    {t('profile.continueAsGuest')}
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
                    {t('profile.signOut')}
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
                    {t('profile.replayTutorial')}
                  </button>
                ) : null}
              </div>
            </div>
          </section>

          <section className={styles.section} aria-labelledby={preferencesHeadingId}>
            <div className={styles.sectionMeta}>
              <h2 id={preferencesHeadingId} className={styles.sectionTitle}>
                {extraCopy(locale, 'profile.preferencesHeading')}
              </h2>
              <p className={styles.sectionDescription}>
                {extraCopy(locale, 'profile.preferencesDesc')}
              </p>
            </div>

            <div className={styles.panel}>
              {controls.isPending ? (
                <div className={styles.pendingPanel} aria-hidden="true">
                  <div className={styles.pendingBar} />
                </div>
              ) : (
                <>
                  <div className={styles.fieldGroup}>
                    <label htmlFor={languageSelectId} className={styles.label}>
                      {t('profile.explanationLanguage')}
                    </label>
                    <select
                      id={languageSelectId}
                      name="language"
                      className={styles.select}
                      value={value.language}
                      onChange={(event) =>
                        handleLanguageChange(event.target.value as ProfileLanguage)
                      }
                      disabled={!controls.canEdit}
                      aria-describedby={languageHintId}
                    >
                      {PROFILE_LANGUAGES.map((option) => (
                        <option key={option.code} value={option.code} lang={option.langTag}>
                          {option.nativeLabel !== option.label
                            ? `${option.nativeLabel} — ${option.label}`
                            : option.label}
                        </option>
                      ))}
                    </select>
                    <p id={languageHintId} className={styles.hint}>
                      {extraCopy(locale, 'profile.explanationLanguageHint')}
                    </p>
                  </div>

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
                      {localizedSaveLabel}
                    </button>

                    <button
                      type="button"
                      className={joinClasses(styles.button, styles.buttonQuiet)}
                      onClick={onReplay}
                      disabled={!controls.canReplay}
                    >
                      <RotateCcw size={15} aria-hidden="true" />
                      {t('profile.replayTutorial')}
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
              {extraCopy(locale, 'profile.learningTrackHeading')}
            </h2>
            <p className={styles.sectionDescription}>
              {extraCopy(locale, 'profile.learningTrackDesc')}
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
                {extraCopy(locale, 'profile.dataLegalHeading')}
              </h2>
              <p className={styles.sectionDescription}>
                {extraCopy(locale, 'profile.dataLegalDesc')}
              </p>
            </div>

            <div className={styles.dataColumn}>
              {privacy ? <div className={styles.privacySlot}>{privacy}</div> : null}

              <nav
                className={styles.legalPanel}
                aria-label={extraCopy(locale, 'profile.policiesAriaLabel')}
              >
                <Link href="/privacy" className={styles.legalLink}>
                  {extraCopy(locale, 'legal.privacyPolicy')}
                </Link>
                <Link href="/terms" className={styles.legalLink}>
                  {extraCopy(locale, 'legal.termsOfService')}
                </Link>
                <Link href="/cookies" className={styles.legalLink}>
                  {extraCopy(locale, 'legal.cookiePolicy')}
                </Link>
              </nav>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
