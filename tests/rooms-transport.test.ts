import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInvalidationPayload,
  canMemberPost,
  isRoomsEnabled,
  privateRoomChannelName,
  roomMessageInputSchema,
  toInvalidationEvent,
  toPersistedRoomMessage,
  validateAlias,
} from '../lib/rooms-transport';
import { createInitialRoomState, reduceRoom } from '../lib/room-state';

test('rooms stay disabled unless PUSTAKFLOW_ROOMS_ENABLED=1', (t) => {
  const prev = process.env.PUSTAKFLOW_ROOMS_ENABLED;
  t.after(() => {
    if (prev === undefined) delete process.env.PUSTAKFLOW_ROOMS_ENABLED;
    else process.env.PUSTAKFLOW_ROOMS_ENABLED = prev;
  });
  delete process.env.PUSTAKFLOW_ROOMS_ENABLED;
  assert.equal(isRoomsEnabled(), false);
  process.env.PUSTAKFLOW_ROOMS_ENABLED = '1';
  assert.equal(isRoomsEnabled(), true);
});

test('alias and message rules reject emails, links, and oversized text', () => {
  assert.equal(validateAlias('Kestrel'), 'Kestrel');
  assert.equal(validateAlias('user@example.com'), null);
  assert.equal(validateAlias('a'), null);

  assert.equal(
    roomMessageInputSchema.safeParse({
      body: 'How does induction work here?',
      clientSendId: 'send-12345678',
    }).success,
    true,
  );
  assert.equal(
    roomMessageInputSchema.safeParse({
      body: 'Click https://spam.example now',
      clientSendId: 'send-12345678',
    }).success,
    false,
  );
  assert.equal(
    roomMessageInputSchema.safeParse({
      body: 'x'.repeat(1201),
      clientSendId: 'send-12345678',
    }).success,
    false,
  );
});

test('canMemberPost enforces adult eligibility, ban, mute, and slow mode', () => {
  const now = 1_700_000_000_000;
  assert.equal(
    canMemberPost({ isAdultVerified: false, status: 'active' }, now).allowed,
    false,
  );
  assert.equal(
    canMemberPost({ isAdultVerified: true, status: 'banned' }, now).allowed,
    false,
  );
  assert.equal(
    canMemberPost(
      { isAdultVerified: true, status: 'active', mutedUntil: new Date(now + 60_000).toISOString() },
      now,
    ).allowed,
    false,
  );
  const slow = canMemberPost(
    { isAdultVerified: true, status: 'active', slowModeSeconds: 10, lastPostAtMs: now - 3000 },
    now,
  );
  assert.equal(slow.allowed, false);
  if (!slow.allowed) assert.equal(slow.status, 429);
  assert.equal(
    canMemberPost(
      { isAdultVerified: true, status: 'active', slowModeSeconds: 10, lastPostAtMs: now - 15_000 },
      now,
    ).allowed,
    true,
  );
});

test('ID-only invalidation carries zero body/email and integrates cleanly with CHE-35 reduceRoom', () => {
  const inv = buildInvalidationPayload({
    eventId: 'evt-1',
    roomId: 'room-1',
    messageId: 'msg-1',
    kind: 'created',
  });
  assert.deepEqual(Object.keys(inv).sort(), [
    'emittedAt',
    'eventId',
    'kind',
    'messageId',
    'roomId',
  ]);
  assert.equal(privateRoomChannelName('room-1'), 'room:room-1:private');

  const base = createInitialRoomState('user:a', { sessionGeneration: 1 });
  const joined = reduceRoom(base, {
    type: 'room_access_updated',
    roomId: 'room-1',
    access: 'joined',
    accountScopeId: 'user:a',
    sessionGeneration: 1,
  });
  const next = reduceRoom(joined, toInvalidationEvent(inv, 'user:a', 1));
  assert.equal(next.rooms['room-1'].fetches.length, 1);

  const deleted = toPersistedRoomMessage({
    id: 'msg-2',
    room_id: 'room-1',
    author_id: 'u1',
    alias: 'Hawk',
    body: 'Must be scrubbed',
    server_timestamp: '2026-12-26T12:00:00Z',
    deleted_at: '2026-12-26T12:01:00Z',
  });
  assert.equal(deleted.deleted, true);
  assert.equal(deleted.body, undefined);
});
