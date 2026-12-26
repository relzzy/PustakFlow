import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CHILD_DATA_FLOW_REVIEW,
  COHORT_LAUNCH_DECISION,
  buildCohortAccessMatrix,
  isSchoolPilotEnabled,
  withdrawCohortConsent,
} from '../lib/cohorts';
import type { CohortSubject } from '../lib/cohort-safety';

const minorSubject: CohortSubject = {
  subjectId: 'synth-minor-1',
  role: 'minor_school',
  verified: true,
  ageVerified: false,
  isMinor: true,
  consentStatus: 'active',
  revoked: false,
  assignedCohortIds: ['cohort-alpha'],
};

test('school pilot defaults strictly OFF and launch decision is HOLD', () => {
  assert.equal(isSchoolPilotEnabled({}), false);
  assert.equal(isSchoolPilotEnabled({ PUSTAKFLOW_SCHOOL_PILOT_ENABLED: 'true' }), false);
  assert.equal(isSchoolPilotEnabled({ PUSTAKFLOW_SCHOOL_PILOT_ENABLED: '0' }), false);
  assert.equal(isSchoolPilotEnabled({ PUSTAKFLOW_SCHOOL_PILOT_ENABLED: '1' }), true);

  assert.equal(COHORT_LAUNCH_DECISION.decision, 'HOLD');
  assert.equal(COHORT_LAUNCH_DECISION.childDataCollected, false);
  assert.equal(COHORT_LAUNCH_DECISION.localOnlyRoute, '/');
  assert.equal(COHORT_LAUNCH_DECISION.readiness.schoolPilotAllowed, false);
  assert.ok(COHORT_LAUNCH_DECISION.readiness.missingOwners.length > 0);
  assert.ok(COHORT_LAUNCH_DECISION.unresolvedRisks.length >= 3);
});

test('child data flow review covers sign-in, voice, analytics, memory, and sync', () => {
  const areas = CHILD_DATA_FLOW_REVIEW.map((entry) => entry.area).sort();
  assert.deepEqual(areas, ['analytics', 'memory', 'sign-in', 'sync', 'voice']);
});

test('access matrix blocks minors from adult rooms, cross-cohort reads, and behavioral personalization while keeping local reading', () => {
  const matrix = buildCohortAccessMatrix(minorSubject);
  assert.equal(matrix.canJoinAdultRoom, false);
  assert.equal(matrix.canDiscoverCrossCohort, false);
  assert.equal(matrix.canUseBehavioralPersonalization, false);
  assert.equal(matrix.canReadLocalOffline, true);

  const withdrawn = withdrawCohortConsent(minorSubject, 'cohort-alpha');
  assert.equal(withdrawn.roomAccess, 'revoked');
  assert.equal(withdrawn.cohortAccessById?.['cohort-alpha'], 'revoked');
  assert.equal(withdrawn.moderatorAssignmentActive, false);
});

test('cohort API routes fail closed behind isSchoolPilotEnabled()', () => {
  for (const rel of ['app/api/cohorts/route.ts', 'app/api/cohorts/[cohortId]/route.ts']) {
    const src = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
    assert.match(src, /isSchoolPilotEnabled\(\)/);
    assert.match(src, /503/);
  }
});
