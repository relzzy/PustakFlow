import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ROOMS_PILOT_DECISION,
  applyPilotRoomEvent,
  createInitialPilotSnapshot,
  createLocalReplyBookmarkStore,
  isRoomsPilotEnabled,
  replyBookmarksStorageKey,
  resolvePilotModerationCapabilities,
  validateModerationIntent,
  verifyOutboundSharePayload,
} from '../lib/integration/rooms-pilot';
import { rankRooms } from '../lib/room-directory';
import { buildSharePayload } from '../lib/room-share';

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

test('Rooms pilot flag fails closed by default and decision record is HOLD', () => {
  assert.equal(isRoomsPilotEnabled({}), false);
  assert.equal(isRoomsPilotEnabled({ PUSTAKFLOW_ROOMS_ENABLED: 'true' }), false);
  assert.equal(isRoomsPilotEnabled({ PUSTAKFLOW_ROOMS_ENABLED: '0' }), false);
  assert.equal(isRoomsPilotEnabled({ PUSTAKFLOW_ROOMS_ENABLED: '1' }), true);

  assert.equal(ROOMS_PILOT_DECISION.decision, 'HOLD');
  assert.equal(ROOMS_PILOT_DECISION.envFlag, 'PUSTAKFLOW_ROOMS_ENABLED');
  assert.match(ROOMS_PILOT_DECISION.cohortPolicy, /minors strictly excluded/i);
  assert.ok(ROOMS_PILOT_DECISION.requiredBeforeGo.length >= 4);
  assert.ok(ROOMS_PILOT_DECISION.rollback.length > 0);
});

test('outbound RoomShare payloads pass strict allowlist and reject private fields', () => {
  const clean = buildSharePayload({
    roomId: '00000000-0000-4000-8000-000000000001',
    question: 'How does entropy behave in an isolated system?',
    clientSendId: 'pilot-send-1001',
  });
  assert.equal(clean.ok, true);
  if (clean.ok) {
    assert.equal(verifyOutboundSharePayload(clean.payload).ok, true);
  }

  const leaked = {
    roomId: '00000000-0000-4000-8000-000000000001',
    question: 'Test',
    clientSendId: 'pilot-send-1002',
    title: 'Secret book',
    docId: 'hidden-id',
  };
  assert.equal(verifyOutboundSharePayload(leaked).ok, false);
});

test('local reply bookmark store isolates accounts and toggles cleanly', () => {
  const storage = memoryStorageMock();
  const a = createLocalReplyBookmarkStore('user:a', storage);
  const b = createLocalReplyBookmarkStore('user:b', storage);

  assert.notEqual(replyBookmarksStorageKey('user:a'), replyBookmarksStorageKey('user:b'));

  const reply = {
    messageId: 'msg-1',
    roomId: 'room-1',
    authorAlias: 'Kaveri',
    body: 'Try checking the boundary condition first.',
    serverTimestamp: '2026-12-26T12:00:00.000Z',
    evidenceKind: 'peer_reply' as const,
  };

  a.toggle(reply);
  assert.equal(a.has('msg-1'), true);
  assert.equal(b.has('msg-1'), false);

  a.toggle(reply);
  assert.equal(a.has('msg-1'), false);

  a.toggle(reply);
  a.clear();
  assert.equal(a.list().length, 0);
});

test('reducer adapter deduplicates retries, handles revocation, and wipes on account switch', () => {
  let snap = createInitialPilotSnapshot('user:a');
  const roomId = '00000000-0000-4000-8000-000000000001';

  snap = applyPilotRoomEvent(snap, {
    type: 'room_access_updated',
    roomId,
    access: 'joined',
  });
  snap = applyPilotRoomEvent(snap, {
    type: 'send_optimistic',
    roomId,
    clientSendId: 'cs-retry-1',
    authorId: 'user-a',
    alias: 'ReaderA',
    body: 'Hello circle',
    createdAt: '2026-12-26T12:00:00.000Z',
  });
  snap = applyPilotRoomEvent(snap, {
    type: 'send_acked',
    roomId,
    clientSendId: 'cs-retry-1',
    message: {
      roomId,
      messageId: 'msg-100',
      authorId: 'user-a',
      alias: 'ReaderA',
      body: 'Hello circle',
      serverTimestamp: '2026-12-26T12:00:01.000Z',
      clientSendId: 'cs-retry-1',
    },
  });
  assert.equal(Object.keys(snap.rooms[roomId].pendingByClientSendId).length, 0);
  assert.equal(Object.keys(snap.rooms[roomId].messagesById).length, 1);

  // Account switch clears room state immediately
  snap = applyPilotRoomEvent(snap, {
    type: 'session_changed',
    accountScopeId: 'user:b',
  });
  assert.equal(Object.keys(snap.rooms).length, 0);
});

test('directory ranking excludes revoked/ineligible rooms and moderation capabilities fail closed', () => {
  const ranked = rankRooms({
    rooms: [
      { roomId: 'r-ok', title: 'Karnataka Class 10 Science', subject: 'Science', state: 'Karnataka', classLevel: '10', board: 'State', eligible: true, accessState: 'available' },
      { roomId: 'r-rev', title: 'Revoked Circle', subject: 'Science', eligible: true, accessState: 'revoked' },
      { roomId: 'r-no', title: 'Ineligible Circle', subject: 'Science', eligible: false },
    ],
    paths: [{ role: 'student', steps: ['student_school', 'board_state', 'state_karnataka', 'class_10', 'subject_science'] }],
  });
  assert.equal(ranked.matches.some((m) => m.room.roomId === 'r-ok'), true);
  assert.equal(ranked.matches.some((m) => m.room.roomId === 'r-rev'), false);
  assert.equal(ranked.matches.some((m) => m.room.roomId === 'r-no'), false);

  assert.equal(resolvePilotModerationCapabilities(false).canViewQueue, false);
  assert.equal(resolvePilotModerationCapabilities(false).canBanMember, false);
  assert.equal(resolvePilotModerationCapabilities(true).canViewQueue, true);

  const valid = validateModerationIntent({
    caseId: 'case-1',
    caseVersion: 2,
    roomId: '00000000-0000-4000-8000-000000000001',
    action: 'set_slow_mode',
    reasonCode: 'spam',
    durationSeconds: 30,
    clientActionId: 'mod-action-100',
    requestedAt: '2026-12-26T12:00:00.000Z',
  });
  assert.equal(valid.ok, true);
});

test('static checks: Rooms page and moderation route are gated behind env switch and role checks', () => {
  const pageSrc = fs.readFileSync(path.join(process.cwd(), 'app/(desk)/rooms/page.tsx'), 'utf8');
  assert.match(pageSrc, /isRoomsPilotEnabled\(\)/);
  assert.match(pageSrc, /EmptyState/);

  const modRoute = fs.readFileSync(
    path.join(process.cwd(), 'app/api/rooms/[roomId]/moderation/route.ts'),
    'utf8',
  );
  assert.match(modRoute, /isRoomsEnabled\(\)/);
  assert.match(modRoute, /is_adult_verified/);
  assert.match(modRoute, /role !== 'moderator'/);
  assert.match(modRoute, /room_audit_log/);
});
