import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  FEATURE_SWITCH_INVENTORY,
  RELEASE_AUDIT_RECORD,
  SUPPORTED_RELEASE_ROUTES,
  auditReleaseReadiness,
} from '../lib/integration/release-audit';
import { readPrivacyFeatureFlags } from '../lib/integration/privacy-sync';
import { isRoomsPilotEnabled } from '../lib/integration/rooms-pilot';

test('release audit confirms complete en/kn/hi interface copy and Paper/Night contrast', () => {
  const summary = auditReleaseReadiness();
  assert.equal(summary.localesComplete, true, 'Expected 100% en/kn/hi locale parity');
  assert.equal(
    summary.contrastPairsAllPass,
    true,
    `Failing contrast pairs: ${summary.failingContrastIds.join(', ')}`,
  );
  assert.ok(summary.totalCopyKeys >= 50);
  assert.equal(summary.allSensitiveSwitchesIndependent, true);
  assert.equal(summary.roomsStillOnHold, true);
});

test('every supported route exists on disk and Rooms nav stays gated server-side', () => {
  for (const entry of SUPPORTED_RELEASE_ROUTES) {
    assert.equal(
      fs.existsSync(path.join(process.cwd(), entry.file)),
      true,
      `Missing route file ${entry.file} for ${entry.route}`,
    );
  }

  const masthead = fs.readFileSync(path.join(process.cwd(), 'components/masthead.tsx'), 'utf8');
  assert.equal(
    masthead.includes("href: '/rooms'"),
    true,
    'Rooms is surfaced in masthead for discoverability while server gates remain default OFF',
  );
  assert.equal(isRoomsPilotEnabled({}), false, 'Rooms server flag must stay OFF by default');
});

test('all sensitive feature switches default OFF and remain independently controllable', () => {
  const flags = readPrivacyFeatureFlags({});
  assert.equal(flags.freeFormChat, false);
  assert.equal(flags.deviceSync, false);
  assert.equal(flags.rooms, false);
  assert.equal(flags.cloudPersonalizationForMinors, false);
  assert.equal(isRoomsPilotEnabled({}), false);

  const ids = new Set(FEATURE_SWITCH_INVENTORY.map((s) => s.id));
  assert.equal(ids.size, FEATURE_SWITCH_INVENTORY.length);
  for (const entry of FEATURE_SWITCH_INVENTORY) {
    assert.equal(entry.independent, true);
    assert.ok(entry.disableAction.length > 10);
  }
});

test('release audit record documents approver, monitoring owner, rollback, and unrun manual checks', () => {
  assert.ok(RELEASE_AUDIT_RECORD.candidateBaseSha.length >= 7);
  assert.ok(RELEASE_AUDIT_RECORD.approver.length > 0);
  assert.ok(RELEASE_AUDIT_RECORD.monitoringOwner.length > 0);
  assert.ok(RELEASE_AUDIT_RECORD.rollback.length >= 3);
  assert.ok(RELEASE_AUDIT_RECORD.unrunChecks.length >= 3);
});
