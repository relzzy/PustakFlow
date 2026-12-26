'use client';

import {
  AlertTriangle,
  ArrowLeft,
  Flag,
  Info,
  LockKeyhole,
  ShieldAlert,
  ShieldCheck,
  UserRoundCheck,
} from 'lucide-react';
import { useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  buildCohortScopeKey,
  COHORT_LANGUAGE_OPTIONS,
  COHORT_REPORT_REASONS,
  formatCohortRoleLabel,
  getCohortCopy,
  isCohortLanguage,
  normalizeDigitsForSafety,
  resolveCohortAccess,
  validateCohortAlias,
  validateCohortReportDraft,
  type CohortCapabilities,
  type CohortEnrollmentState,
  type CohortLanguage,
  type CohortReportReason,
  type CohortRole,
  type CohortSelfClaimedInput,
} from '../../lib/cohort-view';
import styles from './cohort-view.module.css';

export type CohortEnrollmentIntent = {
  cohortId: string;
  language: CohortLanguage;
};

export type CohortAliasIntent = {
  cohortId: string;
  alias: string;
  language: CohortLanguage;
};

export type CohortWithdrawalIntent = {
  cohortId: string;
  action: 'cancel_enrollment' | 'withdraw_consent';
  language: CohortLanguage;
};

export type CohortReportIntent = {
  cohortId: string;
  kind: 'report' | 'escalate';
  reason: CohortReportReason;
  note?: string;
  reporterRef: string;
  language: CohortLanguage;
};

export type CohortBusyState = {
  requesting?: boolean;
  entering?: boolean;
  updatingAlias?: boolean;
  withdrawing?: boolean;
  reporting?: boolean;
  escalating?: boolean;
  exiting?: boolean;
};

export type CohortActionStatus = {
  kind: 'enrollment' | 'alias' | 'withdrawal' | 'report' | 'escalate' | 'enter';
  status: 'pending' | 'succeeded' | 'failed';
  message?: string;
};

export type CohortProps = {
  /** Changes when the signed-in account changes; clears local drafts, forms, and confirmations. */
  scopeKey?: string;
  /** Opaque cohort identifier (never a public roster or room link). */
  cohortId: string;
  /** Friendly cohort label supplied by the host (optional, never leaks member lists). */
  cohortLabel?: string;
  /** Current server-supplied enrollment/consent state. */
  enrollmentState: CohortEnrollmentState;
  /** Server-verified role; 'adult', 'unknown_age', or invalid values are denied. */
  role?: CohortRole | string;
  /** True only when the host attests enrollment/consent was verified server-side. */
  serverAttested?: boolean;
  /** Defaults strictly to false. Cohort entry stays disabled while false. */
  schoolPilotEnabled?: boolean;
  /** Fail-closed server-supplied capabilities. All default false except safe exit (always true). */
  capabilities?: CohortCapabilities;
  /** Untrusted self-claimed details; explicitly ignored and never rendered. */
  selfClaimed?: CohortSelfClaimedInput;
  /** Current private alias for this cohort (must never be a legal name or email). */
  currentAlias?: string;
  /** Opaque privacy-preserving reference used for abuse/help reports (never legal name or email). */
  reporterRef: string;
  /** Optional ISO date/label when the verified enrollment or consent window ends. */
  expiresLabel?: string;
  /** Active display language (en | kn | hi). */
  language?: CohortLanguage;
  /** Optional host handler when the user switches display language. */
  onLanguageChange?: (language: CohortLanguage) => void;
  /** Host busy flags to prevent double-submit. */
  busy?: CohortBusyState;
  /** Optional truthful host status for the most recent action. */
  actionStatus?: CohortActionStatus;
  /** Optional accessible top-level error message supplied by the host. */
  errorMessage?: string;
  /** Optional accessible top-level status message supplied by the host. */
  statusMessage?: string;
  onRequestEnrollment?: (intent: CohortEnrollmentIntent) => void;
  onEnterCohort?: (cohortId: string) => void;
  onUpdateAlias?: (intent: CohortAliasIntent) => void;
  onCancelEnrollment?: (intent: CohortWithdrawalIntent) => void;
  onWithdrawConsent?: (intent: CohortWithdrawalIntent) => void;
  onSubmitReport?: (intent: CohortReportIntent) => void;
  onEscalateToModerator?: (intent: CohortReportIntent) => void;
  /** Safe exit back to device-local reading. Always available regardless of state. */
  onExitToLocalReading: () => void;
};

type ConfirmKind = 'cancel_enrollment' | 'withdraw_consent' | null;
type SafetyFormKind = 'report' | 'escalate' | null;

/**
 * Ensures we never accidentally render an email or phone number if a caller
 * mistakenly passes one inside reporterRef or currentAlias display labels.
 */
function sanitizeOpaqueRef(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'anon-ref';
  if (trimmed.includes('@')) return 'opaque-ref';
  const digits = normalizeDigitsForSafety(trimmed).replace(/[^\d]/g, '');
  if (digits.length >= 7) return 'opaque-ref';
  return trimmed;
}

function CohortWorkspace(props: CohortProps) {
  const {
    cohortId,
    cohortLabel,
    enrollmentState,
    role,
    serverAttested = false,
    schoolPilotEnabled = false,
    capabilities,
    selfClaimed,
    currentAlias = '',
    reporterRef,
    expiresLabel,
    language: languageProp,
    onLanguageChange,
    busy,
    actionStatus,
    errorMessage,
    statusMessage,
    onRequestEnrollment,
    onEnterCohort,
    onUpdateAlias,
    onCancelEnrollment,
    onWithdrawConsent,
    onSubmitReport,
    onEscalateToModerator,
    onExitToLocalReading,
  } = props;

  const baseId = useId();
  const [localLanguage, setLocalLanguage] = useState<CohortLanguage>(
    isCohortLanguage(languageProp) ? languageProp : 'en',
  );
  const language: CohortLanguage = isCohortLanguage(languageProp)
    ? languageProp
    : localLanguage;
  const copy = getCohortCopy(language);

  const access = resolveCohortAccess({
    enrollmentState,
    role,
    serverAttested,
    schoolPilotEnabled,
    capabilities,
    selfClaimed,
  });

  const [aliasDraft, setAliasDraft] = useState(currentAlias);
  const [aliasDirty, setAliasDirty] = useState(false);
  const [aliasSubmitted, setAliasSubmitted] = useState(false);

  const [confirmKind, setConfirmKind] = useState<ConfirmKind>(null);
  const [withdrawalAwaitingHost, setWithdrawalAwaitingHost] = useState(false);

  const [safetyFormKind, setSafetyFormKind] = useState<SafetyFormKind>(null);
  const [reportReason, setReportReason] = useState<CohortReportReason>('unsafe_content');
  const [reportNote, setReportNote] = useState('');
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const [reportAwaitingHost, setReportAwaitingHost] = useState(false);

  const aliasValidation = validateCohortAlias(aliasDraft, language);
  const reportValidation = validateCohortReportDraft(
    { reason: reportReason, note: reportNote },
    language,
  );

  const safeReporterRef = sanitizeOpaqueRef(reporterRef);
  const displayCohortName = cohortLabel?.trim() || cohortId;

  const canShowRequestEnrollment =
    access.canRequestEnrollment && typeof onRequestEnrollment === 'function';
  const canShowEnterCohort =
    access.canEnterCohort && typeof onEnterCohort === 'function';
  const canShowUpdateAlias =
    access.canUpdateAlias && typeof onUpdateAlias === 'function';
  const canShowCancelEnrollment =
    access.canCancelEnrollment && typeof onCancelEnrollment === 'function';
  const canShowWithdrawConsent =
    access.canWithdrawConsent && typeof onWithdrawConsent === 'function';
  const canShowReport =
    access.canFileReport && typeof onSubmitReport === 'function';
  const canShowEscalate =
    access.canEscalateToModerator && typeof onEscalateToModerator === 'function';

  const aliasErrorFromHost =
    actionStatus?.kind === 'alias' && actionStatus.status === 'failed'
      ? actionStatus.message || copy.status.actionFailedPrefix
      : undefined;
  const withdrawalErrorFromHost =
    actionStatus?.kind === 'withdrawal' && actionStatus.status === 'failed'
      ? actionStatus.message || copy.status.actionFailedPrefix
      : undefined;
  const enrollmentErrorFromHost =
    (actionStatus?.kind === 'enrollment' || actionStatus?.kind === 'enter') &&
    actionStatus.status === 'failed'
      ? actionStatus.message || copy.status.actionFailedPrefix
      : undefined;
  const safetyErrorFromHost =
    (actionStatus?.kind === 'report' || actionStatus?.kind === 'escalate') &&
    actionStatus.status === 'failed'
      ? actionStatus.message || copy.status.actionFailedPrefix
      : undefined;

  const showAliasError =
    !aliasValidation.ok && (aliasDirty || aliasSubmitted || aliasDraft.length > 0);
  const showReportNoteError =
    !reportValidation.ok && reportValidation.field === 'note' && reportSubmitted;

  const handleLanguageSelect = (next: CohortLanguage) => {
    setLocalLanguage(next);
    onLanguageChange?.(next);
  };

  const handleAliasSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canShowUpdateAlias || busy?.updatingAlias) return;
    setAliasSubmitted(true);
    if (!aliasValidation.ok) return;
    onUpdateAlias({
      cohortId,
      alias: aliasValidation.value,
      language,
    });
    setAliasDirty(false);
  };

  const handleConfirmKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && !busy?.withdrawing) {
      event.preventDefault();
      setConfirmKind(null);
    }
  };

  const handleConfirmWithdrawal = () => {
    if (!confirmKind || busy?.withdrawing) return;
    const intent: CohortWithdrawalIntent = {
      cohortId,
      action: confirmKind,
      language,
    };
    if (confirmKind === 'cancel_enrollment' && canShowCancelEnrollment) {
      onCancelEnrollment(intent);
      setWithdrawalAwaitingHost(true);
      setConfirmKind(null);
    } else if (confirmKind === 'withdraw_consent' && canShowWithdrawConsent) {
      onWithdrawConsent(intent);
      setWithdrawalAwaitingHost(true);
      setConfirmKind(null);
    }
  };

  const handleSafetyKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key === 'Escape' &&
      !busy?.reporting &&
      !busy?.escalating
    ) {
      event.preventDefault();
      setSafetyFormKind(null);
    }
  };

  const handleSafetySubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!safetyFormKind) return;
    const isEscalate = safetyFormKind === 'escalate';
    if (isEscalate && (!canShowEscalate || busy?.escalating)) return;
    if (!isEscalate && (!canShowReport || busy?.reporting)) return;

    setReportSubmitted(true);
    if (!reportValidation.ok) return;

    const intent: CohortReportIntent = {
      cohortId,
      kind: safetyFormKind,
      reason: reportValidation.reason,
      ...(reportValidation.note ? { note: reportValidation.note } : {}),
      reporterRef: safeReporterRef,
      language,
    };

    if (isEscalate) {
      onEscalateToModerator?.(intent);
    } else {
      onSubmitReport?.(intent);
    }
    setReportAwaitingHost(true);
    setReportNote('');
    setReportSubmitted(false);
    setSafetyFormKind(null);
  };

  const stateCopy = copy.states[access.effectiveState];
  const stateBadgeClass =
    access.effectiveState === 'authorized' && !access.pilotDisabled && !access.roleDenied
      ? `${styles.badge} ${styles.badgeAuthorized}`
      : access.isDenied || access.isRevoked || access.isSuspended || access.isExpired
        ? `${styles.badge} ${styles.badgeAlert}`
        : styles.badge;

  const isRevokedOrSuspendedOrDenied =
    access.roleDenied || access.isRevoked || access.isSuspended || access.isDenied;

  const safetyFormHeadingId = `${baseId}-safety-title`;
  const confirmHeadingId = `${baseId}-confirm-title`;
  const confirmDescId = `${baseId}-confirm-desc`;
  const aliasInputId = `${baseId}-alias-input`;
  const aliasHintId = `${baseId}-alias-hint`;
  const aliasErrorId = `${baseId}-alias-error`;
  const reasonSelectId = `${baseId}-reason`;
  const noteInputId = `${baseId}-note`;
  const noteErrorId = `${baseId}-note-error`;

  return (
    <section className={styles.root} lang={language} data-cohort-view="true">
      <header className={styles.header}>
        <div className={styles.headerText}>
          <p className={styles.eyebrow}>{copy.eyebrow}</p>
          <h1 className={styles.title}>{copy.title}</h1>
          <p className={styles.subtitle}>{copy.subtitle}</p>
        </div>

        <div
          className={styles.languageGroup}
          role="group"
          aria-label={copy.languageSelectorLabel}
        >
          {COHORT_LANGUAGE_OPTIONS.map((option) => (
            <button
              key={option.code}
              type="button"
              lang={option.code}
              className={styles.langButton}
              aria-pressed={language === option.code}
              onClick={() => handleLanguageSelect(option.code)}
            >
              {option.nativeLabel}
            </button>
          ))}
        </div>
      </header>

      {errorMessage ? (
        <div className={styles.alertBox} role="alert">
          <AlertTriangle size={18} className={styles.iconClay} aria-hidden="true" />
          <div className={styles.alertContent}>
            <p className={styles.alertText}>{errorMessage}</p>
          </div>
        </div>
      ) : null}

      {statusMessage ? (
        <div className={styles.noticeBox} role="status" aria-live="polite">
          <Info size={18} className={styles.iconPrimary} aria-hidden="true" />
          <div className={styles.noticeContent}>
            <p className={styles.noticeText}>{statusMessage}</p>
          </div>
        </div>
      ) : null}

      {access.roleDenied ? (
        <section className={styles.card} role="alert" data-role-denied="true">
          <div className={styles.cardTitleRow}>
            <ShieldAlert size={20} className={styles.iconClay} aria-hidden="true" />
            <h2 className={styles.cardTitle}>{copy.roleDenied.title}</h2>
          </div>
          <p className={styles.cardBody}>{copy.roleDenied.body}</p>
          <p className={styles.hint}>{copy.roleDenied.hint}</p>
        </section>
      ) : (
        <>
          {access.pilotDisabled ? (
            <div className={styles.alertBox} role="alert" data-pilot-disabled="true">
              <LockKeyhole size={18} className={styles.iconClay} aria-hidden="true" />
              <div className={styles.alertContent}>
                <p className={styles.alertTitle}>{copy.pilotDisabled.title}</p>
                <p className={styles.alertText}>{copy.pilotDisabled.body}</p>
              </div>
            </div>
          ) : null}

          <section
            className={styles.card}
            aria-labelledby={`${baseId}-status-heading`}
            data-enrollment-state={access.effectiveState}
          >
            <div className={styles.cardHeader}>
              <div className={styles.cardTitleRow}>
                {isRevokedOrSuspendedOrDenied ? (
                  <ShieldAlert size={20} className={styles.iconClay} aria-hidden="true" />
                ) : (
                  <ShieldCheck size={20} className={styles.iconPrimary} aria-hidden="true" />
                )}
                <h2 id={`${baseId}-status-heading`} className={styles.cardTitle}>
                  {stateCopy.title}
                </h2>
              </div>
              <span className={stateBadgeClass}>{stateCopy.badge}</span>
            </div>

            {access.isRevoked || access.isSuspended || access.isDenied ? (
              <div className={styles.alertBox} role="alert">
                <AlertTriangle size={18} className={styles.iconClay} aria-hidden="true" />
                <div className={styles.alertContent}>
                  <p className={styles.alertText}>{stateCopy.description}</p>
                </div>
              </div>
            ) : (
              <p className={styles.cardBody}>{stateCopy.description}</p>
            )}

            <p className={styles.hint}>{stateCopy.nextStep}</p>

            {access.canViewEnrollment ? (
              <dl className={styles.metaGrid}>
                <div className={styles.metaItem}>
                  <dt className={styles.metaLabel}>{copy.enrollmentMeta.cohortLabel}</dt>
                  <dd className={styles.metaValue}>{displayCohortName}</dd>
                </div>
                <div className={styles.metaItem}>
                  <dt className={styles.metaLabel}>{copy.enrollmentMeta.roleLabel}</dt>
                  <dd className={styles.metaValue}>
                    {formatCohortRoleLabel(role, language)}
                  </dd>
                </div>
                <div className={styles.metaItem}>
                  <dt className={styles.metaLabel}>
                    {copy.enrollmentMeta.serverStatusLabel}
                  </dt>
                  <dd className={styles.metaValue}>
                    {access.serverAttested
                      ? copy.enrollmentMeta.serverVerified
                      : copy.enrollmentMeta.serverUnverified}
                  </dd>
                </div>
                {expiresLabel ? (
                  <div className={styles.metaItem}>
                    <dt className={styles.metaLabel}>{copy.enrollmentMeta.expiresLabel}</dt>
                    <dd className={styles.metaValue}>{expiresLabel}</dd>
                  </div>
                ) : null}
              </dl>
            ) : null}

            {withdrawalAwaitingHost && actionStatus?.kind !== 'withdrawal' ? (
              <div className={styles.noticeBox} role="status" aria-live="polite">
                <Info size={16} className={styles.iconPrimary} aria-hidden="true" />
                <p className={styles.noticeText}>{copy.confirmations.pendingWarning}</p>
              </div>
            ) : null}

            {actionStatus?.kind === 'withdrawal' && actionStatus.status === 'pending' ? (
              <div className={styles.noticeBox} role="status" aria-live="polite">
                <Info size={16} className={styles.iconPrimary} aria-hidden="true" />
                <p className={styles.noticeText}>
                  {actionStatus.message || copy.status.waitingForHost}
                </p>
              </div>
            ) : null}

            {withdrawalErrorFromHost ? (
              <div className={styles.alertBox} role="alert">
                <AlertTriangle size={16} className={styles.iconClay} aria-hidden="true" />
                <p className={styles.alertText}>{withdrawalErrorFromHost}</p>
              </div>
            ) : null}

            {enrollmentErrorFromHost ? (
              <div className={styles.alertBox} role="alert">
                <AlertTriangle size={16} className={styles.iconClay} aria-hidden="true" />
                <p className={styles.alertText}>{enrollmentErrorFromHost}</p>
              </div>
            ) : null}

            {actionStatus?.kind === 'enrollment' && actionStatus.status === 'pending' ? (
              <div className={styles.noticeBox} role="status" aria-live="polite">
                <Info size={16} className={styles.iconPrimary} aria-hidden="true" />
                <p className={styles.noticeText}>
                  {actionStatus.message || copy.status.waitingForHost}
                </p>
              </div>
            ) : null}

            {(canShowEnterCohort ||
              canShowRequestEnrollment ||
              canShowCancelEnrollment ||
              canShowWithdrawConsent) ? (
              <div className={styles.actionsRow}>
                {canShowEnterCohort ? (
                  <button
                    type="button"
                    className={`${styles.button} ${styles.buttonPrimary}`}
                    disabled={busy?.entering === true}
                    onClick={() => onEnterCohort(cohortId)}
                  >
                    {busy?.entering
                      ? copy.actions.enteringCohort
                      : enrollmentErrorFromHost && actionStatus?.kind === 'enter'
                        ? copy.actions.retry
                        : copy.actions.enterCohort}
                  </button>
                ) : null}

                {canShowRequestEnrollment ? (
                  <button
                    type="button"
                    className={`${styles.button} ${styles.buttonPrimary}`}
                    disabled={busy?.requesting === true}
                    onClick={() => onRequestEnrollment({ cohortId, language })}
                  >
                    {busy?.requesting
                      ? copy.actions.requestingEnrollment
                      : enrollmentErrorFromHost && actionStatus?.kind === 'enrollment'
                        ? copy.actions.retry
                        : copy.actions.requestEnrollment}
                  </button>
                ) : null}

                {canShowCancelEnrollment ? (
                  <button
                    type="button"
                    className={`${styles.button} ${styles.buttonDangerOutline}`}
                    disabled={busy?.withdrawing === true}
                    onClick={() => setConfirmKind('cancel_enrollment')}
                  >
                    {copy.actions.cancelEnrollment}
                  </button>
                ) : null}

                {canShowWithdrawConsent ? (
                  <button
                    type="button"
                    className={`${styles.button} ${styles.buttonDangerOutline}`}
                    disabled={busy?.withdrawing === true}
                    onClick={() => setConfirmKind('withdraw_consent')}
                  >
                    {copy.actions.withdrawConsent}
                  </button>
                ) : null}
              </div>
            ) : null}

            {confirmKind ? (
              <div
                className={styles.confirmPanel}
                role="alertdialog"
                aria-labelledby={confirmHeadingId}
                aria-describedby={confirmDescId}
                onKeyDown={handleConfirmKeyDown}
              >
                <h3 id={confirmHeadingId} className={styles.confirmTitle}>
                  {confirmKind === 'cancel_enrollment'
                    ? copy.confirmations.cancelEnrollmentTitle
                    : copy.confirmations.withdrawConsentTitle}
                </h3>
                <p id={confirmDescId} className={styles.confirmBody}>
                  {confirmKind === 'cancel_enrollment'
                    ? copy.confirmations.cancelEnrollmentBody
                    : copy.confirmations.withdrawConsentBody}
                </p>
                <div className={styles.actionsRow}>
                  <button
                    type="button"
                    className={`${styles.button} ${styles.buttonDanger}`}
                    disabled={busy?.withdrawing === true}
                    onClick={handleConfirmWithdrawal}
                  >
                    {busy?.withdrawing
                      ? copy.actions.withdrawing
                      : confirmKind === 'cancel_enrollment'
                        ? copy.confirmations.cancelEnrollmentConfirm
                        : copy.confirmations.withdrawConsentConfirm}
                  </button>
                  <button
                    type="button"
                    className={`${styles.button} ${styles.buttonOutline}`}
                    disabled={busy?.withdrawing === true}
                    onClick={() => setConfirmKind(null)}
                  >
                    {copy.actions.cancel}
                  </button>
                </div>
              </div>
            ) : null}
          </section>

          {canShowUpdateAlias ? (
            <section className={styles.card} aria-labelledby={`${baseId}-alias-heading`}>
              <div className={styles.cardTitleRow}>
                <UserRoundCheck size={20} className={styles.iconPrimary} aria-hidden="true" />
                <h2 id={`${baseId}-alias-heading`} className={styles.cardTitle}>
                  {copy.alias.sectionTitle}
                </h2>
              </div>
              <p className={styles.cardBody}>{copy.alias.sectionBody}</p>
              <form className={styles.form} onSubmit={handleAliasSubmit} noValidate>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor={aliasInputId}>
                    {copy.alias.label}
                  </label>
                  <input
                    id={aliasInputId}
                    type="text"
                    className={styles.input}
                    dir="auto"
                    autoComplete="off"
                    value={aliasDraft}
                    placeholder={copy.alias.placeholder}
                    disabled={busy?.updatingAlias === true}
                    aria-invalid={showAliasError}
                    aria-describedby={
                      showAliasError ? `${aliasHintId} ${aliasErrorId}` : aliasHintId
                    }
                    onChange={(event) => {
                      setAliasDraft(event.target.value);
                      setAliasDirty(true);
                    }}
                  />
                  <p id={aliasHintId} className={styles.hint}>
                    {copy.alias.hint}
                  </p>
                  {showAliasError && !aliasValidation.ok ? (
                    <p id={aliasErrorId} className={styles.fieldError} role="alert">
                      {aliasValidation.message}
                    </p>
                  ) : null}
                  {aliasErrorFromHost ? (
                    <p className={styles.fieldError} role="alert">
                      {aliasErrorFromHost}
                    </p>
                  ) : null}
                  {actionStatus?.kind === 'alias' && actionStatus.status === 'succeeded' ? (
                    <p className={styles.hint} role="status" aria-live="polite">
                      {actionStatus.message ||
                        (aliasValidation.ok
                          ? `${copy.alias.currentLabel}: ${aliasValidation.value}`
                          : copy.alias.currentLabel)}
                    </p>
                  ) : null}
                </div>
                <div className={styles.actionsRow}>
                  <button
                    type="submit"
                    className={`${styles.button} ${styles.buttonOutline}`}
                    disabled={
                      busy?.updatingAlias === true ||
                      !aliasValidation.ok ||
                      (!aliasDirty && !aliasErrorFromHost)
                    }
                  >
                    {busy?.updatingAlias
                      ? copy.alias.saving
                      : aliasErrorFromHost
                        ? copy.actions.retry
                        : copy.alias.save}
                  </button>
                </div>
              </form>
            </section>
          ) : null}
        </>
      )}

      <div className={styles.noticeBox} data-self-claim-notice="true">
        <LockKeyhole size={18} className={styles.iconPrimary} aria-hidden="true" />
        <div className={styles.noticeContent}>
          <p className={styles.noticeTitle}>{copy.noSelfClaimNotice.title}</p>
          <p className={styles.noticeText}>{copy.noSelfClaimNotice.body}</p>
        </div>
      </div>

      <section className={styles.card} aria-labelledby={`${baseId}-rules-heading`}>
        <h2 id={`${baseId}-rules-heading`} className={styles.cardTitle}>
          {copy.rules.sectionTitle}
        </h2>
        <p className={styles.cardBody}>{copy.rules.sectionBody}</p>
        <ul className={styles.rulesList}>
          {copy.rules.items.map((item) => (
            <li key={item.title} className={styles.ruleItem}>
              <p className={styles.ruleTitle}>{item.title}</p>
              <p className={styles.ruleBody}>{item.body}</p>
            </li>
          ))}
        </ul>
        <div className={styles.boundariesWrap}>
          <p className={styles.boundariesLabel}>{copy.rules.boundariesLabel}</p>
          <ul className={styles.boundariesList}>
            {copy.rules.boundaries.map((boundary) => (
              <li key={boundary} className={styles.boundaryChip}>
                <ShieldCheck size={14} className={styles.iconPrimary} aria-hidden="true" />
                <span>{boundary}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {canShowReport || canShowEscalate ? (
        <section className={styles.card} aria-labelledby={`${baseId}-safety-heading`}>
          <div className={styles.cardTitleRow}>
            <Flag size={20} className={styles.iconClay} aria-hidden="true" />
            <h2 id={`${baseId}-safety-heading`} className={styles.cardTitle}>
              {copy.safety.sectionTitle}
            </h2>
          </div>
          <p className={styles.cardBody}>{copy.safety.sectionBody}</p>

          {reportAwaitingHost &&
          actionStatus?.kind !== 'report' &&
          actionStatus?.kind !== 'escalate' ? (
            <div className={styles.noticeBox} role="status" aria-live="polite">
              <Info size={16} className={styles.iconPrimary} aria-hidden="true" />
              <p className={styles.noticeText}>{copy.status.waitingForHost}</p>
            </div>
          ) : null}

          {(actionStatus?.kind === 'report' || actionStatus?.kind === 'escalate') &&
          actionStatus.status === 'pending' ? (
            <div className={styles.noticeBox} role="status" aria-live="polite">
              <Info size={16} className={styles.iconPrimary} aria-hidden="true" />
              <p className={styles.noticeText}>
                {actionStatus.message || copy.status.waitingForHost}
              </p>
            </div>
          ) : null}

          {(actionStatus?.kind === 'report' || actionStatus?.kind === 'escalate') &&
          actionStatus.status === 'succeeded' &&
          actionStatus.message ? (
            <div className={styles.noticeBox} role="status" aria-live="polite">
              <ShieldCheck size={16} className={styles.iconPrimary} aria-hidden="true" />
              <p className={styles.noticeText}>{actionStatus.message}</p>
            </div>
          ) : null}

          {safetyErrorFromHost ? (
            <div className={styles.alertBox} role="alert">
              <AlertTriangle size={16} className={styles.iconClay} aria-hidden="true" />
              <p className={styles.alertText}>{safetyErrorFromHost}</p>
            </div>
          ) : null}

          <div className={styles.actionsRow}>
            {canShowReport ? (
              <button
                type="button"
                className={`${styles.button} ${styles.buttonOutline}`}
                disabled={busy?.reporting === true}
                onClick={() => {
                  setSafetyFormKind('report');
                  setReportSubmitted(false);
                }}
              >
                {copy.safety.openReportButton}
              </button>
            ) : null}

            {canShowEscalate ? (
              <button
                type="button"
                className={`${styles.button} ${styles.buttonDangerOutline}`}
                disabled={busy?.escalating === true}
                onClick={() => {
                  setSafetyFormKind('escalate');
                  setReportSubmitted(false);
                }}
              >
                {copy.safety.openEscalateButton}
              </button>
            ) : null}
          </div>

          {safetyFormKind ? (
            <div
              className={styles.inlineFormPanel}
              role="region"
              aria-labelledby={safetyFormHeadingId}
              onKeyDown={handleSafetyKeyDown}
            >
              <h3 id={safetyFormHeadingId} className={styles.cardTitle}>
                {safetyFormKind === 'escalate'
                  ? copy.safety.escalateTitle
                  : copy.safety.reportTitle}
              </h3>
              <p className={styles.hint}>
                {copy.safety.privacyNote} ({copy.safety.reporterRefLabel}:{' '}
                <span>{safeReporterRef}</span>)
              </p>
              <form className={styles.form} onSubmit={handleSafetySubmit} noValidate>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor={reasonSelectId}>
                    {copy.safety.reasonLabel}
                  </label>
                  <select
                    id={reasonSelectId}
                    className={styles.select}
                    value={reportReason}
                    disabled={busy?.reporting === true || busy?.escalating === true}
                    onChange={(event) => {
                      const next = event.target.value as CohortReportReason;
                      if ((COHORT_REPORT_REASONS as readonly string[]).includes(next)) {
                        setReportReason(next);
                      }
                    }}
                  >
                    {COHORT_REPORT_REASONS.map((reason) => (
                      <option key={reason} value={reason}>
                        {copy.safety.reasons[reason]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor={noteInputId}>
                    {copy.safety.noteLabel}{' '}
                    <span className={styles.optionalTag}>{copy.safety.noteOptional}</span>
                  </label>
                  <textarea
                    id={noteInputId}
                    className={styles.textarea}
                    dir="auto"
                    value={reportNote}
                    placeholder={copy.safety.notePlaceholder}
                    disabled={busy?.reporting === true || busy?.escalating === true}
                    aria-invalid={showReportNoteError}
                    aria-describedby={showReportNoteError ? noteErrorId : undefined}
                    onChange={(event) => setReportNote(event.target.value)}
                  />
                  {showReportNoteError && !reportValidation.ok ? (
                    <p id={noteErrorId} className={styles.fieldError} role="alert">
                      {reportValidation.message}
                    </p>
                  ) : null}
                </div>

                <div className={styles.actionsRow}>
                  <button
                    type="submit"
                    className={`${styles.button} ${
                      safetyFormKind === 'escalate'
                        ? styles.buttonDanger
                        : styles.buttonPrimary
                    }`}
                    disabled={
                      safetyFormKind === 'escalate'
                        ? busy?.escalating === true
                        : busy?.reporting === true
                    }
                  >
                    {safetyFormKind === 'escalate'
                      ? busy?.escalating
                        ? copy.safety.submittingEscalate
                        : copy.safety.submitEscalate
                      : busy?.reporting
                        ? copy.safety.submittingReport
                        : copy.safety.submitReport}
                  </button>
                  <button
                    type="button"
                    className={`${styles.button} ${styles.buttonQuiet}`}
                    disabled={busy?.reporting === true || busy?.escalating === true}
                    onClick={() => setSafetyFormKind(null)}
                  >
                    {copy.actions.cancel}
                  </button>
                </div>
              </form>
            </div>
          ) : null}
        </section>
      ) : null}

      <aside className={styles.safeExitCard} data-safe-exit="true">
        <div className={styles.safeExitText}>
          <p className={styles.safeExitTitle}>{copy.actions.safeExitTitle}</p>
          <p className={styles.safeExitBody}>{copy.actions.safeExitBody}</p>
        </div>
        <button
          type="button"
          className={`${styles.button} ${styles.buttonOutline}`}
          disabled={busy?.exiting === true}
          onClick={onExitToLocalReading}
        >
          <ArrowLeft size={18} aria-hidden="true" />
          <span>
            {busy?.exiting ? copy.actions.safeExitBusy : copy.actions.safeExitButton}
          </span>
        </button>
      </aside>
    </section>
  );
}

export function CohortView(props: CohortProps) {
  const resetKey = buildCohortScopeKey({
    scopeKey: props.scopeKey,
    cohortId: props.cohortId,
    enrollmentState: props.enrollmentState,
    schoolPilotEnabled: props.schoolPilotEnabled,
  });

  return <CohortWorkspace key={resetKey} {...props} />;
}
