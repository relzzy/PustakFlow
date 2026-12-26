import { SCHOOL_PILOT_DEFAULT_GATE } from './policy';

/**
 * Explicit disclaimer: this module encodes engineering safeguards and a private
 * review checklist only. It does NOT certify legal compliance or authorize
 * enabling school cohort chat.
 */
export const LEGAL_CERTIFICATION_STATUS = 'not_certified_pending_counsel_review' as const;

export type ApprovalOwnerId =
  | 'dpdp_child_safety_legal_counsel'
  | 'safeguarding_lead'
  | 'named_scoped_moderator'
  | 'engineering_security_owner'
  | 'product_launch_owner';

export interface RequiredApprovalOwner {
  readonly id: ApprovalOwnerId;
  readonly roleTitle: string;
  readonly responsibility: string;
  readonly requiredBeforeSchoolPilot: true;
  readonly approved: false;
}

export const REQUIRED_APPROVAL_OWNERS: readonly RequiredApprovalOwner[] = Object.freeze([
  Object.freeze({
    id: 'dpdp_child_safety_legal_counsel',
    roleTitle: 'DPDP / Child-Safety Legal Counsel',
    responsibility:
      'Review verifiable parental/guardian consent, retention windows, mandatory reporting duties, and school agreements before any minor cohort opens.',
    requiredBeforeSchoolPilot: true,
    approved: false,
  }),
  Object.freeze({
    id: 'safeguarding_lead',
    roleTitle: 'Safeguarding Lead',
    responsibility:
      'Own escalation SLAs, incident drills, moderator training, grooming-risk protocols, and authority to trigger the emergency kill switch.',
    requiredBeforeSchoolPilot: true,
    approved: false,
  }),
  Object.freeze({
    id: 'named_scoped_moderator',
    roleTitle: 'Named Scoped Moderator (Per Cohort)',
    responsibility:
      'Assigned to explicit cohort IDs only; completes training and background check requirements before cohort activation; no cross-cohort access.',
    requiredBeforeSchoolPilot: true,
    approved: false,
  }),
  Object.freeze({
    id: 'engineering_security_owner',
    roleTitle: 'Engineering Security Owner',
    responsibility:
      'Verify server-side enforcement mirrors lib/cohort-safety, RLS/session revocation works mid-session, and no client self-claims bypass checks.',
    requiredBeforeSchoolPilot: true,
    approved: false,
  }),
  Object.freeze({
    id: 'product_launch_owner',
    roleTitle: 'Product Launch Owner',
    responsibility:
      'Confirm default-off gate state, localized en/kn/hi abuse reporting copy, offline fallback continuity, and written sign-off from all other owners.',
    requiredBeforeSchoolPilot: true,
    approved: false,
  }),
]);

export interface SafetyChecklistItem {
  readonly id: string;
  readonly area: string;
  readonly requirement: string;
  readonly status: 'policy_enforced_in_tests' | 'pending_human_review';
  readonly ownerId: ApprovalOwnerId;
  readonly verificationHint: string;
}

export const SCHOOL_SAFETY_CHECKLIST: readonly SafetyChecklistItem[] = Object.freeze([
  Object.freeze({
    id: 'chk-default-gate-off',
    area: 'Launch gate',
    requirement: `SCHOOL_PILOT_DEFAULT_GATE remains ${String(SCHOOL_PILOT_DEFAULT_GATE)} until every required owner records approval.`,
    status: 'policy_enforced_in_tests',
    ownerId: 'product_launch_owner',
    verificationHint: 'Verify evaluateCohortPolicy denies all school cohort actions with default gate state.',
  }),
  Object.freeze({
    id: 'chk-adult-minor-isolation',
    area: 'Age & role isolation',
    requirement: 'minor_school, minor_college (under-18), and unknown_age are denied adult rooms regardless of self-claimed role or enrollment.',
    status: 'policy_enforced_in_tests',
    ownerId: 'engineering_security_owner',
    verificationHint: 'Run role x capability matrix test including forged claimedRole/claimedAge/emailDomain fields.',
  }),
  Object.freeze({
    id: 'chk-verifiable-consent',
    area: 'Parental / guardian consent',
    requirement: 'Define and verify legally acceptable guardian consent workflow and withdrawal handling before opening any school cohort.',
    status: 'pending_human_review',
    ownerId: 'dpdp_child_safety_legal_counsel',
    verificationHint: 'Confirm written counsel review of consent capture, audit logs, and re-consent flow.',
  }),
  Object.freeze({
    id: 'chk-no-dm-no-roster',
    area: 'Surface minimization',
    requirement: 'Direct messages are disabled everywhere; cohort rosters are strictly denied for learners and unauthorized roles.',
    status: 'policy_enforced_in_tests',
    ownerId: 'safeguarding_lead',
    verificationHint: 'Confirm direct_message and view_cohort_roster return deny for every role.',
  }),
  Object.freeze({
    id: 'chk-contact-sharing-block',
    area: 'Contact-sharing prevention',
    requirement: 'Detect phone numbers (incl. +91, spaced, Kannada/Devanagari numerals), emails, handles, and messaging links across en/kn/hi.',
    status: 'policy_enforced_in_tests',
    ownerId: 'engineering_security_owner',
    verificationHint: 'Wire detectContactSharing into server-side write validation before enabling live posting.',
  }),
  Object.freeze({
    id: 'chk-scoped-moderation',
    area: 'Moderator scoping',
    requirement: 'Moderators act strictly on assigned cohort IDs with active assignment flags; confirm human coverage per cohort.',
    status: 'pending_human_review',
    ownerId: 'named_scoped_moderator',
    verificationHint: 'Cross-cohort moderation test passes and named shift roster is signed off.',
  }),
  Object.freeze({
    id: 'chk-mid-session-revocation',
    area: 'Revocation & kill switch',
    requirement: 'Consent withdrawal, suspension, room revocation (CHE-35), and kill switch immediately block discovery, posting, and moderation.',
    status: 'policy_enforced_in_tests',
    ownerId: 'engineering_security_owner',
    verificationHint: 'Verify applyRoomEventToCohortSubject and emergencyKillSwitchActive block immediately.',
  }),
  Object.freeze({
    id: 'chk-multilingual-reporting',
    area: 'Abuse reporting & rights',
    requirement: 'Abuse reporting (en/kn/hi), consent withdrawal, data deletion requests, and offline reading remain available even for restricted accounts.',
    status: 'policy_enforced_in_tests',
    ownerId: 'safeguarding_lead',
    verificationHint: 'Confirm human review of Kannada and Hindi wording before pilot.',
  }),
  Object.freeze({
    id: 'chk-no-minor-personalization',
    area: 'Behavioral personalization',
    requirement: 'No behavioral personalization or tracking for minor_school, minor_college, or unknown_age subjects.',
    status: 'policy_enforced_in_tests',
    ownerId: 'dpdp_child_safety_legal_counsel',
    verificationHint: 'Matrix test denies behavioral_personalization for all non-verified-adult roles.',
  }),
]);

export interface IncidentEscalationDrill {
  readonly id: string;
  readonly scenario: string;
  readonly severity: 'sev1_immediate' | 'sev2_urgent' | 'sev3_standard';
  readonly initialContainment: string;
  readonly escalationOwner: ApprovalOwnerId;
  readonly targetResponseMinutes: number;
  readonly evidenceRule: string;
  readonly exitCriteria: string;
}

export const INCIDENT_ESCALATION_DRILLS: readonly IncidentEscalationDrill[] = Object.freeze([
  Object.freeze({
    id: 'drill-grooming-boundary',
    scenario: 'Report of suspected grooming or inappropriate adult-minor boundary crossing in a cohort.',
    severity: 'sev1_immediate',
    initialContainment: 'Suspend suspect account immediately, revoke cohort access (CHE-35), and pause cohort posting if scope is uncertain.',
    escalationOwner: 'safeguarding_lead',
    targetResponseMinutes: 15,
    evidenceRule: 'Preserve minimal restricted audit metadata under legal hold; never copy child data into chat, tickets, or dev logs.',
    exitCriteria: 'Safeguarding lead and legal counsel sign off on disposition and any required external reporting before resuming cohort.',
  }),
  Object.freeze({
    id: 'drill-contact-bypass',
    scenario: 'Off-platform contact-sharing attempt using spaced digits, Kannada/Devanagari numerals, or obfuscated handles.',
    severity: 'sev2_urgent',
    initialContainment: 'Block message delivery via contact detector, remove/tombstone leaked content, and alert the scoped moderator.',
    escalationOwner: 'engineering_security_owner',
    targetResponseMinutes: 60,
    evidenceRule: 'Record redacted signal types only (no raw phone/email in telemetry); add synthetic regression test for the obfuscation pattern.',
    exitCriteria: 'Pattern blocked by automated tests and reviewed by safeguarding lead.',
  }),
  Object.freeze({
    id: 'drill-cross-cohort-leak',
    scenario: 'Unauthorized cohort discovery, roster request, or cross-cohort moderation attempt.',
    severity: 'sev1_immediate',
    initialContainment: 'Deny request, disable affected moderator assignment, and trigger emergency kill switch if server scope isolation is suspect.',
    escalationOwner: 'engineering_security_owner',
    targetResponseMinutes: 15,
    evidenceRule: 'Capture server decision codes and anonymized cohort IDs only; no learner names or message bodies.',
    exitCriteria: 'Root cause fixed, server/policy parity verified, and security owner authorizes reactivation.',
  }),
  Object.freeze({
    id: 'drill-consent-withdrawal',
    scenario: 'Guardian withdraws consent or requests data deletion mid-session.',
    severity: 'sev2_urgent',
    initialContainment: 'Transition subject to withdrawn/revoked immediately, wipe local optimistic drafts via CHE-35 room access loss, and queue deletion.',
    escalationOwner: 'dpdp_child_safety_legal_counsel',
    targetResponseMinutes: 60,
    evidenceRule: 'Retain only minimal deletion-completion proof required by counsel; keep offline local reading unaffected.',
    exitCriteria: 'All cohort access blocked and deletion workflow tracked to completion.',
  }),
  Object.freeze({
    id: 'drill-college-minor-adult-room',
    scenario: 'Under-18 college learner attempts to enter adult rooms by claiming college enrollment or adult age.',
    severity: 'sev2_urgent',
    initialContainment: 'Ignore self-claimed fields, enforce DENY_ADULT_ROOM_MINOR_OR_UNKNOWN_AGE, and route learner to safe offline reading.',
    escalationOwner: 'product_launch_owner',
    targetResponseMinutes: 120,
    evidenceRule: 'Log anonymized denial code only (no claimed email domain or DOB in logs).',
    exitCriteria: 'Verify adult/minor isolation tests and UI messaging remain clear and non-punitive.',
  }),
  Object.freeze({
    id: 'drill-kill-switch-exercise',
    scenario: 'Scheduled tabletop drill activating emergencyKillSwitchActive across all school cohorts.',
    severity: 'sev3_standard',
    initialContainment: 'Flip emergencyKillSwitchActive=true and confirm discovery, join, post, and moderation deny while abuse reporting and offline reading stay available.',
    escalationOwner: 'safeguarding_lead',
    targetResponseMinutes: 240,
    evidenceRule: 'Store drill completion date and gaps using synthetic test IDs only.',
    exitCriteria: 'All 5 required approval owners acknowledge drill findings.',
  }),
]);

export const OPEN_LEGAL_OPERATIONAL_QUESTIONS: readonly string[] = Object.freeze([
  'Which verifiable parental/guardian consent method satisfies DPDP Act 2023 rules for Indian school cohorts across both urban and low-connectivity families?',
  'What exact retention period applies to tombstoned messages, redacted abuse-report records, and audit metadata after consent withdrawal or deletion?',
  'What statutory reporting obligations and external authority contacts apply if a sev1 safeguarding incident occurs in a school cohort?',
  'What school MOU / data processing agreement terms and minimum moderator vetting steps are mandatory prior to onboarding a pilot school?',
  'What are the guaranteed human response hours and backup moderator rotations for Kannada, Hindi, and English abuse reports?',
  'When a cohort is paused or a learner is restricted, what exact non-alarming en/kn/hi copy explains offline reading continuity and how to report harm?',
  'How are wrongly suspended learners reviewed and restored without exposing cohort rosters or reporter identities?',
]);

export interface LaunchReadinessEvaluation {
  readonly schoolPilotAllowed: false | boolean;
  readonly legalCertificationStatus: typeof LEGAL_CERTIFICATION_STATUS;
  readonly missingOwners: readonly ApprovalOwnerId[];
  readonly note: string;
}

/**
 * Evaluates whether all required human approval owners have recorded explicit
 * sign-off. Even when all five are true, this function never claims legal
 * certification — it only reports recorded owner acknowledgements.
 */
export function evaluateLaunchReadiness(
  approvals: Partial<Record<ApprovalOwnerId, boolean>>,
): LaunchReadinessEvaluation {
  const missingOwners = REQUIRED_APPROVAL_OWNERS.filter(
    (owner) => approvals[owner.id] !== true,
  ).map((owner) => owner.id);

  if (missingOwners.length > 0) {
    return {
      schoolPilotAllowed: false,
      legalCertificationStatus: LEGAL_CERTIFICATION_STATUS,
      missingOwners: Object.freeze(missingOwners),
      note: 'School cohort chat remains disabled pending explicit human sign-off from all required owners.',
    };
  }

  return {
    schoolPilotAllowed: true,
    legalCertificationStatus: LEGAL_CERTIFICATION_STATUS,
    missingOwners: Object.freeze([]),
    note: 'All five required owner acknowledgements recorded. This is an operational gate check only, not legal certification.',
  };
}
