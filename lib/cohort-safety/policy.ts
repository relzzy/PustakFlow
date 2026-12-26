import type { RoomAccessStatus, RoomEvent } from '../room-state/types';
import {
  COHORT_ACTIONS,
  COHORT_ROLES,
  type CohortAction,
  type CohortCapabilityMatrix,
  type CohortGateState,
  type CohortResource,
  type CohortRole,
  type CohortSubject,
  type MatrixRule,
  type PolicyDecision,
  type PolicyDenyCode,
} from './types';

/**
 * School chat remains OFF by default until every required human approval is
 * recorded and the pilot gate is explicitly enabled outside code defaults.
 */
export const SCHOOL_PILOT_DEFAULT_GATE = false as const;

export const DEFAULT_COHORT_GATE_STATE: CohortGateState = Object.freeze({
  schoolPilotEnabled: SCHOOL_PILOT_DEFAULT_GATE,
  legalCounselApproved: false,
  safeguardingLeadApproved: false,
  namedModeratorAssigned: false,
  emergencyKillSwitchActive: false,
  revokedCohortIds: Object.freeze([]),
});

const UNTRUSTED_CLAIM_KEYS = Object.freeze([
  'claimedRole',
  'claimedAge',
  'claimedIsAdult',
  'emailDomain',
  'classPickerSelection',
  'enrollmentType',
] as const);

const ROLE_SET: ReadonlySet<string> = new Set(COHORT_ROLES);
const ACTION_SET: ReadonlySet<string> = new Set(COHORT_ACTIONS);

function buildDenyRow(): Record<CohortAction, MatrixRule> {
  return {
    discover_adult_rooms: 'deny',
    join_adult_rooms: 'deny',
    post_adult_room: 'deny',
    discover_school_cohort: 'deny',
    join_school_cohort: 'deny',
    post_school_cohort: 'deny',
    view_cohort_roster: 'deny',
    direct_message: 'deny',
    share_contact_info: 'deny',
    file_abuse_report: 'allow_always',
    moderate_cohort: 'deny',
    withdraw_consent: 'allow_always',
    request_data_deletion: 'allow_always',
    behavioral_personalization: 'deny',
    read_local_offline: 'allow_always',
  };
}

function freezeRow(overrides: Partial<Record<CohortAction, MatrixRule>>): Readonly<Record<CohortAction, MatrixRule>> {
  return Object.freeze({
    ...buildDenyRow(),
    ...overrides,
  });
}

/**
 * Deny-by-default capability matrix. Every cell defaults to 'deny' except the
 * safe fallback/rights actions (abuse reporting, consent withdrawal, deletion
 * request, and local offline reading).
 */
export const COHORT_CAPABILITY_MATRIX: CohortCapabilityMatrix = Object.freeze({
  schoolPilotEnabled: SCHOOL_PILOT_DEFAULT_GATE,
  legalCertificationStatus: 'not_certified_pending_counsel_review',
  directMessagingAllowed: false,
  contactSharingAllowed: false,
  rosterVisibilityAllowed: false,
  selfClaimsIgnored: true,
  byRole: Object.freeze({
    unknown_age: freezeRow({}),
    minor_school: freezeRow({
      discover_school_cohort: 'allow_if_school_gated_cohort_member',
      join_school_cohort: 'allow_if_school_gated_cohort_member',
      post_school_cohort: 'allow_if_school_gated_cohort_member',
    }),
    // Under-18 college learners are explicitly denied adult rooms, school cohorts,
    // and behavioral personalization even if enrolled in a college program.
    minor_college: freezeRow({}),
    verified_adult: freezeRow({
      discover_adult_rooms: 'allow_if_verified_adult',
      join_adult_rooms: 'allow_if_verified_adult',
      post_adult_room: 'allow_if_verified_adult',
      behavioral_personalization: 'allow_if_verified_adult',
    }),
    guardian: freezeRow({}),
    scoped_moderator: freezeRow({
      discover_school_cohort: 'allow_if_school_gated_moderator',
      moderate_cohort: 'allow_if_school_gated_moderator',
    }),
    suspended: freezeRow({}),
    withdrawn: freezeRow({}),
  }),
});

function collectIgnoredUntrustedFields(subject: unknown): readonly string[] {
  if (!subject || typeof subject !== 'object') {
    return Object.freeze([]);
  }
  const record = subject as Record<string, unknown>;
  const ignored: string[] = [];
  for (const key of UNTRUSTED_CLAIM_KEYS) {
    if (record[key] !== undefined) {
      ignored.push(key);
    }
  }
  return Object.freeze(ignored);
}

function allow(reason: string, ignoredUntrustedFields: readonly string[]): PolicyDecision {
  return {
    allowed: true,
    code: 'ALLOW',
    reason,
    ignoredUntrustedFields,
  };
}

function deny(
  code: PolicyDenyCode,
  reason: string,
  ignoredUntrustedFields: readonly string[],
): PolicyDecision {
  return {
    allowed: false,
    code,
    reason,
    ignoredUntrustedFields,
  };
}

function resolveCohortId(resource: CohortResource | null | undefined): string | null {
  if (!resource || typeof resource !== 'object') {
    return null;
  }
  const candidate = resource.targetCohortId ?? resource.cohortId ?? resource.roomId;
  if (typeof candidate !== 'string') {
    return null;
  }
  const trimmed = candidate.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function checkConsent(
  subject: CohortSubject,
  ignored: readonly string[],
): PolicyDecision | null {
  if (subject.consentStatus === 'withdrawn') {
    return deny(
      'DENY_CONSENT_WITHDRAWN',
      'Consent has been withdrawn; access is blocked until valid consent is re-established.',
      ignored,
    );
  }
  if (subject.consentStatus !== 'active') {
    return deny(
      'DENY_CONSENT_REQUIRED',
      'Active verified consent is required before accessing this capability.',
      ignored,
    );
  }
  return null;
}

function checkSchoolGate(
  gateState: CohortGateState | null | undefined,
  cohortId: string,
  ignored: readonly string[],
): PolicyDecision | null {
  if (!gateState || typeof gateState !== 'object') {
    return deny(
      'DENY_SCHOOL_GATE_DISABLED',
      'School pilot gate state is missing; failing closed.',
      ignored,
    );
  }
  if (gateState.emergencyKillSwitchActive === true) {
    return deny(
      'DENY_KILL_SWITCH_ACTIVE',
      'Emergency safeguarding kill switch is active; school cohort actions are paused.',
      ignored,
    );
  }
  if (gateState.schoolPilotEnabled !== true) {
    return deny(
      'DENY_SCHOOL_GATE_DISABLED',
      'School cohort pilot is disabled by default pending human approvals.',
      ignored,
    );
  }
  if (
    gateState.legalCounselApproved !== true ||
    gateState.safeguardingLeadApproved !== true ||
    gateState.namedModeratorAssigned !== true
  ) {
    return deny(
      'DENY_SCHOOL_APPROVALS_INCOMPLETE',
      'School cohort access requires legal counsel, safeguarding lead, and named moderator approvals.',
      ignored,
    );
  }
  if (Array.isArray(gateState.revokedCohortIds) && gateState.revokedCohortIds.includes(cohortId)) {
    return deny(
      'DENY_COHORT_REVOKED',
      'This cohort has been revoked by safeguarding operations.',
      ignored,
    );
  }
  return null;
}

function isRoomAccessBlocked(access: RoomAccessStatus | undefined, requireJoined: boolean): boolean {
  if (access === undefined) {
    return false;
  }
  if (requireJoined) {
    return access !== 'joined';
  }
  return access === 'revoked' || access === 'banned' || access === 'left';
}

function evaluateAlwaysDeniedAction(
  action: CohortAction,
  ignored: readonly string[],
): PolicyDecision | null {
  if (action === 'view_cohort_roster') {
    return deny(
      'DENY_ROSTER_RESTRICTED',
      'Cohort rosters are strictly hidden from learners and unauthorized roles.',
      ignored,
    );
  }
  if (action === 'direct_message') {
    return deny(
      'DENY_DIRECT_MESSAGE_DISABLED',
      'Direct messaging is disabled across all roles and cohorts.',
      ignored,
    );
  }
  if (action === 'share_contact_info') {
    return deny(
      'DENY_CONTACT_SHARING_DISABLED',
      'Sharing phone numbers, emails, handles, or external links is disabled.',
      ignored,
    );
  }
  return null;
}

/**
 * Pure deny-by-default evaluator for cohort, adult room, moderation, consent,
 * personalization, and safe fallback capabilities.
 */
export function evaluateCohortPolicy(
  subject: CohortSubject,
  action: CohortAction,
  resource: CohortResource,
  gateState: CohortGateState = DEFAULT_COHORT_GATE_STATE,
): PolicyDecision {
  const ignored = collectIgnoredUntrustedFields(subject);

  if (typeof action !== 'string' || !ACTION_SET.has(action)) {
    return deny(
      'DENY_UNKNOWN_ACTION',
      'Unknown action denied by default.',
      ignored,
    );
  }

  // Always-blocked capabilities fail closed regardless of role or claims.
  const alwaysDenied = evaluateAlwaysDeniedAction(action, ignored);
  if (alwaysDenied) {
    return alwaysDenied;
  }

  // Safe fallbacks and user rights remain available even for unknown, suspended,
  // withdrawn, or revoked subjects and while the school gate is closed.
  if (action === 'read_local_offline') {
    return allow('Local offline reading is always allowed as a safe fallback.', ignored);
  }
  if (action === 'file_abuse_report') {
    return allow('Abuse reporting remains available across all roles, including restricted accounts.', ignored);
  }
  if (action === 'withdraw_consent') {
    return allow('Consent withdrawal is always permitted.', ignored);
  }
  if (action === 'request_data_deletion') {
    return allow('Data deletion requests are always permitted.', ignored);
  }

  if (!subject || typeof subject !== 'object' || typeof subject.role !== 'string' || !ROLE_SET.has(subject.role)) {
    return deny(
      'DENY_UNKNOWN_ROLE',
      'Unknown or missing role denied by default.',
      ignored,
    );
  }

  if (!resource || typeof resource !== 'object' || typeof resource.kind !== 'string') {
    return deny(
      'DENY_INVALID_RESOURCE',
      'Resource descriptor is missing or invalid.',
      ignored,
    );
  }

  const role: CohortRole = subject.role;

  if (role === 'suspended') {
    return deny(
      'DENY_SUBJECT_SUSPENDED',
      'Suspended subject cannot access rooms, cohorts, moderation, or personalization.',
      ignored,
    );
  }
  if (role === 'withdrawn') {
    return deny(
      'DENY_CONSENT_WITHDRAWN',
      'Consent-withdrawn subject cannot access rooms, cohorts, moderation, or personalization.',
      ignored,
    );
  }

  if (subject.revoked === true) {
    return deny(
      'DENY_SUBJECT_REVOKED',
      'Subject session or access has been revoked.',
      ignored,
    );
  }

  const isAdultRoomAction =
    action === 'discover_adult_rooms' || action === 'join_adult_rooms' || action === 'post_adult_room';
  if (isAdultRoomAction && (role !== 'verified_adult' || subject.isMinor === true || !subject.ageVerified)) {
    return deny(
      'DENY_ADULT_ROOM_MINOR_OR_UNKNOWN_AGE',
      'Adult rooms require server-verified adult status; minors, under-18 college learners, and unknown ages are denied.',
      ignored,
    );
  }

  if (
    action === 'behavioral_personalization' &&
    (role !== 'verified_adult' || subject.isMinor === true || !subject.ageVerified)
  ) {
    return deny(
      'DENY_PERSONALIZATION_MINOR_OR_UNKNOWN_AGE',
      'Behavioral personalization is strictly denied for minors, unknown-age users, and non-adult scopes.',
      ignored,
    );
  }

  const rule = COHORT_CAPABILITY_MATRIX.byRole[role][action];
  if (rule === 'deny') {
    return deny(
      'DENY_ROLE_NOT_ALLOWED',
      `Role '${role}' is not permitted to perform '${action}'.`,
      ignored,
    );
  }

  if (subject.verified !== true) {
    return deny(
      'DENY_UNVERIFIED_SUBJECT',
      'Server-attested verification is required; self-claimed role, age, or domain fields are ignored.',
      ignored,
    );
  }

  if (rule === 'allow_if_verified_adult') {
    const consentError = checkConsent(subject, ignored);
    if (consentError) return consentError;

    if (action === 'post_adult_room' && isRoomAccessBlocked(subject.roomAccess, true)) {
      return deny(
        'DENY_ACCESS_NOT_JOINED',
        'Posting in an adult room requires active joined room access.',
        ignored,
      );
    }
    if (action === 'join_adult_rooms' && isRoomAccessBlocked(subject.roomAccess, false)) {
      return deny(
        'DENY_ACCESS_NOT_JOINED',
        'Room access is revoked, banned, or left.',
        ignored,
      );
    }
    if (action === 'behavioral_personalization') {
      return allow('Verified adult with active consent may opt into personalization.', ignored);
    }
    return allow('Verified adult with active consent allowed.', ignored);
  }

  const cohortId = resolveCohortId(resource);
  if (!cohortId) {
    return deny(
      'DENY_MISSING_COHORT_ID',
      'A scoped cohortId is required; unscoped school cohort discovery or moderation is denied.',
      ignored,
    );
  }

  const gateError = checkSchoolGate(gateState, cohortId, ignored);
  if (gateError) return gateError;

  const consentError = checkConsent(subject, ignored);
  if (consentError) return consentError;

  const assigned = Array.isArray(subject.assignedCohortIds) ? subject.assignedCohortIds : [];
  const cohortAccess = subject.cohortAccessById?.[cohortId];

  if (rule === 'allow_if_school_gated_cohort_member') {
    if (!assigned.includes(cohortId)) {
      return deny(
        'DENY_COHORT_MISMATCH',
        'Subject is not assigned to the requested school cohort.',
        ignored,
      );
    }
    if (action === 'post_school_cohort') {
      if (isRoomAccessBlocked(cohortAccess, true) || isRoomAccessBlocked(subject.roomAccess, true)) {
        return deny(
          'DENY_ACCESS_NOT_JOINED',
          'Posting to a school cohort requires active joined access.',
          ignored,
        );
      }
    } else if (isRoomAccessBlocked(cohortAccess, false) || isRoomAccessBlocked(subject.roomAccess, false)) {
      return deny(
        'DENY_ACCESS_NOT_JOINED',
        'Cohort access has been revoked, banned, or left.',
        ignored,
      );
    }
    return allow('Verified managed school cohort member allowed while pilot gate is enabled.', ignored);
  }

  if (rule === 'allow_if_school_gated_moderator') {
    if (assigned.length === 0 || !assigned.includes(cohortId)) {
      return deny(
        'DENY_MODERATOR_UNASSIGNED',
        'Moderator is only authorized for explicitly assigned cohort IDs.',
        ignored,
      );
    }
    if (subject.moderatorAssignmentActive !== true) {
      return deny(
        'DENY_MODERATOR_INACTIVE',
        'Moderator assignment is inactive or revoked.',
        ignored,
      );
    }
    if (isRoomAccessBlocked(cohortAccess, false) || isRoomAccessBlocked(subject.roomAccess, false)) {
      return deny(
        'DENY_ACCESS_NOT_JOINED',
        'Moderator cohort access has been revoked, banned, or left.',
        ignored,
      );
    }
    return allow('Active scoped moderator allowed for assigned cohort.', ignored);
  }

  return deny(
    'DENY_ROLE_NOT_ALLOWED',
    'Action denied by default.',
    ignored,
  );
}

/**
 * Projects CHE-35 room state revocation / session-change events onto a
 * CohortSubject so mid-session revocation immediately closes cohort policy checks.
 */
export function applyRoomEventToCohortSubject(
  subject: CohortSubject,
  event: Extract<RoomEvent, { readonly type: 'room_access_updated' | 'session_changed' }>,
): CohortSubject {
  if (event.type === 'session_changed') {
    if (event.accountScopeId === null) {
      return {
        ...subject,
        revoked: true,
        roomAccess: 'revoked',
        moderatorAssignmentActive: false,
      };
    }
    return subject;
  }

  const nextCohortAccess: Record<string, RoomAccessStatus> = {
    ...(subject.cohortAccessById ?? {}),
    [event.roomId]: event.access,
  };
  const accessLost = event.access === 'revoked' || event.access === 'banned' || event.access === 'left';

  return {
    ...subject,
    cohortAccessById: Object.freeze(nextCohortAccess),
    roomAccess: accessLost ? event.access : subject.roomAccess,
    moderatorAssignmentActive: accessLost ? false : subject.moderatorAssignmentActive,
  };
}
