import {
  COHORT_COPY,
  COHORT_LANGUAGE_OPTIONS,
  getCohortCopy,
  isCohortLanguage,
  type CohortAliasErrorCode,
  type CohortCopy,
  type CohortEnrollmentState,
  type CohortLanguage,
  type CohortReportReason,
} from './i18n';

export {
  COHORT_COPY,
  COHORT_LANGUAGE_OPTIONS,
  getCohortCopy,
  isCohortLanguage,
  type CohortAliasErrorCode,
  type CohortCopy,
  type CohortEnrollmentState,
  type CohortLanguage,
  type CohortReportReason,
};

export const COHORT_ENROLLMENT_STATES: readonly CohortEnrollmentState[] = [
  'pending',
  'denied',
  'expired',
  'consent_withdrawn',
  'authorized',
  'suspended',
] as const;

export const COHORT_ALLOWED_ROLES = [
  'minor_learner',
  'guardian',
  'school_moderator',
] as const;

export type CohortAllowedRole = (typeof COHORT_ALLOWED_ROLES)[number];

export type CohortRole = CohortAllowedRole | 'adult' | 'unknown_age';

export const COHORT_REPORT_REASONS: readonly CohortReportReason[] = [
  'harassment',
  'personal_info_exposed',
  'unsafe_content',
  'contact_attempt',
  'impersonation',
  'guardian_concern',
  'other',
] as const;

export type CohortCapabilities = {
  canViewEnrollment?: boolean;
  canRequestEnrollment?: boolean;
  canUpdateAlias?: boolean;
  canWithdrawConsent?: boolean;
  canEnterCohort?: boolean;
  canFileReport?: boolean;
  canEscalateToModerator?: boolean;
  /** Safe exit always defaults to true and cannot be revoked. */
  canExitToLocalReading?: boolean;
};

export type ResolvedCohortCapabilities = {
  canViewEnrollment: boolean;
  canRequestEnrollment: boolean;
  canUpdateAlias: boolean;
  canWithdrawConsent: boolean;
  canEnterCohort: boolean;
  canFileReport: boolean;
  canEscalateToModerator: boolean;
  canExitToLocalReading: true;
};

/**
 * Self-claimed values passed by untrusted forms or callers.
 * Never used for authorization or privilege grants; never rendered as trusted identity.
 */
export type CohortSelfClaimedInput = {
  role?: string;
  className?: string;
  email?: string;
};

export type CohortAccessInput = {
  enrollmentState: CohortEnrollmentState | string | undefined;
  role?: CohortRole | string;
  serverAttested?: boolean;
  /** Defaults strictly to false. Must be true to allow cohort entry. */
  schoolPilotEnabled?: boolean;
  capabilities?: CohortCapabilities;
  /** Explicitly ignored — grants zero privileges. */
  selfClaimed?: CohortSelfClaimedInput;
};

export type CohortAccessEvaluation = {
  effectiveState: CohortEnrollmentState;
  roleDenied: boolean;
  pilotDisabled: boolean;
  serverAttested: boolean;
  ignoredSelfClaims: boolean;
  isRevoked: boolean;
  isSuspended: boolean;
  isDenied: boolean;
  isExpired: boolean;
  isPending: boolean;
  capabilities: ResolvedCohortCapabilities;
  canViewEnrollment: boolean;
  canRequestEnrollment: boolean;
  canCancelEnrollment: boolean;
  canWithdrawConsent: boolean;
  canUpdateAlias: boolean;
  canEnterCohort: boolean;
  canFileReport: boolean;
  canEscalateToModerator: boolean;
  canExitToLocalReading: true;
  boundaries: {
    rostersExposed: false;
    directChatAllowed: false;
    adultRoomsAllowed: false;
    minorPersonalizationAllowed: false;
  };
};

export type CohortAliasValidation =
  | { ok: true; value: string; graphemes: number }
  | { ok: false; code: CohortAliasErrorCode; message: string; graphemes: number };

export type CohortReportDraftValidation =
  | { ok: true; reason: CohortReportReason; note?: string }
  | { ok: false; field: 'reason' | 'note'; message: string };

export const MIN_COHORT_ALIAS_GRAPHEMES = 2;
export const MAX_COHORT_ALIAS_GRAPHEMES = 32;
export const MAX_COHORT_ALIAS_CODE_UNITS = 128;
export const MAX_COHORT_REPORT_NOTE_GRAPHEMES = 500;
export const MAX_COHORT_REPORT_NOTE_CODE_UNITS = 2000;

// Reject ASCII/C1 control chars, bidi overrides/isolates, zero-width space, and BOM.
// Intentionally allows ZWNJ (U+200C) and ZWJ (U+200D) for Kannada and Devanagari orthography.
const UNSUPPORTED_CHARS_RE =
  /[\u0000-\u001F\u007F-\u009F\u200B\u202A-\u202E\u2066-\u2069\uFEFF]/;

const EMAIL_RE =
  /(?:[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})|(?:mailto:)|(?:\b[a-z0-9._%+-]+\s*(?:\(|\[)?at(?:\)|\])?\s*[a-z0-9.-]+\s*(?:\(|\[)?dot(?:\)|\])?\s*[a-z]{2,}\b)/i;

const HANDLE_RE = /(?:^|[\s,(])@[a-z0-9_.-]{2,}/i;

const URL_RE =
  /(?:https?:\/\/|ftp:\/\/|tel:|sms:|whatsapp:|www\.|(?:^|[\s,(])(?:[a-z0-9-]+\.)+(?:com|in|org|net|edu|gov|io|me|ly|gg|co|app|info|xyz)(?:\/|\b))/i;

export function isCohortEnrollmentState(value: unknown): value is CohortEnrollmentState {
  return (
    typeof value === 'string' &&
    (COHORT_ENROLLMENT_STATES as readonly string[]).includes(value)
  );
}

export function isAllowedCohortRole(value: unknown): value is CohortAllowedRole {
  return (
    typeof value === 'string' &&
    (COHORT_ALLOWED_ROLES as readonly string[]).includes(value)
  );
}

export function isCohortReportReason(value: unknown): value is CohortReportReason {
  return (
    typeof value === 'string' &&
    (COHORT_REPORT_REASONS as readonly string[]).includes(value)
  );
}

export function countCohortGraphemes(text: string): number {
  if (!text) return 0;
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text))
      .length;
  }
  return Array.from(text).length;
}

/**
 * Normalizes ASCII, Kannada, Devanagari, Arabic-Indic, Extended Arabic-Indic,
 * and fullwidth digits into ASCII '0'-'9' for phone-number leak detection.
 */
export function normalizeDigitsForSafety(input: string): string {
  let out = '';
  for (const ch of input) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    if (cp >= 0x0ce6 && cp <= 0x0cef) {
      // Kannada digits ೦-೯
      out += String(cp - 0x0ce6);
    } else if (cp >= 0x0966 && cp <= 0x096f) {
      // Devanagari digits ०-९
      out += String(cp - 0x0966);
    } else if (cp >= 0x0660 && cp <= 0x0669) {
      // Arabic-Indic digits
      out += String(cp - 0x0660);
    } else if (cp >= 0x06f0 && cp <= 0x06f9) {
      // Extended Arabic-Indic digits
      out += String(cp - 0x06f0);
    } else if (cp >= 0xff10 && cp <= 0xff19) {
      // Fullwidth digits
      out += String(cp - 0xff10);
    } else {
      out += ch;
    }
  }
  return out;
}

function containsPhoneNumber(raw: string): boolean {
  const normalized = normalizeDigitsForSafety(raw);
  // Count total digits after stripping benign separators (spaces, dashes, parens, dots, +, ZWNJ/ZWJ).
  const digitsOnly = normalized.replace(/[^\d]/g, '');
  if (digitsOnly.length >= 7) {
    return true;
  }
  return false;
}

export function validateCohortAlias(
  raw: string,
  language: CohortLanguage = 'en',
): CohortAliasValidation {
  const copy = getCohortCopy(language);
  const errors = copy.alias.errors;

  if (typeof raw !== 'string' || raw.length === 0) {
    return { ok: false, code: 'empty', message: errors.empty, graphemes: 0 };
  }

  if (UNSUPPORTED_CHARS_RE.test(raw)) {
    return {
      ok: false,
      code: 'control-chars',
      message: errors['control-chars'],
      graphemes: countCohortGraphemes(raw.trim()),
    };
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: false, code: 'whitespace', message: errors.whitespace, graphemes: 0 };
  }

  const graphemes = countCohortGraphemes(trimmed);
  if (graphemes < MIN_COHORT_ALIAS_GRAPHEMES) {
    return { ok: false, code: 'too-short', message: errors['too-short'], graphemes };
  }

  if (graphemes > MAX_COHORT_ALIAS_GRAPHEMES || trimmed.length > MAX_COHORT_ALIAS_CODE_UNITS) {
    return { ok: false, code: 'too-long', message: errors['too-long'], graphemes };
  }

  if (EMAIL_RE.test(trimmed)) {
    return { ok: false, code: 'email', message: errors.email, graphemes };
  }

  if (HANDLE_RE.test(trimmed) || trimmed.includes('@')) {
    return { ok: false, code: 'handle', message: errors.handle, graphemes };
  }

  if (URL_RE.test(trimmed)) {
    return { ok: false, code: 'url', message: errors.url, graphemes };
  }

  if (containsPhoneNumber(trimmed)) {
    return { ok: false, code: 'phone', message: errors.phone, graphemes };
  }

  return { ok: true, value: trimmed, graphemes };
}

export function validateCohortReportDraft(
  draft: { reason: string; note?: string },
  language: CohortLanguage = 'en',
): CohortReportDraftValidation {
  const copy = getCohortCopy(language);
  if (!isCohortReportReason(draft.reason)) {
    return {
      ok: false,
      field: 'reason',
      message: copy.safety.reasonLabel,
    };
  }

  const rawNote = draft.note ?? '';
  if (typeof rawNote !== 'string') {
    return { ok: false, field: 'note', message: copy.safety.noteControlChars };
  }

  if (rawNote.length > 0 && UNSUPPORTED_CHARS_RE.test(rawNote)) {
    return { ok: false, field: 'note', message: copy.safety.noteControlChars };
  }

  const trimmed = rawNote.trim();
  if (trimmed.length === 0) {
    return { ok: true, reason: draft.reason };
  }

  const graphemes = countCohortGraphemes(trimmed);
  if (
    graphemes > MAX_COHORT_REPORT_NOTE_GRAPHEMES ||
    trimmed.length > MAX_COHORT_REPORT_NOTE_CODE_UNITS
  ) {
    return { ok: false, field: 'note', message: copy.safety.noteTooLong };
  }

  return { ok: true, reason: draft.reason, note: trimmed };
}

export function resolveCohortCapabilities(
  input?: CohortCapabilities,
): ResolvedCohortCapabilities {
  return {
    canViewEnrollment: input?.canViewEnrollment === true,
    canRequestEnrollment: input?.canRequestEnrollment === true,
    canUpdateAlias: input?.canUpdateAlias === true,
    canWithdrawConsent: input?.canWithdrawConsent === true,
    canEnterCohort: input?.canEnterCohort === true,
    canFileReport: input?.canFileReport === true,
    canEscalateToModerator: input?.canEscalateToModerator === true,
    // Safety invariant: exit to local reading stays enabled regardless of input.
    canExitToLocalReading: true,
  };
}

/**
 * Evaluates effective managed cohort permissions fail-closed.
 * - `schoolPilotEnabled` defaults to false; cohort entry is blocked when false.
 * - `serverAttested` defaults to false; cohort entry and alias edits require true.
 * - Unknown/invalid roles, `'adult'`, and `'unknown_age'` are denied.
 * - Self-claimed role/class/email values are explicitly ignored and grant zero privileges.
 */
export function resolveCohortAccess(input: CohortAccessInput): CohortAccessEvaluation {
  const effectiveState: CohortEnrollmentState = isCohortEnrollmentState(input.enrollmentState)
    ? input.enrollmentState
    : 'denied';

  const roleDenied = !isAllowedCohortRole(input.role);
  const pilotDisabled = input.schoolPilotEnabled !== true;
  const serverAttested = input.serverAttested === true;
  const ignoredSelfClaims = Boolean(
    input.selfClaimed &&
      (input.selfClaimed.role !== undefined ||
        input.selfClaimed.className !== undefined ||
        input.selfClaimed.email !== undefined),
  );

  const capabilities = resolveCohortCapabilities(input.capabilities);

  const isRevoked = effectiveState === 'consent_withdrawn';
  const isSuspended = effectiveState === 'suspended';
  const isExpired = effectiveState === 'expired';
  const isPending = effectiveState === 'pending';
  const isDenied = roleDenied || effectiveState === 'denied';

  const canViewEnrollment = !roleDenied && capabilities.canViewEnrollment;

  const canRequestEnrollment =
    !roleDenied &&
    !pilotDisabled &&
    capabilities.canRequestEnrollment &&
    (effectiveState === 'denied' ||
      effectiveState === 'expired' ||
      effectiveState === 'consent_withdrawn');

  const canCancelEnrollment =
    !roleDenied && isPending && capabilities.canWithdrawConsent;

  const canWithdrawConsent =
    !roleDenied &&
    (effectiveState === 'authorized' || isSuspended) &&
    capabilities.canWithdrawConsent;

  const canUpdateAlias =
    !roleDenied &&
    !pilotDisabled &&
    serverAttested &&
    (effectiveState === 'authorized' || isPending) &&
    capabilities.canUpdateAlias;

  const canEnterCohort =
    !roleDenied &&
    !pilotDisabled &&
    serverAttested &&
    effectiveState === 'authorized' &&
    capabilities.canEnterCohort;

  return {
    effectiveState,
    roleDenied,
    pilotDisabled,
    serverAttested,
    ignoredSelfClaims,
    isRevoked,
    isSuspended,
    isDenied,
    isExpired,
    isPending,
    capabilities,
    canViewEnrollment,
    canRequestEnrollment,
    canCancelEnrollment,
    canWithdrawConsent,
    canUpdateAlias,
    canEnterCohort,
    canFileReport: capabilities.canFileReport,
    canEscalateToModerator: capabilities.canEscalateToModerator,
    canExitToLocalReading: true,
    boundaries: {
      rostersExposed: false,
      directChatAllowed: false,
      adultRoomsAllowed: false,
      minorPersonalizationAllowed: false,
    },
  };
}

/**
 * Deterministic reset key for mid-session revocation, account switching,
 * cohort switching, or toggling the school pilot gate.
 */
export function buildCohortScopeKey(args: {
  scopeKey?: string;
  cohortId: string;
  enrollmentState: CohortEnrollmentState | string | undefined;
  schoolPilotEnabled?: boolean;
}): string {
  const scope = args.scopeKey ?? '';
  const state = isCohortEnrollmentState(args.enrollmentState) ? args.enrollmentState : 'denied';
  const pilot = args.schoolPilotEnabled === true;
  return `${scope}\0${args.cohortId}\0${state}\0${pilot}`;
}

export function formatCohortRoleLabel(
  role: CohortRole | string | undefined,
  language: CohortLanguage = 'en',
): string {
  const names = getCohortCopy(language).enrollmentMeta.roleNames;
  if (role === 'minor_learner') return names.minor_learner;
  if (role === 'guardian') return names.guardian;
  if (role === 'school_moderator') return names.school_moderator;
  return names.unknown;
}
