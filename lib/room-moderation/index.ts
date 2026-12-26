export type ModerationAccessState =
  | 'authorized'
  | 'revoked'
  | 'unauthorized'
  | 'pending';

export type ModerationLocale = 'en' | 'kn' | 'hi';

export type ModerationCaseStatus =
  | 'open'
  | 'triaged'
  | 'escalated'
  | 'action_taken'
  | 'closed';

export type ModerationSeverity = 'low' | 'medium' | 'high' | 'critical';

export type ModerationReasonCode =
  | 'harassment'
  | 'spam'
  | 'privacy'
  | 'off-topic'
  | 'unsafe-content'
  | 'hate-speech'
  | 'other';

export type ModerationActionType =
  | 'triage'
  | 'remove_content'
  | 'set_slow_mode'
  | 'ban_member'
  | 'escalate'
  | 'close_case'
  | 'send_reporter_feedback';

/**
 * Explicit server-supplied moderator capabilities.
 * Fail-closed: every omitted or non-`true` flag evaluates to `false`.
 * Browser code must never infer, assign, or elevate these capabilities.
 */
export type ModerationCapabilities = {
  canViewQueue: boolean;
  canTriage: boolean;
  canRemoveContent: boolean;
  canSetSlowMode: boolean;
  canBanMember: boolean;
  canEscalate: boolean;
  canCloseCase: boolean;
  canSendReporterFeedback: boolean;
};

export const DEFAULT_MODERATION_CAPABILITIES: Readonly<ModerationCapabilities> =
  Object.freeze({
    canViewQueue: false,
    canTriage: false,
    canRemoveContent: false,
    canSetSlowMode: false,
    canBanMember: false,
    canEscalate: false,
    canCloseCase: false,
    canSendReporterFeedback: false,
  });

export const ACTION_CAPABILITY_MAP: Readonly<
  Record<ModerationActionType, keyof ModerationCapabilities>
> = Object.freeze({
  triage: 'canTriage',
  remove_content: 'canRemoveContent',
  set_slow_mode: 'canSetSlowMode',
  ban_member: 'canBanMember',
  escalate: 'canEscalate',
  close_case: 'canCloseCase',
  send_reporter_feedback: 'canSendReporterFeedback',
});

export const REQUIRES_CONFIRMATION_ACTIONS: readonly ModerationActionType[] =
  Object.freeze(['remove_content', 'ban_member', 'escalate', 'close_case']);

export type ModerationAuditEntry = {
  entryId: string;
  action: ModerationActionType | 'report_created' | 'appeal_opened';
  actorRef: string;
  reasonCode?: ModerationReasonCode;
  occurredAt: string;
  summary: string;
};

export type ModerationCase = {
  caseId: string;
  reportId: string;
  caseVersion: number;
  roomId: string;
  roomTitle?: string;
  messageId?: string;
  authorId?: string;
  /** Pseudonymous room alias only; never legal name or email. */
  authorAlias?: string;
  /** Opaque server-issued reporter reference; never legal name, email, or raw user ID. */
  reporterRef: string;
  reasonCode: ModerationReasonCode;
  severity: ModerationSeverity;
  status: ModerationCaseStatus;
  reportedAt: string;
  updatedAt?: string;
  language?: ModerationLocale | string;
  /** Optional multilingual note submitted by the reporter. */
  reporterNote?: string;
  /** Reported message excerpt; kept collapsed and unrendered by default. */
  excerpt?: string;
  roomSlowModeSeconds?: number;
  stale?: boolean;
  appealPending?: boolean;
  auditTrail?: readonly ModerationAuditEntry[];
};

export type ModerationActionIntent = {
  caseId: string;
  caseVersion: number;
  roomId: string;
  action: ModerationActionType;
  reasonCode: ModerationReasonCode;
  note?: string;
  durationSeconds?: number;
  reporterFeedback?: string;
  clientActionId: string;
  requestedAt: string;
};

export type ModerationBusyState = {
  /** Disables all mutations globally (e.g. session refresh or access re-check). */
  global?: boolean;
  /** Refreshing the queue list. */
  refreshingQueue?: boolean;
  /** Case IDs currently being refreshed from the server. */
  refreshingCaseIds?: readonly string[];
  /** Case IDs with any in-flight mutation. */
  caseIds?: readonly string[];
  /** Composite `${caseId}:${action}` keys for in-flight actions. */
  actionKeys?: readonly string[];
  /** Map of caseId -> in-flight action type. */
  inFlightActionByCaseId?: Readonly<Record<string, ModerationActionType>>;
};

export type ModerationReasonOption = {
  value: ModerationReasonCode;
  label: string;
  localizedLabels: Readonly<Record<ModerationLocale, string>>;
};

export type ReporterFeedbackTemplateId =
  | 'action_taken'
  | 'no_violation'
  | 'under_review'
  | 'duplicate_closed';

export type ReporterFeedbackTemplate = {
  id: ReporterFeedbackTemplateId;
  label: string;
  text: string;
};

export type DurationPreset = {
  label: string;
  seconds: number;
};

export type CoverageChecklistItem = {
  id: string;
  phase: string;
  title: string;
  targetSla: string;
  ownerRole: string;
  steps: readonly string[];
  escalationNote?: string;
};

export type ValidationResult =
  | { ok: true; value: string }
  | { ok: false; reason: string };

export const MAX_AUDIT_NOTE_LENGTH = 500;
export const MAX_REPORTER_FEEDBACK_LENGTH = 400;
export const MAX_SLOW_MODE_SECONDS = 3600;
export const MAX_BAN_DURATION_SECONDS = 365 * 24 * 60 * 60;

export const MODERATION_REASON_OPTIONS: readonly ModerationReasonOption[] =
  Object.freeze([
    {
      value: 'harassment',
      label: 'Harassment or disrespect',
      localizedLabels: {
        en: 'Harassment or disrespect',
        kn: 'ಕಿರುಕುಳ ಅಥವಾ ಅಗೌರವ',
        hi: 'उत्पीड़न या असम्मान',
      },
    },
    {
      value: 'spam',
      label: 'Spam or repeated noise',
      localizedLabels: {
        en: 'Spam or repeated noise',
        kn: 'ಸ್ಪ್ಯಾಮ್ ಅಥವಾ ಪುನರಾವರ್ತಿತ ಗದ್ದಲ',
        hi: 'स्पैम या बार-बार दोहराव',
      },
    },
    {
      value: 'privacy',
      label: 'Personal or contact details shared',
      localizedLabels: {
        en: 'Personal or contact details shared',
        kn: 'ವೈಯಕ್ತಿಕ ಅಥವಾ ಸಂಪರ್ಕ ವಿವರಗಳ ಹಂಚಿಕೆ',
        hi: 'व्यक्तिगत या संपर्क जानकारी साझा की गई',
      },
    },
    {
      value: 'unsafe-content',
      label: 'Unsafe or harmful content',
      localizedLabels: {
        en: 'Unsafe or harmful content',
        kn: 'ಅಸುರಕ್ಷಿತ ಅಥವಾ ಹಾನಿಕಾರಕ ವಿಷಯ',
        hi: 'असुरक्षित या हानिकारक सामग्री',
      },
    },
    {
      value: 'hate-speech',
      label: 'Hate speech or slurs',
      localizedLabels: {
        en: 'Hate speech or slurs',
        kn: 'ದ್ವೇಷ ಭಾಷಣ ಅಥವಾ ಅವಮಾನಕರ ಪದಗಳು',
        hi: 'घृणास्पद भाषा या अपशब्द',
      },
    },
    {
      value: 'off-topic',
      label: 'Off-topic for this study room',
      localizedLabels: {
        en: 'Off-topic for this study room',
        kn: 'ಈ ಅಧ್ಯಯನ ಕೋಣೆಯ ವಿಷಯಕ್ಕೆ ಸಂಬಂಧಿಸದಿರುವುದು',
        hi: 'इस अध्ययन कक्ष के विषय से बाहर',
      },
    },
    {
      value: 'other',
      label: 'Other concern',
      localizedLabels: {
        en: 'Other concern',
        kn: 'ಇತರ ಕಾಳಜಿ',
        hi: 'अन्य चिंता',
      },
    },
  ]);

export const SLOW_MODE_PRESETS: readonly DurationPreset[] = Object.freeze([
  { label: 'Off (0s)', seconds: 0 },
  { label: '15 seconds', seconds: 15 },
  { label: '30 seconds', seconds: 30 },
  { label: '1 minute', seconds: 60 },
  { label: '5 minutes', seconds: 300 },
  { label: '15 minutes', seconds: 900 },
]);

export const BAN_DURATION_PRESETS: readonly DurationPreset[] = Object.freeze([
  { label: '1 hour', seconds: 3600 },
  { label: '24 hours', seconds: 86400 },
  { label: '7 days', seconds: 604800 },
  { label: '30 days', seconds: 2592000 },
]);

/**
 * Non-revealing reporter feedback templates.
 * None of these reveal internal moderator actions, ban durations, or private notes.
 */
export const REPORTER_FEEDBACK_TEMPLATES: readonly ReporterFeedbackTemplate[] =
  Object.freeze([
    {
      id: 'action_taken',
      label: 'Report reviewed and action taken',
      text: 'Thank you for helping keep this study room respectful. Our moderation team reviewed your report and took appropriate action.',
    },
    {
      id: 'no_violation',
      label: 'No violation found',
      text: 'Thank you for your report. Our moderation team reviewed the passage and did not find a violation of the study room guidelines.',
    },
    {
      id: 'under_review',
      label: 'Logged for further review',
      text: 'Thank you for flagging this passage. Your report has been logged for closer review by our moderation team.',
    },
    {
      id: 'duplicate_closed',
      label: 'Already reviewed',
      text: 'Thank you for reporting this. This item was already reviewed under an earlier report and handled appropriately.',
    },
  ]);

/**
 * Practical moderator coverage and incident response checklist.
 */
export const MODERATOR_COVERAGE_CHECKLIST: readonly CoverageChecklistItem[] =
  Object.freeze([
    {
      id: 'shift-coverage',
      phase: 'Coverage',
      title: 'Shift coverage & handoff',
      targetSla: 'Continuous queue ownership',
      ownerRole: 'On-duty Lead Moderator',
      steps: [
        'Confirm primary and backup moderator coverage for English, Kannada, and Hindi queues before each shift.',
        'Record open escalated cases and active slow-mode rooms in the shift handoff log without copying reporter contact details.',
        'Verify revoked or offboarded moderator accounts have lost server-side queue capabilities.',
      ],
    },
    {
      id: 'triage-sla',
      phase: 'Triage',
      title: 'Triage SLA & severity ordering',
      targetSla: 'Critical: 15m · High: 1h · Standard: 24h',
      ownerRole: 'Triage Moderator',
      steps: [
        'Work critical and high-severity unsafe or privacy reports first, oldest reported timestamp first.',
        'Refresh any case marked stale before acting so concurrent moderator decisions are never overwritten.',
        'Apply the lowest effective intervention (triage note or slow mode) before escalated bans when appropriate.',
      ],
    },
    {
      id: 'escalation-path',
      phase: 'Escalation',
      title: 'Escalation path & safety handoff',
      targetSla: 'Immediate for critical safety or legal risk',
      ownerRole: 'Trust & Safety Escalation Lead',
      steps: [
        'Escalate credible harm, illegal content, or repeated coordinated harassment with a concise neutral reason code.',
        'Do not copy sensitive excerpts into external chat apps or unencrypted documents.',
        'Pause room posting with slow mode only when authorised by server capabilities while escalation is reviewed.',
      ],
      escalationNote: 'Use the server-backed Escalate / Appeal workflow so audit history stays intact.',
    },
    {
      id: 'reporter-privacy',
      phase: 'Privacy',
      title: 'Reporter privacy verification',
      targetSla: 'Every case & feedback message',
      ownerRole: 'Handling Moderator',
      steps: [
        'Refer to reporters only by opaque reporterRef identifiers — never names, emails, or account IDs.',
        'Keep reported excerpts collapsed until needed and keep contact details redacted by default.',
        'Send only non-revealing reporter feedback templates; never disclose ban durations, warnings, or internal notes.',
      ],
    },
    {
      id: 'ban-review-appeal',
      phase: 'Appeals',
      title: 'Ban review & appeal handoff',
      targetSla: 'Acknowledge appeal within 48h',
      ownerRole: 'Independent Review Moderator',
      steps: [
        'Confirm every ban action has a documented reason code, bounded duration, and audited case version.',
        'Route contested bans to a different moderator than the original issuer when shift staffing allows.',
        'Record appeal outcomes on the case record without exposing reporter identity to the banned participant.',
      ],
    },
    {
      id: 'incident-closure',
      phase: 'Closure',
      title: 'Incident closure & post-review',
      targetSla: 'Close within 24h of final action',
      ownerRole: 'Handling Moderator',
      steps: [
        'Confirm content removals, room slow-mode timers, and reporter feedback status match server state.',
        'Select a clear closure reason code and neutral audit note before confirming case closure.',
        'Flag recurring abuse patterns or multilingual label gaps for the next weekly moderator sync.',
      ],
    },
  ]);

const CONTROL_CHAR_PATTERN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const ALL_CONTROL_PATTERN = /[\u0000-\u001f\u007f]/;
const BIDI_OVERRIDE_PATTERN = /[\u202a-\u202e\u2066-\u2069]/;
const EMAIL_PATTERN = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const SINGLE_EMAIL_PATTERN = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const URL_PATTERN = /\b(?:https?:\/\/|www\.)\S+/gi;
const SINGLE_URL_PATTERN = /\b(?:https?:\/\/|www\.)\S+/i;
const PHONE_CANDIDATE_PATTERN = /(?:\+?\d[\d\s().-]{6,}\d)/g;

/**
 * Patterns forbidden in outgoing reporter feedback so private moderator actions,
 * internal notes, ban durations, or identities are never leaked to reporters.
 */
const PRIVATE_FEEDBACK_LEAK_PATTERNS: readonly { pattern: RegExp; reason: string }[] = [
  {
    pattern: /\b(internal|audit|private|mod(?:erator)?)\s+note\b/i,
    reason: 'Reporter feedback must not reference internal or moderator notes.',
  },
  {
    pattern: /\b(ban(?:ned)?|suspend(?:ed)?|mute[sd]?)\b[^.]{0,40}\bfor\s+\d+/i,
    reason: 'Reporter feedback must not reveal ban or suspension durations.',
  },
  {
    pattern: /\b(?:ban(?:ned)?|suspend(?:ed)?|mute[sd]?)\s+(?:the\s+)?(?:user|member|author|account)\b/i,
    reason: 'Reporter feedback must not disclose specific penalties taken on another member.',
  },
  {
    pattern: /\b\d+\s*[- ]?(?:hour|hr|day|week|month|year|minute|min)s?\s+(?:ban|suspension|timeout|mute)\b/i,
    reason: 'Reporter feedback must not reveal ban or suspension durations.',
  },
  {
    pattern: /\bpermanent(?:ly)?\s+(?:ban(?:ned)?|suspend(?:ed)?|removed)\b/i,
    reason: 'Reporter feedback must not disclose permanent moderation penalties.',
  },
  {
    pattern: /\bslow[\s-]?mode\s+(?:set|enabled|changed|updated)\b/i,
    reason: 'Reporter feedback must not disclose room moderation controls.',
  },
  {
    pattern: /\bescalated\s+to\b/i,
    reason: 'Reporter feedback must not reveal internal escalation routing.',
  },
  {
    pattern: /\b(?:warned|disciplined|penalized)\s+(?:the\s+)?(?:user|member|author|account)\b/i,
    reason: 'Reporter feedback must not disclose specific actions taken on another member.',
  },
  {
    pattern: /\b(?:case\s*version|user\s*id|author\s*id|ip\s*address|reporter\s*ref)\b/i,
    reason: 'Reporter feedback must not expose internal identifiers.',
  },
  {
    pattern: /\bmoderator\s+[a-z0-9._-]{2,}\s+(?:decided|closed|banned|removed)\b/i,
    reason: 'Reporter feedback must not disclose individual moderator identities.',
  },
];

const SEVERITY_RANK: Readonly<Record<ModerationSeverity, number>> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const STATUS_RANK: Readonly<Record<ModerationCaseStatus, number>> = {
  open: 5,
  escalated: 4,
  triaged: 3,
  action_taken: 2,
  closed: 1,
};

function codePointLength(value: string): number {
  return Array.from(value).length;
}

function collapseSpaces(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function stripHiddenControlChars(value: string): string {
  return value
    .replace(new RegExp(CONTROL_CHAR_PATTERN.source, 'g'), '')
    .replace(new RegExp(BIDI_OVERRIDE_PATTERN.source, 'g'), '');
}

function looksLikePhone(candidate: string): boolean {
  const digits = candidate.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function containsPhoneNumber(value: string): boolean {
  const matches = value.match(PHONE_CANDIDATE_PATTERN);
  if (!matches) return false;
  return matches.some(looksLikePhone);
}

/**
 * Strictly normalizes server-supplied capabilities. Fail-closed: only literal `true`
 * enables a capability; missing, null, undefined, or non-boolean values return `false`.
 */
export function resolveCapabilities(
  capabilities?: Partial<ModerationCapabilities>,
): ModerationCapabilities {
  if (!capabilities || typeof capabilities !== 'object') {
    return { ...DEFAULT_MODERATION_CAPABILITIES };
  }
  return {
    canViewQueue: capabilities.canViewQueue === true,
    canTriage: capabilities.canTriage === true,
    canRemoveContent: capabilities.canRemoveContent === true,
    canSetSlowMode: capabilities.canSetSlowMode === true,
    canBanMember: capabilities.canBanMember === true,
    canEscalate: capabilities.canEscalate === true,
    canCloseCase: capabilities.canCloseCase === true,
    canSendReporterFeedback: capabilities.canSendReporterFeedback === true,
  };
}

export function canAccessModerationQueue(
  access: ModerationAccessState,
  capabilities?: Partial<ModerationCapabilities>,
): boolean {
  return access === 'authorized' && resolveCapabilities(capabilities).canViewQueue;
}

export function hasCapabilityForAction(
  capabilities: Partial<ModerationCapabilities> | undefined,
  action: ModerationActionType,
): boolean {
  const resolved = resolveCapabilities(capabilities);
  return resolved[ACTION_CAPABILITY_MAP[action]] === true;
}

export function requiresConfirmation(action: ModerationActionType): boolean {
  return REQUIRES_CONFIRMATION_ACTIONS.includes(action);
}

export function getAvailableActions(
  capabilities?: Partial<ModerationCapabilities>,
): ModerationActionType[] {
  const resolved = resolveCapabilities(capabilities);
  return (Object.keys(ACTION_CAPABILITY_MAP) as ModerationActionType[]).filter(
    (action) => resolved[ACTION_CAPABILITY_MAP[action]] === true,
  );
}

/**
 * Sanitizes an opaque reporter reference so accidental emails, phone numbers, URLs,
 * or raw control characters are never surfaced in moderator UI.
 */
export function sanitizeReporterRef(raw: string): string {
  const cleaned = collapseSpaces(stripHiddenControlChars(raw));
  if (!cleaned) return 'redacted-ref';
  if (
    cleaned.includes('@') ||
    SINGLE_EMAIL_PATTERN.test(cleaned) ||
    SINGLE_URL_PATTERN.test(cleaned) ||
    containsPhoneNumber(cleaned)
  ) {
    return 'redacted-ref';
  }
  // Reject whitespace-separated full names when they look like "First Last" prose without digits/dashes.
  if (/\s/.test(cleaned)) {
    return 'redacted-ref';
  }
  return Array.from(cleaned).slice(0, 40).join('');
}

export function sanitizeAuthorAlias(raw?: string): string {
  if (!raw) return 'Participant';
  const cleaned = collapseSpaces(stripHiddenControlChars(raw));
  if (
    !cleaned ||
    cleaned.includes('@') ||
    SINGLE_EMAIL_PATTERN.test(cleaned) ||
    SINGLE_URL_PATTERN.test(cleaned) ||
    containsPhoneNumber(cleaned)
  ) {
    return 'Participant';
  }
  return Array.from(cleaned).slice(0, 40).join('');
}

/**
 * Strips hidden control/bidi characters and, unless `showSensitiveContent` is explicitly
 * `true`, redacts email addresses, phone numbers, and external links from displayed excerpts.
 */
export function sanitizeSensitiveExcerpt(
  raw: string | undefined,
  options?: { showSensitiveContent?: boolean },
): string {
  if (!raw) return '';
  let text = stripHiddenControlChars(raw.replace(/\r\n/g, '\n'));
  if (options?.showSensitiveContent !== true) {
    text = text.replace(EMAIL_PATTERN, '[redacted email]');
    text = text.replace(URL_PATTERN, '[redacted link]');
    text = text.replace(PHONE_CANDIDATE_PATTERN, (match) =>
      looksLikePhone(match) ? '[redacted phone]' : match,
    );
  }
  return text.trim();
}

export function formatModerationTimestamp(iso?: string): string {
  if (!iso) return 'Unknown time';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Unknown time';
  const date = new Date(ms);
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  return `${day}/${month} · ${hours}:${minutes} UTC`;
}

export function formatModerationReason(
  reasonCode: ModerationReasonCode | string,
  locale: ModerationLocale = 'en',
): string {
  const match = MODERATION_REASON_OPTIONS.find((item) => item.value === reasonCode);
  if (!match) return stripHiddenControlChars(String(reasonCode)).trim() || 'Other concern';
  return match.localizedLabels[locale] ?? match.label;
}

export function formatModerationStatus(status: ModerationCaseStatus): string {
  switch (status) {
    case 'open':
      return 'Open';
    case 'triaged':
      return 'Triaged';
    case 'escalated':
      return 'Escalated';
    case 'action_taken':
      return 'Action taken';
    case 'closed':
      return 'Closed';
  }
}

export function formatCaseSeverity(severity: ModerationSeverity): string {
  switch (severity) {
    case 'critical':
      return 'Critical';
    case 'high':
      return 'High';
    case 'medium':
      return 'Medium';
    case 'low':
      return 'Low';
  }
}

export function formatCaseLanguageLabel(language?: string): string {
  if (!language) return 'Unspecified';
  const normalized = language.toLowerCase();
  if (normalized === 'en' || normalized.startsWith('en-')) return 'English';
  if (normalized === 'kn' || normalized.startsWith('kn-')) return 'ಕನ್ನಡ (Kannada)';
  if (normalized === 'hi' || normalized.startsWith('hi-')) return 'हिन्दी (Hindi)';
  return stripHiddenControlChars(language).slice(0, 16);
}

export function formatDurationSeconds(seconds?: number): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return 'Off';
  }
  const total = Math.floor(seconds);
  if (total < 60) return `${total}s`;
  if (total < 3600) {
    const mins = Math.floor(total / 60);
    const rem = total % 60;
    return rem === 0 ? `${mins}m` : `${mins}m ${rem}s`;
  }
  if (total < 86400) {
    const hours = Math.floor(total / 3600);
    const remMins = Math.floor((total % 3600) / 60);
    return remMins === 0 ? `${hours}h` : `${hours}h ${remMins}m`;
  }
  const days = Math.floor(total / 86400);
  const remHours = Math.floor((total % 86400) / 3600);
  return remHours === 0 ? `${days}d` : `${days}d ${remHours}h`;
}

export type FormattedCaseMeta = {
  caseLabel: string;
  reportLabel: string;
  roomLabel: string;
  reporterLabel: string;
  authorLabel: string;
  reportedAtLabel: string;
  versionLabel: string;
  languageLabel: string;
  statusLabel: string;
  severityLabel: string;
};

/**
 * Formats safe display metadata for a case while guaranteeing reporter legal names,
 * emails, phone numbers, and raw user IDs are never surfaced.
 */
export function formatCaseMeta(caseItem: ModerationCase): FormattedCaseMeta {
  const safeRoomTitle = caseItem.roomTitle
    ? stripHiddenControlChars(caseItem.roomTitle).trim()
    : '';
  const safeRoomId = stripHiddenControlChars(caseItem.roomId).trim() || 'unknown-room';
  return {
    caseLabel: stripHiddenControlChars(caseItem.caseId).trim() || 'unknown-case',
    reportLabel: stripHiddenControlChars(caseItem.reportId).trim() || 'unknown-report',
    roomLabel: safeRoomTitle || safeRoomId,
    reporterLabel: sanitizeReporterRef(caseItem.reporterRef),
    authorLabel: sanitizeAuthorAlias(caseItem.authorAlias),
    reportedAtLabel: formatModerationTimestamp(caseItem.reportedAt),
    versionLabel: `v${Math.max(1, Math.floor(Number.isFinite(caseItem.caseVersion) ? caseItem.caseVersion : 1))}`,
    languageLabel: formatCaseLanguageLabel(caseItem.language),
    statusLabel: formatModerationStatus(caseItem.status),
    severityLabel: formatCaseSeverity(caseItem.severity),
  };
}

export function isCaseStale(
  caseItem: Pick<ModerationCase, 'caseId' | 'stale'>,
  staleCaseIds?: readonly string[],
): boolean {
  if (caseItem.stale === true) return true;
  if (!staleCaseIds || staleCaseIds.length === 0) return false;
  return staleCaseIds.includes(caseItem.caseId);
}

export function isVersionMismatch(expectedVersion: number, serverVersion: number): boolean {
  return expectedVersion !== serverVersion;
}

export function actionBusyKey(caseId: string, action: ModerationActionType): string {
  return `${caseId}:${action}`;
}

export function isCaseActionBusy(
  busy: ModerationBusyState | undefined,
  caseId: string,
  action?: ModerationActionType,
): boolean {
  if (!busy) return false;
  if (busy.global) return true;
  if (busy.caseIds?.includes(caseId)) return true;
  if (busy.inFlightActionByCaseId && busy.inFlightActionByCaseId[caseId]) return true;
  if (action && busy.actionKeys?.includes(actionBusyKey(caseId, action))) return true;
  if (!action && busy.actionKeys?.some((key) => key.startsWith(`${caseId}:`))) return true;
  return false;
}

export function isCaseRefreshing(
  busy: ModerationBusyState | undefined,
  caseId: string,
): boolean {
  return Boolean(busy?.refreshingCaseIds?.includes(caseId));
}

export function createClientActionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `mod-${crypto.randomUUID()}`;
  }
  return `mod-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function validateAuditNote(raw?: string): ValidationResult {
  if (!raw) return { ok: true, value: '' };
  if (CONTROL_CHAR_PATTERN.test(raw) || BIDI_OVERRIDE_PATTERN.test(raw)) {
    return { ok: false, reason: 'Remove hidden control characters from the audit note.' };
  }
  const value = raw.replace(/\r\n/g, '\n').trim();
  if (codePointLength(value) > MAX_AUDIT_NOTE_LENGTH) {
    return {
      ok: false,
      reason: `Keep the audit note under ${MAX_AUDIT_NOTE_LENGTH} characters.`,
    };
  }
  return { ok: true, value };
}

/**
 * Validates outgoing reporter feedback to guarantee it is non-empty, safe, free of
 * contact details, and never leaks internal moderator actions, notes, or ban durations.
 */
export function validateReporterFeedback(raw: string): ValidationResult {
  if (CONTROL_CHAR_PATTERN.test(raw) || BIDI_OVERRIDE_PATTERN.test(raw)) {
    return {
      ok: false,
      reason: 'Remove hidden control characters from reporter feedback.',
    };
  }
  const value = raw.replace(/\r\n/g, '\n').trim();
  if (!value) {
    return {
      ok: false,
      reason: 'Select a template or write a brief non-revealing feedback message.',
    };
  }
  if (codePointLength(value) > MAX_REPORTER_FEEDBACK_LENGTH) {
    return {
      ok: false,
      reason: `Keep reporter feedback under ${MAX_REPORTER_FEEDBACK_LENGTH} characters.`,
    };
  }
  if (
    SINGLE_EMAIL_PATTERN.test(value) ||
    SINGLE_URL_PATTERN.test(value) ||
    containsPhoneNumber(value)
  ) {
    return {
      ok: false,
      reason: 'Reporter feedback must not include email addresses, phone numbers, or links.',
    };
  }
  for (const rule of PRIVATE_FEEDBACK_LEAK_PATTERNS) {
    if (rule.pattern.test(value)) {
      return { ok: false, reason: rule.reason };
    }
  }
  return { ok: true, value };
}

export function isValidReasonCode(value: string): value is ModerationReasonCode {
  return MODERATION_REASON_OPTIONS.some((opt) => opt.value === value);
}

export type BuildActionIntentInput = {
  access: ModerationAccessState;
  capabilities?: Partial<ModerationCapabilities>;
  caseItem: ModerationCase;
  staleCaseIds?: readonly string[];
  busy?: ModerationBusyState;
  action: ModerationActionType;
  reasonCode: ModerationReasonCode;
  note?: string;
  durationSeconds?: number;
  reporterFeedback?: string;
  clientActionId?: string;
  requestedAt?: string;
};

export type BuildActionIntentResult =
  | { ok: true; intent: ModerationActionIntent }
  | { ok: false; error: string };

/**
 * Pure fail-closed guard + builder for audited moderation action intents.
 * Checks access state, explicit server capability, stale case flag, busy/duplicate
 * submission guard, reason validity, durations, and non-revealing reporter feedback.
 */
export function buildModerationActionIntent(
  input: BuildActionIntentInput,
): BuildActionIntentResult {
  const {
    access,
    capabilities,
    caseItem,
    staleCaseIds,
    busy,
    action,
    reasonCode,
    note,
    durationSeconds,
    reporterFeedback,
    clientActionId,
    requestedAt,
  } = input;

  if (!canAccessModerationQueue(access, capabilities)) {
    return { ok: false, error: 'Moderator queue access is not active.' };
  }
  if (!hasCapabilityForAction(capabilities, action)) {
    return { ok: false, error: 'You do not have permission for this moderation action.' };
  }
  if (isCaseStale(caseItem, staleCaseIds)) {
    return {
      ok: false,
      error: 'This case is out of date. Refresh the case before taking action.',
    };
  }
  if (isCaseActionBusy(busy, caseItem.caseId, action)) {
    return {
      ok: false,
      error: 'An action is already in flight for this case.',
    };
  }
  if (!isValidReasonCode(reasonCode)) {
    return { ok: false, error: 'Select a valid reason code before continuing.' };
  }

  const noteResult = validateAuditNote(note);
  if (!noteResult.ok) {
    return { ok: false, error: noteResult.reason };
  }

  let validatedDuration: number | undefined;
  if (action === 'set_slow_mode') {
    if (
      typeof durationSeconds !== 'number' ||
      !Number.isInteger(durationSeconds) ||
      durationSeconds < 0 ||
      durationSeconds > MAX_SLOW_MODE_SECONDS
    ) {
      return { ok: false, error: 'Choose a valid slow-mode duration.' };
    }
    validatedDuration = durationSeconds;
  } else if (action === 'ban_member') {
    if (
      typeof durationSeconds !== 'number' ||
      !Number.isInteger(durationSeconds) ||
      durationSeconds <= 0 ||
      durationSeconds > MAX_BAN_DURATION_SECONDS
    ) {
      return { ok: false, error: 'Choose a bounded ban duration before confirming.' };
    }
    validatedDuration = durationSeconds;
  }

  let validatedFeedback: string | undefined;
  if (action === 'send_reporter_feedback') {
    const fbResult = validateReporterFeedback(reporterFeedback ?? '');
    if (!fbResult.ok) {
      return { ok: false, error: fbResult.reason };
    }
    validatedFeedback = fbResult.value;
  }

  const safeVersion = Math.max(
    1,
    Math.floor(Number.isFinite(caseItem.caseVersion) ? caseItem.caseVersion : 1),
  );
  const intent: ModerationActionIntent = {
    caseId: caseItem.caseId,
    caseVersion: safeVersion,
    roomId: caseItem.roomId,
    action,
    reasonCode,
    clientActionId:
      clientActionId && !ALL_CONTROL_PATTERN.test(clientActionId)
        ? clientActionId
        : createClientActionId(),
    requestedAt: requestedAt ?? new Date().toISOString(),
  };

  if (noteResult.value) intent.note = noteResult.value;
  if (validatedDuration !== undefined) intent.durationSeconds = validatedDuration;
  if (validatedFeedback !== undefined) intent.reporterFeedback = validatedFeedback;

  return { ok: true, intent };
}

export function normalizeSearchQuery(raw: string): string {
  return stripHiddenControlChars(raw).normalize('NFC').toLowerCase().trim();
}

export type ModerationQueueFilters = {
  query?: string;
  status?: ModerationCaseStatus | 'all';
  severity?: ModerationSeverity | 'all';
  language?: ModerationLocale | 'all';
};

/**
 * Filters moderation cases using NFC-normalized multilingual search.
 * Intentionally excludes hidden message excerpts to avoid leaking unrevealed content.
 */
export function filterModerationCases(
  cases: readonly ModerationCase[],
  filters: ModerationQueueFilters = {},
): ModerationCase[] {
  const query = normalizeSearchQuery(filters.query ?? '');
  const statusFilter = filters.status ?? 'all';
  const severityFilter = filters.severity ?? 'all';
  const languageFilter = filters.language ?? 'all';

  return cases.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (severityFilter !== 'all' && item.severity !== severityFilter) return false;
    if (languageFilter !== 'all') {
      const lang = (item.language ?? '').toLowerCase();
      if (!lang.startsWith(languageFilter)) return false;
    }
    if (!query) return true;

    const reasonEntry = MODERATION_REASON_OPTIONS.find(
      (opt) => opt.value === item.reasonCode,
    );
    const haystack = [
      item.caseId,
      item.reportId,
      item.roomId,
      item.roomTitle ?? '',
      sanitizeAuthorAlias(item.authorAlias),
      sanitizeReporterRef(item.reporterRef),
      item.reasonCode,
      reasonEntry?.localizedLabels.en ?? '',
      reasonEntry?.localizedLabels.kn ?? '',
      reasonEntry?.localizedLabels.hi ?? '',
      item.reporterNote ? sanitizeSensitiveExcerpt(item.reporterNote) : '',
    ]
      .join(' ')
      .normalize('NFC')
      .toLowerCase();

    return haystack.includes(query);
  });
}

function compareStrings(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Deterministic queue ordering:
 * 1) Highest severity first
 * 2) Unresolved statuses ahead of closed
 * 3) Oldest reportedAt first (SLA order)
 * 4) Ascending caseId tie-breaker
 */
export function sortModerationCases(
  cases: readonly ModerationCase[],
): ModerationCase[] {
  return [...cases].sort((a, b) => {
    const sevDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    if (sevDiff !== 0) return sevDiff;

    const statusDiff = STATUS_RANK[b.status] - STATUS_RANK[a.status];
    if (statusDiff !== 0) return statusDiff;

    const aMs = Date.parse(a.reportedAt);
    const bMs = Date.parse(b.reportedAt);
    const aValid = Number.isFinite(aMs);
    const bValid = Number.isFinite(bMs);
    if (aValid && bValid && aMs !== bMs) return aMs - bMs;
    if (aValid && !bValid) return -1;
    if (!aValid && bValid) return 1;

    return compareStrings(a.caseId, b.caseId);
  });
}

export function getModerationQueueCounts(
  cases: readonly ModerationCase[],
  staleCaseIds?: readonly string[],
): {
  total: number;
  open: number;
  escalated: number;
  stale: number;
  criticalOrHigh: number;
} {
  let open = 0;
  let escalated = 0;
  let stale = 0;
  let criticalOrHigh = 0;
  for (const item of cases) {
    if (item.status === 'open') open += 1;
    if (item.status === 'escalated') escalated += 1;
    if (isCaseStale(item, staleCaseIds)) stale += 1;
    if (item.status !== 'closed' && (item.severity === 'critical' || item.severity === 'high')) {
      criticalOrHigh += 1;
    }
  }
  return {
    total: cases.length,
    open,
    escalated,
    stale,
    criticalOrHigh,
  };
}
