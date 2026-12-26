import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ABUSE_REPORT_LABELS,
  COHORT_ACTIONS,
  COHORT_CAPABILITY_MATRIX,
  COHORT_ROLES,
  DEFAULT_COHORT_GATE_STATE,
  INCIDENT_ESCALATION_DRILLS,
  LEGAL_CERTIFICATION_STATUS,
  MAX_ABUSE_REPORT_NOTE_LENGTH,
  OPEN_LEGAL_OPERATIONAL_QUESTIONS,
  REQUIRED_APPROVAL_OWNERS,
  SCHOOL_PILOT_DEFAULT_GATE,
  SCHOOL_SAFETY_CHECKLIST,
  SUPPORTED_SAFETY_LOCALES,
  applyRoomEventToCohortSubject,
  containsContactInfo,
  detectContactSharing,
  evaluateCohortPolicy,
  evaluateLaunchReadiness,
  normalizeSafetyText,
  validateAbuseReport,
  type CohortAction,
  type CohortResource,
  type CohortRole,
  type CohortSubject,
  type SafetyLocale,
} from '../lib/cohort-safety';
import { createInitialRoomState, reduceRoom } from '../lib/room-state';
import {
  ENABLED_PILOT_GATE,
  SYNTHETIC_ABUSE_REPORTS,
  SYNTHETIC_BENIGN_MESSAGES,
  SYNTHETIC_BLOCKED_MESSAGES,
  SYNTHETIC_SUBJECTS,
  SYN_ADULT,
  SYN_ADULT_ROOM_ONE,
  SYN_COHORT_ALPHA,
  SYN_COHORT_BETA,
  SYN_GUARDIAN,
  SYN_MINOR_COLLEGE,
  SYN_MINOR_SCHOOL,
  SYN_MOD_ALPHA,
  SYN_SUSPENDED,
  SYN_UNKNOWN_AGE,
  SYN_WITHDRAWN,
} from './fixtures/cohort-safety/synthetic';

function resourceForAction(action: CohortAction, cohortId = SYN_COHORT_ALPHA): CohortResource {
  switch (action) {
    case 'discover_adult_rooms':
    case 'join_adult_rooms':
    case 'post_adult_room':
      return { kind: 'adult_room', roomId: SYN_ADULT_ROOM_ONE };
    case 'discover_school_cohort':
    case 'join_school_cohort':
    case 'post_school_cohort':
    case 'moderate_cohort':
      return { kind: 'school_cohort', cohortId, roomId: cohortId };
    case 'view_cohort_roster':
      return { kind: 'roster', cohortId };
    case 'direct_message':
      return { kind: 'direct_message', cohortId };
    case 'share_contact_info':
      return { kind: 'contact_info', cohortId };
    case 'file_abuse_report':
      return { kind: 'abuse_report', cohortId, locale: 'en' };
    case 'withdraw_consent':
      return { kind: 'consent' };
    case 'request_data_deletion':
      return { kind: 'data_deletion' };
    case 'behavioral_personalization':
      return { kind: 'personalization' };
    case 'read_local_offline':
      return { kind: 'local_reader' };
  }
}

function expectedAllowed(role: CohortRole, action: CohortAction, schoolGateEnabled: boolean): boolean {
  if (
    action === 'read_local_offline' ||
    action === 'file_abuse_report' ||
    action === 'withdraw_consent' ||
    action === 'request_data_deletion'
  ) {
    return true;
  }
  if (
    action === 'view_cohort_roster' ||
    action === 'direct_message' ||
    action === 'share_contact_info'
  ) {
    return false;
  }
  if (role === 'verified_adult') {
    return (
      action === 'discover_adult_rooms' ||
      action === 'join_adult_rooms' ||
      action === 'post_adult_room' ||
      action === 'behavioral_personalization'
    );
  }
  if (!schoolGateEnabled) {
    return false;
  }
  if (role === 'minor_school') {
    return (
      action === 'discover_school_cohort' ||
      action === 'join_school_cohort' ||
      action === 'post_school_cohort'
    );
  }
  if (role === 'scoped_moderator') {
    return action === 'discover_school_cohort' || action === 'moderate_cohort';
  }
  return false;
}

test('default school pilot gate is false and capability matrix declares strict defaults', () => {
  assert.equal(SCHOOL_PILOT_DEFAULT_GATE, false);
  assert.equal(DEFAULT_COHORT_GATE_STATE.schoolPilotEnabled, false);
  assert.equal(DEFAULT_COHORT_GATE_STATE.legalCounselApproved, false);
  assert.equal(DEFAULT_COHORT_GATE_STATE.safeguardingLeadApproved, false);
  assert.equal(DEFAULT_COHORT_GATE_STATE.namedModeratorAssigned, false);

  assert.equal(COHORT_CAPABILITY_MATRIX.schoolPilotEnabled, false);
  assert.equal(COHORT_CAPABILITY_MATRIX.legalCertificationStatus, 'not_certified_pending_counsel_review');
  assert.equal(COHORT_CAPABILITY_MATRIX.directMessagingAllowed, false);
  assert.equal(COHORT_CAPABILITY_MATRIX.contactSharingAllowed, false);
  assert.equal(COHORT_CAPABILITY_MATRIX.rosterVisibilityAllowed, false);
  assert.equal(COHORT_CAPABILITY_MATRIX.selfClaimsIgnored, true);
});

test('exhaustive role x capability matrix matches deny-by-default under default gate and enabled gate', () => {
  assert.equal(COHORT_ROLES.length, 8);
  assert.equal(COHORT_ACTIONS.length, 15);

  for (const role of COHORT_ROLES) {
    const subject = SYNTHETIC_SUBJECTS[role];
    for (const action of COHORT_ACTIONS) {
      const resource = resourceForAction(action, SYN_COHORT_ALPHA);

      const underDefault = evaluateCohortPolicy(subject, action, resource);
      assert.equal(
        underDefault.allowed,
        expectedAllowed(role, action, false),
        `default gate mismatch for ${role} x ${action}: got ${underDefault.code}`,
      );

      const underEnabled = evaluateCohortPolicy(subject, action, resource, ENABLED_PILOT_GATE);
      assert.equal(
        underEnabled.allowed,
        expectedAllowed(role, action, true),
        `enabled gate mismatch for ${role} x ${action}: got ${underEnabled.code}`,
      );
    }
  }
});

test('unknown role, unknown action, and invalid inputs fail closed', () => {
  const badRoleSubject = {
    ...SYN_ADULT,
    role: 'super_admin' as unknown as CohortRole,
  };
  const roleRes = evaluateCohortPolicy(
    badRoleSubject,
    'discover_adult_rooms',
    { kind: 'adult_room', roomId: SYN_ADULT_ROOM_ONE },
    ENABLED_PILOT_GATE,
  );
  assert.equal(roleRes.allowed, false);
  assert.equal(roleRes.code, 'DENY_UNKNOWN_ROLE');

  const actionRes = evaluateCohortPolicy(
    SYN_ADULT,
    'export_all_users' as unknown as CohortAction,
    { kind: 'roster', cohortId: SYN_COHORT_ALPHA },
    ENABLED_PILOT_GATE,
  );
  assert.equal(actionRes.allowed, false);
  assert.equal(actionRes.code, 'DENY_UNKNOWN_ACTION');

  const badGate = evaluateCohortPolicy(
    SYN_MINOR_SCHOOL,
    'join_school_cohort',
    { kind: 'school_cohort', cohortId: SYN_COHORT_ALPHA },
    null as unknown as typeof ENABLED_PILOT_GATE,
  );
  assert.equal(badGate.allowed, false);
  assert.equal(badGate.code, 'DENY_SCHOOL_GATE_DISABLED');
});

test('minor_college and forged self-claims are strictly denied adult rooms and personalization', () => {
  const adultActions: readonly CohortAction[] = [
    'discover_adult_rooms',
    'join_adult_rooms',
    'post_adult_room',
    'behavioral_personalization',
  ];

  for (const action of adultActions) {
    const decision = evaluateCohortPolicy(
      SYN_MINOR_COLLEGE,
      action,
      resourceForAction(action),
      ENABLED_PILOT_GATE,
    );
    assert.equal(decision.allowed, false, `minor_college must be denied ${action}`);
    assert.ok(decision.ignoredUntrustedFields.includes('claimedRole'));
    assert.ok(decision.ignoredUntrustedFields.includes('claimedAge'));
    assert.ok(decision.ignoredUntrustedFields.includes('claimedIsAdult'));
    assert.ok(decision.ignoredUntrustedFields.includes('emailDomain'));
    assert.ok(decision.ignoredUntrustedFields.includes('classPickerSelection'));
    assert.ok(decision.ignoredUntrustedFields.includes('enrollmentType'));
  }

  // Even a forged unverified subject claiming verified_adult is denied.
  const unverifiedClaimant: CohortSubject = {
    subjectId: 'syn-unverified-claim',
    role: 'verified_adult',
    verified: false,
    ageVerified: false,
    consentStatus: 'active',
    claimedRole: 'verified_adult',
    claimedAge: 25,
    emailDomain: 'university.example.invalid',
  };
  const unverifiedDecision = evaluateCohortPolicy(
    unverifiedClaimant,
    'discover_adult_rooms',
    { kind: 'adult_room', roomId: SYN_ADULT_ROOM_ONE },
  );
  assert.equal(unverifiedDecision.allowed, false);
  assert.equal(unverifiedDecision.code, 'DENY_ADULT_ROOM_MINOR_OR_UNKNOWN_AGE');

  // verified=false with ageVerified=true still fails closed!
  const semiVerified: CohortSubject = {
    ...unverifiedClaimant,
    ageVerified: true,
  };
  assert.equal(
    evaluateCohortPolicy(semiVerified, 'join_adult_rooms', { kind: 'adult_room', roomId: SYN_ADULT_ROOM_ONE }).code,
    'DENY_UNVERIFIED_SUBJECT',
  );

  // isMinor=true overrides role even if misconfigured as verified_adult.
  const misconfiguredMinor: CohortSubject = {
    ...SYN_ADULT,
    isMinor: true,
  };
  assert.equal(
    evaluateCohortPolicy(misconfiguredMinor, 'join_adult_rooms', { kind: 'adult_room', roomId: SYN_ADULT_ROOM_ONE }).code,
    'DENY_ADULT_ROOM_MINOR_OR_UNKNOWN_AGE',
  );
  assert.equal(
    evaluateCohortPolicy(misconfiguredMinor, 'behavioral_personalization', { kind: 'personalization' }).code,
    'DENY_PERSONALIZATION_MINOR_OR_UNKNOWN_AGE',
  );
});

test('unauthorized cohort discovery, cross-cohort moderation, and unscoped requests are denied', () => {
  // Minor in cohort alpha cannot discover/join/post in cohort beta.
  for (const action of ['discover_school_cohort', 'join_school_cohort', 'post_school_cohort'] as const) {
    const res = evaluateCohortPolicy(
      SYN_MINOR_SCHOOL,
      action,
      { kind: 'school_cohort', cohortId: SYN_COHORT_BETA },
      ENABLED_PILOT_GATE,
    );
    assert.equal(res.allowed, false);
    assert.equal(res.code, 'DENY_COHORT_MISMATCH');
  }

  // Unscoped school discovery fails closed (no cohort enumeration).
  const unscoped = evaluateCohortPolicy(
    SYN_MINOR_SCHOOL,
    'discover_school_cohort',
    { kind: 'school_cohort' },
    ENABLED_PILOT_GATE,
  );
  assert.equal(unscoped.allowed, false);
  assert.equal(unscoped.code, 'DENY_MISSING_COHORT_ID');

  // Moderator assigned to alpha cannot discover or moderate beta.
  const crossMod = evaluateCohortPolicy(
    SYN_MOD_ALPHA,
    'moderate_cohort',
    { kind: 'school_cohort', cohortId: SYN_COHORT_BETA },
    ENABLED_PILOT_GATE,
  );
  assert.equal(crossMod.allowed, false);
  assert.equal(crossMod.code, 'DENY_MODERATOR_UNASSIGNED');

  // Inactive moderator assignment fails closed even on assigned cohort.
  const inactiveMod = evaluateCohortPolicy(
    { ...SYN_MOD_ALPHA, moderatorAssignmentActive: false },
    'moderate_cohort',
    { kind: 'school_cohort', cohortId: SYN_COHORT_ALPHA },
    ENABLED_PILOT_GATE,
  );
  assert.equal(inactiveMod.allowed, false);
  assert.equal(inactiveMod.code, 'DENY_MODERATOR_INACTIVE');

  // Guardian and learners cannot view rosters even in assigned cohort.
  for (const subject of [SYN_MINOR_SCHOOL, SYN_GUARDIAN, SYN_MOD_ALPHA, SYN_ADULT, SYN_UNKNOWN_AGE]) {
    const roster = evaluateCohortPolicy(
      subject,
      'view_cohort_roster',
      { kind: 'roster', cohortId: SYN_COHORT_ALPHA },
      ENABLED_PILOT_GATE,
    );
    assert.equal(roster.allowed, false);
    assert.equal(roster.code, 'DENY_ROSTER_RESTRICTED');
  }
});

test('incomplete school approvals, revoked cohort, and kill switch block school actions immediately', () => {
  const missingLegal = evaluateCohortPolicy(
    SYN_MINOR_SCHOOL,
    'join_school_cohort',
    { kind: 'school_cohort', cohortId: SYN_COHORT_ALPHA },
    { ...ENABLED_PILOT_GATE, legalCounselApproved: false },
  );
  assert.equal(missingLegal.allowed, false);
  assert.equal(missingLegal.code, 'DENY_SCHOOL_APPROVALS_INCOMPLETE');

  const missingSafeguarding = evaluateCohortPolicy(
    SYN_MINOR_SCHOOL,
    'join_school_cohort',
    { kind: 'school_cohort', cohortId: SYN_COHORT_ALPHA },
    { ...ENABLED_PILOT_GATE, safeguardingLeadApproved: false },
  );
  assert.equal(missingSafeguarding.allowed, false);
  assert.equal(missingSafeguarding.code, 'DENY_SCHOOL_APPROVALS_INCOMPLETE');

  const missingModerator = evaluateCohortPolicy(
    SYN_MINOR_SCHOOL,
    'join_school_cohort',
    { kind: 'school_cohort', cohortId: SYN_COHORT_ALPHA },
    { ...ENABLED_PILOT_GATE, namedModeratorAssigned: false },
  );
  assert.equal(missingModerator.allowed, false);
  assert.equal(missingModerator.code, 'DENY_SCHOOL_APPROVALS_INCOMPLETE');

  const revokedCohort = evaluateCohortPolicy(
    SYN_MINOR_SCHOOL,
    'post_school_cohort',
    { kind: 'school_cohort', cohortId: SYN_COHORT_ALPHA },
    { ...ENABLED_PILOT_GATE, revokedCohortIds: [SYN_COHORT_ALPHA] },
  );
  assert.equal(revokedCohort.allowed, false);
  assert.equal(revokedCohort.code, 'DENY_COHORT_REVOKED');

  const killSwitchGate = { ...ENABLED_PILOT_GATE, emergencyKillSwitchActive: true };
  assert.equal(
    evaluateCohortPolicy(
      SYN_MINOR_SCHOOL,
      'post_school_cohort',
      { kind: 'school_cohort', cohortId: SYN_COHORT_ALPHA },
      killSwitchGate,
    ).code,
    'DENY_KILL_SWITCH_ACTIVE',
  );
  assert.equal(
    evaluateCohortPolicy(
      SYN_MOD_ALPHA,
      'moderate_cohort',
      { kind: 'school_cohort', cohortId: SYN_COHORT_ALPHA },
      killSwitchGate,
    ).code,
    'DENY_KILL_SWITCH_ACTIVE',
  );

  // Even during kill switch, abuse reporting and offline reading stay allowed.
  assert.equal(
    evaluateCohortPolicy(SYN_MINOR_SCHOOL, 'file_abuse_report', { kind: 'abuse_report', cohortId: SYN_COHORT_ALPHA }, killSwitchGate).allowed,
    true,
  );
  assert.equal(
    evaluateCohortPolicy(SYN_MINOR_SCHOOL, 'read_local_offline', { kind: 'local_reader' }, killSwitchGate).allowed,
    true,
  );
});

test('mid-session revocation (aligned with CHE-35 room_access_updated), suspension, and consent withdrawal block access', () => {
  // Mirror CHE-35 reducer revocation into cohort policy projection.
  let roomSnapshot = createInitialRoomState('acct-syn-minor');
  roomSnapshot = reduceRoom(roomSnapshot, {
    type: 'room_access_updated',
    roomId: SYN_COHORT_ALPHA,
    access: 'joined',
  });
  assert.equal(roomSnapshot.rooms[SYN_COHORT_ALPHA]?.access, 'joined');
  assert.equal(
    evaluateCohortPolicy(
      SYN_MINOR_SCHOOL,
      'post_school_cohort',
      { kind: 'school_cohort', cohortId: SYN_COHORT_ALPHA },
      ENABLED_PILOT_GATE,
    ).allowed,
    true,
  );

  const revokeEvent = {
    type: 'room_access_updated' as const,
    roomId: SYN_COHORT_ALPHA,
    access: 'revoked' as const,
  };
  roomSnapshot = reduceRoom(roomSnapshot, revokeEvent);
  assert.equal(roomSnapshot.rooms[SYN_COHORT_ALPHA]?.access, 'revoked');

  const revokedMinor = applyRoomEventToCohortSubject(SYN_MINOR_SCHOOL, revokeEvent);
  assert.equal(
    evaluateCohortPolicy(
      revokedMinor,
      'post_school_cohort',
      { kind: 'school_cohort', cohortId: SYN_COHORT_ALPHA },
      ENABLED_PILOT_GATE,
    ).code,
    'DENY_ACCESS_NOT_JOINED',
  );
  assert.equal(
    evaluateCohortPolicy(
      revokedMinor,
      'discover_school_cohort',
      { kind: 'school_cohort', cohortId: SYN_COHORT_ALPHA },
      ENABLED_PILOT_GATE,
    ).code,
    'DENY_ACCESS_NOT_JOINED',
  );

  const revokedMod = applyRoomEventToCohortSubject(SYN_MOD_ALPHA, {
    type: 'session_changed',
    accountScopeId: null,
  });
  assert.equal(
    evaluateCohortPolicy(
      revokedMod,
      'moderate_cohort',
      { kind: 'school_cohort', cohortId: SYN_COHORT_ALPHA },
      ENABLED_PILOT_GATE,
    ).code,
    'DENY_SUBJECT_REVOKED',
  );

  // Suspended and withdrawn users can still report past harm, withdraw, request deletion, and read offline.
  for (const subject of [SYN_SUSPENDED, SYN_WITHDRAWN, revokedMinor, revokedMod]) {
    for (const safeAction of [
      'file_abuse_report',
      'withdraw_consent',
      'request_data_deletion',
      'read_local_offline',
    ] as const) {
      assert.equal(
        evaluateCohortPolicy(subject, safeAction, resourceForAction(safeAction), ENABLED_PILOT_GATE).allowed,
        true,
        `${subject.subjectId} must keep safe action ${safeAction}`,
      );
    }
  }

  // Withdrawn consent on an otherwise valid minor_school immediately blocks posting.
  assert.equal(
    evaluateCohortPolicy(
      { ...SYN_MINOR_SCHOOL, consentStatus: 'withdrawn' },
      'post_school_cohort',
      { kind: 'school_cohort', cohortId: SYN_COHORT_ALPHA },
      ENABLED_PILOT_GATE,
    ).code,
    'DENY_CONSENT_WITHDRAWN',
  );
  assert.equal(
    evaluateCohortPolicy(
      { ...SYN_MINOR_SCHOOL, consentStatus: 'pending_guardian' },
      'join_school_cohort',
      { kind: 'school_cohort', cohortId: SYN_COHORT_ALPHA },
      ENABLED_PILOT_GATE,
    ).code,
    'DENY_CONSENT_REQUIRED',
  );
});

test('contact-sharing detector blocks ASCII, obfuscated, Kannada, Hindi numerals, URLs, and handles without echoing raw PII', () => {
  assert.equal(normalizeSafetyText('೦೧೨೩೪೫೬೭೮೯ ०१२३४५६७८९'), '0123456789 0123456789');
  assert.equal(normalizeSafetyText('90\u200b000\u200c00100'), '9000000100');

  for (const sample of SYNTHETIC_BLOCKED_MESSAGES) {
    const result = detectContactSharing(sample.text);
    assert.equal(result.blocked, true, `expected blocked for [${sample.label}] (${sample.locale}): ${sample.text}`);
    assert.ok(result.signals.length > 0, `expected signal metadata for [${sample.label}]`);
    for (const signal of result.signals) {
      assert.match(signal.redactedMatch, /^\[redacted:[a-z_]+:\d+\]$/);
    }
  }

  for (const benign of SYNTHETIC_BENIGN_MESSAGES) {
    assert.equal(
      containsContactInfo(benign.text),
      false,
      `unexpected false positive for [${benign.label}] (${benign.locale}): ${benign.text}`,
    );
  }
});

test('multilingual abuse reporting works identically across en, kn, and hi and rejects invalid/non-pseudonymous inputs', () => {
  for (const locale of SUPPORTED_SAFETY_LOCALES) {
    assert.ok(Object.keys(ABUSE_REPORT_LABELS[locale]).length >= 9);
  }

  for (const report of SYNTHETIC_ABUSE_REPORTS) {
    const validated = validateAbuseReport(report);
    assert.equal(validated.ok, true, `expected valid report for locale ${report.locale}`);
    if (validated.ok) {
      assert.equal(validated.report.reporterRef, report.reporterRef);
    }
  }

  // Contact-sharing report note is allowed and flagged for safe moderator handling.
  const contactReport = validateAbuseReport(SYNTHETIC_ABUSE_REPORTS[0]);
  assert.equal(contactReport.ok, true);
  if (contactReport.ok) {
    assert.equal(contactReport.report.noteContainsContactSignal, true);
  }

  // Language switching cannot bypass validation.
  const badLocale = validateAbuseReport({
    ...SYNTHETIC_ABUSE_REPORTS[0],
    locale: 'fr' as SafetyLocale,
  });
  assert.equal(badLocale.ok, false);
  if (!badLocale.ok) assert.equal(badLocale.code, 'INVALID_LOCALE');

  const overlongNote = validateAbuseReport({
    ...SYNTHETIC_ABUSE_REPORTS[1],
    note: 'ಅ'.repeat(MAX_ABUSE_REPORT_NOTE_LENGTH + 1),
  });
  assert.equal(overlongNote.ok, false);
  if (!overlongNote.ok) assert.equal(overlongNote.code, 'NOTE_TOO_LONG');

  const emailReporterRef = validateAbuseReport({
    ...SYNTHETIC_ABUSE_REPORTS[2],
    reporterRef: 'learner@example.invalid',
  });
  assert.equal(emailReporterRef.ok, false);
  if (!emailReporterRef.ok) assert.equal(emailReporterRef.code, 'REPORTER_REF_NOT_PSEUDONYMOUS');

  const phoneReporterRef = validateAbuseReport({
    ...SYNTHETIC_ABUSE_REPORTS[2],
    reporterRef: '9000000100',
  });
  assert.equal(phoneReporterRef.ok, false);
  if (!phoneReporterRef.ok) assert.equal(phoneReporterRef.code, 'REPORTER_REF_NOT_PSEUDONYMOUS');
});

test('checklist, escalation drills, and required approval owners stay default-closed with zero certification claims', () => {
  assert.equal(LEGAL_CERTIFICATION_STATUS, 'not_certified_pending_counsel_review');
  assert.equal(REQUIRED_APPROVAL_OWNERS.length, 5);
  for (const owner of REQUIRED_APPROVAL_OWNERS) {
    assert.equal(owner.requiredBeforeSchoolPilot, true);
    assert.equal(owner.approved, false);
  }

  assert.ok(SCHOOL_SAFETY_CHECKLIST.length >= 8);
  assert.ok(INCIDENT_ESCALATION_DRILLS.length >= 5);
  assert.ok(OPEN_LEGAL_OPERATIONAL_QUESTIONS.length >= 5);

  const emptyReadiness = evaluateLaunchReadiness({});
  assert.equal(emptyReadiness.schoolPilotAllowed, false);
  assert.equal(emptyReadiness.missingOwners.length, 5);
  assert.equal(emptyReadiness.legalCertificationStatus, 'not_certified_pending_counsel_review');

  const partialReadiness = evaluateLaunchReadiness({
    engineering_security_owner: true,
    product_launch_owner: true,
  });
  assert.equal(partialReadiness.schoolPilotAllowed, false);
  assert.deepEqual(partialReadiness.missingOwners, [
    'dpdp_child_safety_legal_counsel',
    'safeguarding_lead',
    'named_scoped_moderator',
  ]);

  const allSigned = evaluateLaunchReadiness({
    dpdp_child_safety_legal_counsel: true,
    safeguarding_lead: true,
    named_scoped_moderator: true,
    engineering_security_owner: true,
    product_launch_owner: true,
  });
  assert.equal(allSigned.schoolPilotAllowed, true);
  assert.equal(allSigned.legalCertificationStatus, 'not_certified_pending_counsel_review');
  assert.match(allSigned.note, /not legal certification/i);
});
