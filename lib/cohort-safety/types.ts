import type { RoomAccessStatus } from '../room-state/types';

/**
 * Supported safeguarding UI/reporting locales aligned with PustakFlow reader languages.
 */
export type SafetyLocale = 'en' | 'kn' | 'hi';

export const SUPPORTED_SAFETY_LOCALES: readonly SafetyLocale[] = Object.freeze(['en', 'kn', 'hi']);

/**
 * Server-attested role / age states. Unverified or self-claimed values never
 * map directly to privileged roles.
 */
export type CohortRole =
  | 'unknown_age'
  | 'minor_school'
  | 'minor_college'
  | 'verified_adult'
  | 'guardian'
  | 'scoped_moderator'
  | 'suspended'
  | 'withdrawn';

export const COHORT_ROLES: readonly CohortRole[] = Object.freeze([
  'unknown_age',
  'minor_school',
  'minor_college',
  'verified_adult',
  'guardian',
  'scoped_moderator',
  'suspended',
  'withdrawn',
]);

/**
 * Capabilities evaluated by the deny-by-default cohort policy engine.
 */
export type CohortAction =
  | 'discover_adult_rooms'
  | 'join_adult_rooms'
  | 'post_adult_room'
  | 'discover_school_cohort'
  | 'join_school_cohort'
  | 'post_school_cohort'
  | 'view_cohort_roster'
  | 'direct_message'
  | 'share_contact_info'
  | 'file_abuse_report'
  | 'moderate_cohort'
  | 'withdraw_consent'
  | 'request_data_deletion'
  | 'behavioral_personalization'
  | 'read_local_offline';

export const COHORT_ACTIONS: readonly CohortAction[] = Object.freeze([
  'discover_adult_rooms',
  'join_adult_rooms',
  'post_adult_room',
  'discover_school_cohort',
  'join_school_cohort',
  'post_school_cohort',
  'view_cohort_roster',
  'direct_message',
  'share_contact_info',
  'file_abuse_report',
  'moderate_cohort',
  'withdraw_consent',
  'request_data_deletion',
  'behavioral_personalization',
  'read_local_offline',
]);

export type ConsentStatus = 'active' | 'withdrawn' | 'missing' | 'pending_guardian';

export type CohortResourceKind =
  | 'adult_room'
  | 'school_cohort'
  | 'roster'
  | 'direct_message'
  | 'contact_info'
  | 'abuse_report'
  | 'consent'
  | 'data_deletion'
  | 'personalization'
  | 'local_reader';

export interface CohortResource {
  readonly kind: CohortResourceKind;
  readonly roomId?: string;
  readonly cohortId?: string;
  readonly targetCohortId?: string;
  readonly locale?: SafetyLocale;
}

/**
 * Untrusted client-supplied fields that may be present on legacy payloads or
 * picker forms. The policy engine explicitly ignores all of them.
 */
export interface UntrustedSelfClaims {
  readonly claimedRole?: string;
  readonly claimedAge?: number;
  readonly claimedIsAdult?: boolean;
  readonly emailDomain?: string;
  readonly classPickerSelection?: string;
  readonly enrollmentType?: string;
}

export interface CohortSubject extends UntrustedSelfClaims {
  readonly subjectId: string;
  readonly role: CohortRole;
  readonly verified: boolean;
  readonly ageVerified: boolean;
  readonly isMinor?: boolean;
  readonly consentStatus: ConsentStatus;
  readonly revoked?: boolean;
  readonly sessionGeneration?: number;
  readonly roomAccess?: RoomAccessStatus;
  readonly cohortAccessById?: Readonly<Record<string, RoomAccessStatus>>;
  readonly assignedCohortIds?: readonly string[];
  readonly moderatorAssignmentActive?: boolean;
}

export interface CohortGateState {
  readonly schoolPilotEnabled: boolean;
  readonly legalCounselApproved: boolean;
  readonly safeguardingLeadApproved: boolean;
  readonly namedModeratorAssigned: boolean;
  readonly emergencyKillSwitchActive?: boolean;
  readonly revokedCohortIds?: readonly string[];
  readonly schoolPilotApprovedBy?: readonly string[];
}

export type PolicyDenyCode =
  | 'DENY_UNKNOWN_ROLE'
  | 'DENY_UNKNOWN_ACTION'
  | 'DENY_INVALID_RESOURCE'
  | 'DENY_UNVERIFIED_SUBJECT'
  | 'DENY_ADULT_ROOM_MINOR_OR_UNKNOWN_AGE'
  | 'DENY_SCHOOL_GATE_DISABLED'
  | 'DENY_SCHOOL_APPROVALS_INCOMPLETE'
  | 'DENY_KILL_SWITCH_ACTIVE'
  | 'DENY_COHORT_REVOKED'
  | 'DENY_CONSENT_REQUIRED'
  | 'DENY_CONSENT_WITHDRAWN'
  | 'DENY_SUBJECT_SUSPENDED'
  | 'DENY_SUBJECT_REVOKED'
  | 'DENY_ACCESS_NOT_JOINED'
  | 'DENY_MISSING_COHORT_ID'
  | 'DENY_COHORT_MISMATCH'
  | 'DENY_ROSTER_RESTRICTED'
  | 'DENY_DIRECT_MESSAGE_DISABLED'
  | 'DENY_CONTACT_SHARING_DISABLED'
  | 'DENY_PERSONALIZATION_MINOR_OR_UNKNOWN_AGE'
  | 'DENY_MODERATOR_UNASSIGNED'
  | 'DENY_MODERATOR_INACTIVE'
  | 'DENY_ROLE_NOT_ALLOWED';

export type PolicyDecision =
  | {
      readonly allowed: true;
      readonly code: 'ALLOW';
      readonly reason: string;
      readonly ignoredUntrustedFields: readonly string[];
    }
  | {
      readonly allowed: false;
      readonly code: PolicyDenyCode;
      readonly reason: string;
      readonly ignoredUntrustedFields: readonly string[];
    };

export type MatrixRule =
  | 'deny'
  | 'allow_always'
  | 'allow_if_verified_adult'
  | 'allow_if_school_gated_cohort_member'
  | 'allow_if_school_gated_moderator';

export interface CohortCapabilityMatrix {
  readonly schoolPilotEnabled: false;
  readonly legalCertificationStatus: 'not_certified_pending_counsel_review';
  readonly directMessagingAllowed: false;
  readonly contactSharingAllowed: false;
  readonly rosterVisibilityAllowed: false;
  readonly selfClaimsIgnored: true;
  readonly byRole: Readonly<Record<CohortRole, Readonly<Record<CohortAction, MatrixRule>>>>;
}
