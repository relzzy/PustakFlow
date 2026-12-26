import {
  COHORT_ROLES,
  DEFAULT_COHORT_GATE_STATE,
  SCHOOL_PILOT_DEFAULT_GATE,
  applyRoomEventToCohortSubject,
  evaluateCohortPolicy,
  evaluateLaunchReadiness,
  type CohortSubject,
} from '@/lib/cohort-safety';

/**
 * School pilot gate fails closed by default. Only exact '1' in a controlled
 * synthetic test environment activates cohort endpoints.
 */
export function isSchoolPilotEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.PUSTAKFLOW_SCHOOL_PILOT_ENABLED?.trim() === '1';
}

export type ChildDataFlowReviewEntry = {
  area: 'sign-in' | 'voice' | 'analytics' | 'memory' | 'sync';
  status: 'local-only' | 'disabled-for-minors' | 'requires-review';
  safeguard: string;
};

export const CHILD_DATA_FLOW_REVIEW: readonly ChildDataFlowReviewEntry[] = Object.freeze([
  {
    area: 'sign-in',
    status: 'requires-review',
    safeguard: 'Guest local reading stays available without Google OAuth; school verification requires guardian/institution workflow.',
  },
  {
    area: 'voice',
    status: 'requires-review',
    safeguard: 'Microphone requires explicit Start/Stop + transcript review; zero background recording or retained audio logs.',
  },
  {
    area: 'analytics',
    status: 'disabled-for-minors',
    safeguard: 'Zero third-party analytics or tracking; server logs emit sanitized metadata only.',
  },
  {
    area: 'memory',
    status: 'disabled-for-minors',
    safeguard: 'cloud_personalization_allowed enforced false at Postgres CHECK level; local memory remains editable/forgettable.',
  },
  {
    area: 'sync',
    status: 'disabled-for-minors',
    safeguard: 'Opt-in progress sync stays gated off by PUSTAKFLOW_SYNC_ENABLED=1 and excludes all titles, content, and hashes.',
  },
]);

export const COHORT_LAUNCH_DECISION = Object.freeze({
  decision: 'HOLD' as const,
  recordedAt: '2026-12-26',
  defaultGate: SCHOOL_PILOT_DEFAULT_GATE,
  envFlag: 'PUSTAKFLOW_SCHOOL_PILOT_ENABLED' as const,
  localOnlyRoute: '/',
  childDataCollected: false,
  readiness: evaluateLaunchReadiness({}),
  childDataFlow: CHILD_DATA_FLOW_REVIEW,
  unresolvedRisks: [
    'Formal child-safety, DPDP/privacy, and legal review has not been signed off.',
    'Guardian verification and consent withdrawal workflow is not yet approved by an institution.',
    'Trained school-cohort moderation staffing and live shutdown rehearsal are pending.',
  ],
});

export function buildCohortAccessMatrix(subject: CohortSubject) {
  const gate = { ...DEFAULT_COHORT_GATE_STATE, schoolPilotEnabled: false };
  return {
    checkedRole: subject.role,
    supportedRoles: COHORT_ROLES,
    canJoinAdultRoom: evaluateCohortPolicy(
      subject,
      'join_adult_rooms',
      { kind: 'adult_room', roomId: 'adult-room-1' },
      gate,
    ).allowed,
    canDiscoverCrossCohort: evaluateCohortPolicy(
      subject,
      'discover_school_cohort',
      { kind: 'school_cohort', cohortId: 'cohort-alpha', targetCohortId: 'cohort-beta' },
      gate,
    ).allowed,
    canUseBehavioralPersonalization: evaluateCohortPolicy(
      subject,
      'behavioral_personalization',
      { kind: 'personalization' },
      gate,
    ).allowed,
    canReadLocalOffline: evaluateCohortPolicy(
      subject,
      'read_local_offline',
      { kind: 'local_reader' },
      gate,
    ).allowed,
  };
}

export function withdrawCohortConsent(subject: CohortSubject, cohortId: string): CohortSubject {
  return applyRoomEventToCohortSubject(subject, {
    type: 'room_access_updated',
    roomId: cohortId,
    access: 'revoked',
  });
}
