import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DATA_INVENTORY,
  buildLocalExportPayload,
  createLocalMemoryStore,
  isReauthFresh,
  memoryStorageKey,
  readPrivacyFeatureFlags,
  reconcileOfflineProgressBatch,
} from '../lib/integration/privacy-sync';
import { planRelink, type ProgressEvent } from '../lib/progress-sync';

function memoryStorageMock() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

function makeEvent(overrides: Partial<ProgressEvent> = {}): ProgressEvent {
  return {
    schemaVersion: 1,
    eventId: 'evt-1',
    deviceId: 'dev-phone',
    accountId: 'user-a',
    documentRef: 'doc-ref-1',
    kind: 'progress',
    position: { page: 5, offset: 12, mode: 'Reading', zoom: 1.0 },
    updatedAt: 1735200000000,
    approvedFields: ['position'],
    ...overrides,
  };
}

test('risky feature flags default to OFF and minor cloud personalization is permanently false', () => {
  const defaults = readPrivacyFeatureFlags({});
  assert.deepEqual(defaults, {
    freeFormChat: false,
    deviceSync: false,
    rooms: false,
    cloudPersonalizationForMinors: false,
  });

  const enabled = readPrivacyFeatureFlags({
    SMRITI_FOLLOWUP_ENABLED: 'true',
    PUSTAKFLOW_SYNC_ENABLED: '1',
    PUSTAKFLOW_ROOMS_ENABLED: '1',
  });
  assert.equal(enabled.freeFormChat, true);
  assert.equal(enabled.deviceSync, true);
  assert.equal(enabled.rooms, true);
  assert.equal(enabled.cloudPersonalizationForMinors, false);
});

test('local memory store isolates accounts, supports temporary RAM-only mode, edit, forget, and clear', () => {
  const storage = memoryStorageMock();
  const storeA = createLocalMemoryStore('user:a', { storage });
  const storeB = createLocalMemoryStore('user:b', { storage });
  const tempGuest = createLocalMemoryStore('guest', { temporary: true, storage });

  assert.notEqual(memoryStorageKey('user:a'), memoryStorageKey('user:b'));
  storeA.save([{ id: 'm1', label: 'Preference', value: 'Short analogies', editable: true }]);
  assert.equal(storeA.list().length, 1);
  assert.equal(storeB.list().length, 0);

  storeA.update('m1', 'Step-by-step bullets');
  assert.equal(storeA.list()[0].value, 'Step-by-step bullets');

  tempGuest.save([{ id: 't1', label: 'Temp', value: 'Only in RAM' }]);
  assert.equal(tempGuest.list().length, 1);
  assert.equal(storage.getItem(memoryStorageKey('guest')), null);

  storeA.forget('m1');
  assert.equal(storeA.list().length, 0);

  storeA.save([{ id: 'm2', label: 'Language', value: 'Kannada' }]);
  storeA.clear();
  assert.equal(storeA.list().length, 0);
});

test('offline progress batch rejects forbidden fields, blocks disabled sync, prevents tombstone resurrection, and isolates accounts', () => {
  // Forbidden field rejected
  const poisoned = reconcileOfflineProgressBatch({
    accountId: 'user-a',
    localEvents: [{ ...makeEvent(), title: 'Secret Textbook' }],
    remoteEvents: [],
    syncEnabled: true,
  });
  assert.equal(poisoned.ok, false);

  // Disabled sync stops forwarding
  const paused = reconcileOfflineProgressBatch({
    accountId: 'user-a',
    localEvents: [makeEvent({ eventId: 'evt-local' })],
    remoteEvents: [],
    syncEnabled: false,
  });
  assert.equal(paused.ok, true);
  if (paused.ok) {
    assert.equal(paused.result.forwarded.length, 0);
  }

  // Cross-account event rejected from user-a batch
  const cross = reconcileOfflineProgressBatch({
    accountId: 'user-a',
    localEvents: [makeEvent({ eventId: 'evt-cross', accountId: 'user-b' })],
    remoteEvents: [],
    syncEnabled: true,
  });
  assert.equal(cross.ok, true);
  if (cross.ok) {
    assert.equal(cross.result.forwarded.length, 0);
    assert.equal(cross.result.rejected.length, 1);
  }

  // Tombstone prevents resurrection from a later progress event
  const tomb = reconcileOfflineProgressBatch({
    accountId: 'user-a',
    localEvents: [makeEvent({ eventId: 'evt-late', updatedAt: 1735200009000 })],
    remoteEvents: [
      {
        schemaVersion: 1,
        eventId: 'evt-del',
        deviceId: 'dev-phone',
        accountId: 'user-a',
        documentRef: 'doc-ref-1',
        kind: 'tombstone',
        deleted: true,
        updatedAt: 1735200005000,
        approvedFields: [],
      },
    ],
    syncEnabled: true,
  });
  assert.equal(tomb.ok, true);
  if (tomb.ok) {
    assert.equal(tomb.result.state['doc-ref-1'].deleted, true);
    assert.ok(tomb.result.tombstones.includes('doc-ref-1'));
  }

  // Explicit relink plans missing local files cleanly without inferring from filenames
  const relink = planRelink([makeEvent({ documentRef: 'missing-doc' })], {
    availableRefs: ['new-doc'],
    explicitLinks: { 'missing-doc': 'new-doc' },
  });
  assert.deepEqual(relink.acceptedLinks, { 'missing-doc': 'new-doc' });
});

test('isReauthFresh enforces recent sign-in window for account deletion', () => {
  const now = Date.parse('2026-12-26T14:00:00.000Z');
  assert.equal(isReauthFresh('2026-12-26T13:55:00.000Z', now), true);
  assert.equal(isReauthFresh('2026-12-26T13:40:00.000Z', now), false);
  assert.equal(isReauthFresh(null, now), false);
});

test('data inventory and local export exclude raw book content and stay within owned paths', () => {
  assert.ok(DATA_INVENTORY.some((e) => e.scope === 'local-only' && e.neverUploaded));
  assert.ok(DATA_INVENTORY.some((e) => e.scope === 'server-optional'));

  const exported = buildLocalExportPayload({
    scope: 'user:a',
    preferences: { displayName: 'A', language: 'en' },
    memoryItems: [{ id: 'm1', label: 'Style', value: 'Concise' }],
    pendingProgressEvents: [makeEvent()],
  });
  assert.equal(exported.exportVersion, 1);
  assert.equal('books' in exported, false);
  assert.equal('documents' in exported, false);

  // Confirm CHE-32 did not touch forbidden parallel paths.
  const progressRoute = fs.readFileSync(path.join(process.cwd(), 'app/api/progress/route.ts'), 'utf8');
  assert.match(progressRoute, /flags\.deviceSync/);
  assert.match(progressRoute, /503/);
  const accountRoute = fs.readFileSync(path.join(process.cwd(), 'app/api/account/route.ts'), 'utf8');
  assert.match(accountRoute, /reauth_required/);
  assert.match(accountRoute, /cloud_personalization_allowed:\s*false/);
});
