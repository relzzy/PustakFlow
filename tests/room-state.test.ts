import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  compareMessages,
  createInitialRoomState,
  pendingFetches,
  reduceRoom,
  selectAuthorizedRooms,
  selectIsMemberBlocked,
  selectIsMemberMuted,
  selectPendingSends,
  selectRoomMessages,
  selectUnreadCount,
  selectVisibleMessages,
  type RoomEvent,
  type RoomSnapshot,
} from '../lib/room-state';
import {
  ACCOUNT_A,
  ACCOUNT_B,
  AUTHOR_A,
  AUTHOR_B,
  AUTHOR_C,
  ROOM_ONE,
  ROOM_TWO,
  SYNTHETIC_TIMELINE,
  makeMessage,
} from './fixtures/room-state/messages';

function apply(initial: RoomSnapshot, events: readonly RoomEvent[]): RoomSnapshot {
  return events.reduce(reduceRoom, initial);
}

function joinedState(accountScopeId = ACCOUNT_A, roomId = ROOM_ONE): RoomSnapshot {
  return apply(createInitialRoomState(accountScopeId), [
    { type: 'room_access_updated', roomId, access: 'joined' },
  ]);
}

test('two clients interleaving messages converge to identical deterministic order', () => {
  const m1 = makeMessage({
    messageId: 'm-1',
    serverTimestamp: '2026-12-26T10:00:01.000Z',
    authorId: AUTHOR_A.authorId,
    alias: AUTHOR_A.alias,
    body: 'Hello from A',
    clientSendId: 'c-a1',
  });
  const m2 = makeMessage({
    messageId: 'm-2',
    serverTimestamp: '2026-12-26T10:00:02.000Z',
    authorId: AUTHOR_B.authorId,
    alias: AUTHOR_B.alias,
    body: 'Hello from B',
    clientSendId: 'c-b1',
  });
  const m3 = makeMessage({
    messageId: 'm-3',
    serverTimestamp: '2026-12-26T10:00:03.000Z',
    authorId: AUTHOR_A.authorId,
    alias: AUTHOR_A.alias,
    body: 'Follow-up from A',
    replyToId: 'm-2',
    clientSendId: 'c-a2',
  });

  // Client A sees its optimistic sends interleave with B via page_loaded.
  const clientA = apply(joinedState(ACCOUNT_A), [
    {
      type: 'send_optimistic',
      roomId: ROOM_ONE,
      clientSendId: 'c-a1',
      authorId: AUTHOR_A.authorId,
      alias: AUTHOR_A.alias,
      body: 'Hello from A',
      createdAt: '2026-12-26T10:00:00.500Z',
    },
    {
      type: 'page_loaded',
      roomId: ROOM_ONE,
      direction: 'newer',
      messages: [m2],
    },
    {
      type: 'send_acked',
      roomId: ROOM_ONE,
      clientSendId: 'c-a1',
      message: m1,
    },
    {
      type: 'send_optimistic',
      roomId: ROOM_ONE,
      clientSendId: 'c-a2',
      authorId: AUTHOR_A.authorId,
      alias: AUTHOR_A.alias,
      body: 'Follow-up from A',
      replyToId: 'm-2',
      createdAt: '2026-12-26T10:00:02.500Z',
    },
    {
      type: 'send_acked',
      roomId: ROOM_ONE,
      clientSendId: 'c-a2',
      message: m3,
    },
  ]);

  // Client B loads the persisted history in reverse order.
  const clientB = apply(joinedState(ACCOUNT_B), [
    {
      type: 'page_loaded',
      roomId: ROOM_ONE,
      direction: 'initial',
      messages: [m3, m1, m2],
      hasOlder: false,
    },
  ]);

  assert.deepEqual(
    selectRoomMessages(clientA, ROOM_ONE).map((m) => m.messageId),
    ['m-1', 'm-2', 'm-3'],
  );
  assert.deepEqual(
    selectRoomMessages(clientB, ROOM_ONE).map((m) => m.messageId),
    ['m-1', 'm-2', 'm-3'],
  );
  assert.deepEqual(selectRoomMessages(clientA, ROOM_ONE), selectRoomMessages(clientB, ROOM_ONE));
  assert.equal(selectPendingSends(clientA, ROOM_ONE).length, 0);
});

test('same serverTimestamp tie-breaks deterministically by messageId ascending', () => {
  const sharedTs = '2026-12-26T10:05:00.000Z';
  const messages = [
    makeMessage({ messageId: 'msg-z', serverTimestamp: sharedTs }),
    makeMessage({ messageId: 'msg-a', serverTimestamp: '2026-12-26T10:05:00+00:00' }),
    makeMessage({ messageId: 'msg-m', serverTimestamp: sharedTs }),
    makeMessage({ messageId: 'msg-b', serverTimestamp: sharedTs }),
  ];

  const state = apply(joinedState(), [
    {
      type: 'page_loaded',
      roomId: ROOM_ONE,
      direction: 'initial',
      messages,
      hasOlder: false,
    },
  ]);

  assert.deepEqual(
    selectRoomMessages(state, ROOM_ONE).map((m) => m.messageId),
    ['msg-a', 'msg-b', 'msg-m', 'msg-z'],
  );
  assert.equal(
    compareMessages(
      { serverTimestamp: sharedTs, messageId: 'msg-a' },
      { serverTimestamp: sharedTs, messageId: 'msg-b' },
    ),
    -1,
  );
  assert.equal(
    compareMessages(
      { serverTimestamp: sharedTs, messageId: 'msg-b' },
      { serverTimestamp: sharedTs, messageId: 'msg-a' },
    ),
    1,
  );
  assert.equal(
    compareMessages(
      { serverTimestamp: sharedTs, messageId: 'msg-a' },
      { serverTimestamp: '2026-12-26T10:05:00+00:00', messageId: 'msg-a' },
    ),
    0,
  );
});

test('paged history detects gap on disconnected newer page and clears it when bridged', () => {
  const stateWithGap = apply(joinedState(), [
    {
      type: 'page_loaded',
      roomId: ROOM_ONE,
      direction: 'initial',
      messages: [SYNTHETIC_TIMELINE[0], SYNTHETIC_TIMELINE[1]],
      hasOlder: false,
    },
    {
      type: 'page_loaded',
      roomId: ROOM_ONE,
      direction: 'newer',
      messages: [SYNTHETIC_TIMELINE[4], SYNTHETIC_TIMELINE[5]],
      hasOlder: true,
    },
  ]);

  const fetches = pendingFetches(stateWithGap);
  assert.equal(fetches.length, 1);
  assert.equal(fetches[0].kind, 'catchup');
  assert.equal(fetches[0].reason, 'gap');
  assert.equal(fetches[0].afterCursor?.messageId, 'msg-002');
  assert.equal(fetches[0].beforeCursor?.messageId, 'msg-005');

  // Bridge the gap with overlapping boundaries.
  const bridged = reduceRoom(stateWithGap, {
    type: 'page_loaded',
    roomId: ROOM_ONE,
    direction: 'newer',
    messages: [
      SYNTHETIC_TIMELINE[1],
      SYNTHETIC_TIMELINE[2],
      SYNTHETIC_TIMELINE[3],
      SYNTHETIC_TIMELINE[4],
    ],
    hasOlder: true,
    fetchId: fetches[0].id,
  });

  assert.equal(pendingFetches(bridged).length, 0);
  assert.deepEqual(
    selectRoomMessages(bridged, ROOM_ONE).map((m) => m.messageId),
    ['msg-001', 'msg-002', 'msg-003', 'msg-004', 'msg-005', 'msg-006'],
  );
});

test('older history request tracks oldestCursor and clears when older page loads', () => {
  const initial = apply(joinedState(), [
    {
      type: 'page_loaded',
      roomId: ROOM_ONE,
      direction: 'initial',
      messages: [SYNTHETIC_TIMELINE[2], SYNTHETIC_TIMELINE[3]],
      hasOlder: true,
    },
    {
      type: 'older_history_requested',
      roomId: ROOM_ONE,
    },
  ]);

  const queued = pendingFetches(initial);
  assert.equal(queued.length, 1);
  assert.equal(queued[0].kind, 'older_page');
  assert.equal(queued[0].beforeCursor?.messageId, 'msg-003');

  const loaded = reduceRoom(initial, {
    type: 'page_loaded',
    roomId: ROOM_ONE,
    direction: 'older',
    messages: [SYNTHETIC_TIMELINE[0], SYNTHETIC_TIMELINE[1]],
    hasOlder: false,
  });

  assert.equal(pendingFetches(loaded).length, 0);
  assert.equal(loaded.rooms[ROOM_ONE].hasOlder, false);
  assert.equal(loaded.rooms[ROOM_ONE].oldestCursor?.messageId, 'msg-001');
  assert.deepEqual(
    selectRoomMessages(loaded, ROOM_ONE).map((m) => m.messageId),
    ['msg-001', 'msg-002', 'msg-003', 'msg-004'],
  );
});

test('private invalidation ignores untrusted broadcast body payloads and dedupes fetch queue', () => {
  const start = joinedState();
  const untrustedEvent = {
    type: 'invalidation_received',
    roomId: ROOM_ONE,
    messageIds: ['msg-010', 'msg-011', 'msg-010'],
    kind: 'created',
    eventId: 'evt-1',
    // Untrusted injected payload fields must never be stored or trusted.
    body: 'FORGED BROADCAST TEXT',
    messages: [
      makeMessage({
        messageId: 'msg-010',
        serverTimestamp: '2026-12-26T10:10:00.000Z',
        body: 'FORGED BROADCAST TEXT',
      }),
    ],
  } as unknown as RoomEvent;

  const afterFirst = reduceRoom(start, untrustedEvent);
  assert.equal(selectRoomMessages(afterFirst, ROOM_ONE).length, 0);
  assert.equal(JSON.stringify(afterFirst).includes('FORGED BROADCAST TEXT'), false);

  const fetches1 = pendingFetches(afterFirst);
  assert.equal(fetches1.length, 1);
  assert.equal(fetches1[0].kind, 'messages');
  assert.deepEqual(fetches1[0].messageIds, ['msg-010', 'msg-011']);

  // Duplicate eventId and overlapping message IDs do not duplicate queue entries.
  const afterDupAndMore = apply(afterFirst, [
    untrustedEvent,
    {
      type: 'invalidation_received',
      roomId: ROOM_ONE,
      messageIds: ['msg-011', 'msg-012'],
      kind: 'updated',
      eventId: 'evt-2',
    },
    // Unknown room invalidation is ignored.
    {
      type: 'invalidation_received',
      roomId: 'room-unknown',
      messageIds: ['msg-999'],
      kind: 'created',
    },
  ]);

  const fetches2 = pendingFetches(afterDupAndMore);
  assert.equal(fetches2.length, 1);
  assert.deepEqual(fetches2[0].messageIds, ['msg-010', 'msg-011', 'msg-012']);
});

test('invalidation with kind deleted clears message body immediately and blocks resurrection', () => {
  const withMsg = apply(joinedState(), [
    {
      type: 'page_loaded',
      roomId: ROOM_ONE,
      direction: 'initial',
      messages: [SYNTHETIC_TIMELINE[0]],
    },
    {
      type: 'invalidation_received',
      roomId: ROOM_ONE,
      messageIds: ['msg-001'],
      kind: 'deleted',
      eventId: 'evt-del-1',
    },
    // Stale page containing deleted body must not resurrect it.
    {
      type: 'page_loaded',
      roomId: ROOM_ONE,
      direction: 'refresh',
      messages: [SYNTHETIC_TIMELINE[0]],
    },
  ]);

  const stored = withMsg.rooms[ROOM_ONE].messagesById['msg-001'];
  assert.equal(stored.deleted, true);
  assert.equal(stored.body, undefined);
  assert.equal(JSON.stringify(withMsg).includes('First synthetic note'), false);
  assert.equal(pendingFetches(withMsg).length, 0);
});

test('duplicate send, retry keeping clientSendId, duplicate ack, and page_loaded-before-ack dedupe', () => {
  const base = joinedState();
  const s1 = apply(base, [
    {
      type: 'send_optimistic',
      roomId: ROOM_ONE,
      clientSendId: 'client-send-42',
      authorId: AUTHOR_A.authorId,
      alias: AUTHOR_A.alias,
      body: 'Draft message',
      replyToId: 'msg-001',
      createdAt: '2026-12-26T11:00:00.000Z',
    },
    // Duplicate optimistic send with same clientSendId is ignored.
    {
      type: 'send_optimistic',
      roomId: ROOM_ONE,
      clientSendId: 'client-send-42',
      authorId: AUTHOR_A.authorId,
      alias: AUTHOR_A.alias,
      body: 'Draft message duplicate',
      createdAt: '2026-12-26T11:00:01.000Z',
    },
  ]);

  assert.equal(selectPendingSends(s1, ROOM_ONE).length, 1);
  assert.equal(selectPendingSends(s1, ROOM_ONE)[0].body, 'Draft message');
  assert.equal(selectPendingSends(s1, ROOM_ONE)[0].attempts, 1);

  const failed = reduceRoom(s1, {
    type: 'send_failed',
    roomId: ROOM_ONE,
    clientSendId: 'client-send-42',
    error: 'Network timeout',
    retryable: true,
  });
  assert.equal(selectPendingSends(failed, ROOM_ONE)[0].status, 'failed');
  assert.equal(selectPendingSends(failed, ROOM_ONE)[0].clientSendId, 'client-send-42');

  const retried = reduceRoom(failed, {
    type: 'send_retry',
    roomId: ROOM_ONE,
    clientSendId: 'client-send-42',
  });
  assert.equal(selectPendingSends(retried, ROOM_ONE)[0].status, 'pending');
  assert.equal(selectPendingSends(retried, ROOM_ONE)[0].clientSendId, 'client-send-42');
  assert.equal(selectPendingSends(retried, ROOM_ONE)[0].attempts, 2);
  assert.equal(selectPendingSends(retried, ROOM_ONE)[0].replyToId, 'msg-001');

  const serverMsg = makeMessage({
    messageId: 'msg-server-42',
    serverTimestamp: '2026-12-26T11:00:05.000Z',
    authorId: AUTHOR_A.authorId,
    alias: AUTHOR_A.alias,
    body: 'Draft message',
    replyToId: 'msg-001',
    clientSendId: 'client-send-42',
  });

  // page_loaded arrives before send_acked, then send_acked arrives twice.
  const reconciled = apply(retried, [
    {
      type: 'page_loaded',
      roomId: ROOM_ONE,
      direction: 'newer',
      messages: [serverMsg],
    },
    {
      type: 'send_acked',
      roomId: ROOM_ONE,
      clientSendId: 'client-send-42',
      message: serverMsg,
    },
    {
      type: 'send_acked',
      roomId: ROOM_ONE,
      clientSendId: 'client-send-42',
      message: serverMsg,
    },
  ]);

  assert.equal(selectPendingSends(reconciled, ROOM_ONE).length, 0);
  const messages = selectRoomMessages(reconciled, ROOM_ONE);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].messageId, 'msg-server-42');
  assert.equal(messages[0].clientSendId, 'client-send-42');
  assert.equal(messages[0].sendStatus, 'sent');
});

test('delayed ack after left, revoked, banned, logout, or account switch is dropped with zero resurrection', () => {
  const withPending = apply(joinedState(ACCOUNT_A), [
    {
      type: 'send_optimistic',
      roomId: ROOM_ONE,
      clientSendId: 'c-late',
      authorId: AUTHOR_A.authorId,
      alias: AUTHOR_A.alias,
      body: 'Secret draft',
      createdAt: '2026-12-26T12:00:00.000Z',
    },
  ]);

  const delayedMsg = makeMessage({
    messageId: 'msg-late',
    serverTimestamp: '2026-12-26T12:00:05.000Z',
    body: 'Secret draft',
    clientSendId: 'c-late',
  });

  for (const access of ['left', 'revoked', 'banned'] as const) {
    const lost = apply(withPending, [
      { type: 'room_access_updated', roomId: ROOM_ONE, access },
      {
        type: 'send_acked',
        roomId: ROOM_ONE,
        clientSendId: 'c-late',
        message: delayedMsg,
      },
    ]);
    assert.equal(selectRoomMessages(lost, ROOM_ONE).length, 0);
    assert.equal(selectPendingSends(lost, ROOM_ONE).length, 0);
    assert.equal(JSON.stringify(lost).includes('Secret draft'), false);

    // Even if user later rejoins the same roomId, the delayed ack without a pending send is dropped.
    const rejoined = apply(lost, [
      { type: 'room_access_updated', roomId: ROOM_ONE, access: 'joined' },
      {
        type: 'send_acked',
        roomId: ROOM_ONE,
        clientSendId: 'c-late',
        message: delayedMsg,
      },
    ]);
    assert.equal(selectRoomMessages(rejoined, ROOM_ONE).length, 0);
  }

  // Logout wipes everything and drops delayed ack.
  const loggedOut = apply(withPending, [
    { type: 'session_changed', accountScopeId: null },
    {
      type: 'send_acked',
      roomId: ROOM_ONE,
      clientSendId: 'c-late',
      message: delayedMsg,
    },
  ]);
  assert.equal(loggedOut.accountScopeId, null);
  assert.equal(Object.keys(loggedOut.rooms).length, 0);
  assert.equal(JSON.stringify(loggedOut).includes('Secret draft'), false);

  // Account switch A -> B joining the same roomId still drops A's delayed ack (with or without scope guard).
  const switched = apply(withPending, [
    { type: 'session_changed', accountScopeId: ACCOUNT_B },
    { type: 'room_access_updated', roomId: ROOM_ONE, access: 'joined' },
    {
      type: 'send_acked',
      roomId: ROOM_ONE,
      clientSendId: 'c-late',
      message: delayedMsg,
      accountScopeId: ACCOUNT_A,
    },
    {
      type: 'send_acked',
      roomId: ROOM_ONE,
      clientSendId: 'c-late',
      message: delayedMsg,
    },
  ]);
  assert.equal(selectRoomMessages(switched, ROOM_ONE).length, 0);
  assert.equal(JSON.stringify(switched).includes('Secret draft'), false);
});

test('offline reconnect queues catch-up fetch per authorized joined room and handles fetch lifecycle', () => {
  const state = apply(createInitialRoomState(ACCOUNT_A), [
    { type: 'room_access_updated', roomId: ROOM_ONE, access: 'joined' },
    { type: 'room_access_updated', roomId: ROOM_TWO, access: 'joined' },
    {
      type: 'page_loaded',
      roomId: ROOM_ONE,
      direction: 'initial',
      messages: [SYNTHETIC_TIMELINE[0]],
    },
    { type: 'room_access_updated', roomId: 'room-revoked', access: 'revoked' },
    { type: 'connection_changed', connection: 'offline' },
    { type: 'connection_changed', connection: 'reconnecting' },
    { type: 'connection_changed', connection: 'online' },
  ]);

  const fetches = pendingFetches(state);
  assert.equal(fetches.length, 2);
  assert.deepEqual(
    fetches.map((f) => f.roomId),
    [ROOM_ONE, ROOM_TWO],
  );
  assert.equal(fetches[0].reason, 'reconnect');
  assert.equal(fetches[0].afterCursor?.messageId, 'msg-001');
  assert.equal(fetches[1].afterCursor, undefined);

  // fetch_started removes it from pendingFetches while in flight; retryable failure puts it back.
  const started = reduceRoom(state, {
    type: 'fetch_started',
    roomId: ROOM_ONE,
    fetchId: fetches[0].id,
  });
  assert.equal(pendingFetches(started).length, 1);
  assert.equal(pendingFetches(started)[0].roomId, ROOM_TWO);

  const failedRetryable = reduceRoom(started, {
    type: 'fetch_failed',
    roomId: ROOM_ONE,
    fetchId: fetches[0].id,
    error: 'Temporary 503',
    retryable: true,
  });
  assert.equal(pendingFetches(failedRetryable).length, 2);

  const completed = reduceRoom(failedRetryable, {
    type: 'fetch_completed',
    roomId: ROOM_ONE,
    fetchId: fetches[0].id,
  });
  assert.equal(pendingFetches(completed).length, 1);

  // Non-retryable failure is excluded from pendingFetches.
  const permanentFail = reduceRoom(completed, {
    type: 'fetch_failed',
    roomId: ROOM_TWO,
    fetchId: fetches[1].id,
    error: 'Forbidden',
    retryable: false,
  });
  assert.equal(pendingFetches(permanentFail).length, 0);
});

test('unread cursor advances monotonically and computes unread count safely', () => {
  const state = apply(joinedState(), [
    {
      type: 'page_loaded',
      roomId: ROOM_ONE,
      direction: 'initial',
      messages: SYNTHETIC_TIMELINE.slice(0, 4),
    },
    {
      type: 'read_cursor_updated',
      roomId: ROOM_ONE,
      cursor: {
        serverTimestamp: SYNTHETIC_TIMELINE[1].serverTimestamp,
        messageId: SYNTHETIC_TIMELINE[1].messageId,
      },
    },
    // Regression attempt must be ignored.
    {
      type: 'read_cursor_updated',
      roomId: ROOM_ONE,
      cursor: {
        serverTimestamp: SYNTHETIC_TIMELINE[0].serverTimestamp,
        messageId: SYNTHETIC_TIMELINE[0].messageId,
      },
    },
  ]);

  assert.equal(state.rooms[ROOM_ONE].unreadCursor?.messageId, 'msg-002');
  assert.equal(selectUnreadCount(state, ROOM_ONE), 2);
  assert.equal(selectUnreadCount(state, ROOM_ONE, { excludeAuthorId: AUTHOR_A.authorId }), 1);

  // Deleting an unread message and blocking its author reduce unread count cleanly.
  const afterMod = apply(state, [
    { type: 'message_deleted', roomId: ROOM_ONE, messageId: 'msg-003' },
  ]);
  assert.equal(selectUnreadCount(afterMod, ROOM_ONE), 1);
});

test('deletions preserve reply links safely without leaking deleted body content', () => {
  const state = apply(joinedState(), [
    {
      type: 'page_loaded',
      roomId: ROOM_ONE,
      direction: 'initial',
      messages: [SYNTHETIC_TIMELINE[0], SYNTHETIC_TIMELINE[1]],
    },
    {
      type: 'message_deleted',
      roomId: ROOM_ONE,
      messageId: 'msg-001',
      deletedAt: '2026-12-26T10:02:30.000Z',
    },
  ]);

  const visible = selectVisibleMessages(state, ROOM_ONE);
  assert.equal(visible.length, 2);
  assert.equal(visible[0].kind, 'persisted');
  if (visible[0].kind === 'persisted') {
    assert.equal(visible[0].deleted, true);
    assert.equal(visible[0].body, undefined);
  }
  assert.equal(visible[1].replyTarget?.status, 'deleted');
  assert.equal(visible[1].replyTarget?.messageId, 'msg-001');
  assert.equal(JSON.stringify(state).includes('First synthetic note'), false);

  const withoutDeleted = selectVisibleMessages(state, ROOM_ONE, { includeDeleted: false });
  assert.equal(withoutDeleted.length, 1);
  assert.equal(withoutDeleted[0].replyTarget?.status, 'deleted');
});

test('mute flags and block hides immediately without mutating persisted server records', () => {
  const loaded = apply(joinedState(), [
    {
      type: 'page_loaded',
      roomId: ROOM_ONE,
      direction: 'initial',
      messages: [
        SYNTHETIC_TIMELINE[0], // AUTHOR_A
        SYNTHETIC_TIMELINE[1], // AUTHOR_B replying to msg-001
        SYNTHETIC_TIMELINE[2], // AUTHOR_C
      ],
    },
  ]);

  const moderated = apply(loaded, [
    { type: 'member_muted', authorId: AUTHOR_C.authorId },
    { type: 'member_blocked', authorId: AUTHOR_A.authorId },
  ]);

  assert.equal(selectIsMemberMuted(moderated, AUTHOR_C.authorId), true);
  assert.equal(selectIsMemberBlocked(moderated, AUTHOR_A.authorId), true);

  // Persisted server records remain intact in the snapshot.
  assert.equal(Object.keys(moderated.rooms[ROOM_ONE].messagesById).length, 3);
  assert.equal(moderated.rooms[ROOM_ONE].messagesById['msg-001'].body, 'First synthetic note');

  // Blocked content is immediately hidden; replies to blocked author expose no alias/body.
  const visible = selectVisibleMessages(moderated, ROOM_ONE);
  assert.deepEqual(
    visible.map((m) => (m.kind === 'persisted' ? m.messageId : m.clientSendId)),
    ['msg-002', 'msg-003'],
  );
  assert.equal(visible[0].replyTarget?.status, 'blocked');
  assert.equal(visible[0].replyTarget?.alias, undefined);
  assert.equal(visible[1].kind === 'persisted' && visible[1].muted, true);

  // Optional hideMuted excludes muted authors cleanly.
  const hideMuted = selectVisibleMessages(moderated, ROOM_ONE, { hideMuted: true });
  assert.deepEqual(
    hideMuted.map((m) => (m.kind === 'persisted' ? m.messageId : m.clientSendId)),
    ['msg-002'],
  );

  // Unblocking / unmuting restores visibility.
  const restored = apply(moderated, [
    { type: 'member_unblocked', authorId: AUTHOR_A.authorId },
    { type: 'member_unmuted', authorId: AUTHOR_C.authorId },
  ]);
  assert.equal(selectVisibleMessages(restored, ROOM_ONE).length, 3);
});

test('account switch A -> logout -> B wipes every trace of A immediately', () => {
  const accountA = apply(createInitialRoomState(ACCOUNT_A), [
    { type: 'room_access_updated', roomId: ROOM_ONE, access: 'joined' },
    {
      type: 'page_loaded',
      roomId: ROOM_ONE,
      direction: 'initial',
      messages: [SYNTHETIC_TIMELINE[0]],
    },
    {
      type: 'send_optimistic',
      roomId: ROOM_ONE,
      clientSendId: 'a-pending',
      authorId: AUTHOR_A.authorId,
      alias: AUTHOR_A.alias,
      body: 'Private A draft',
      createdAt: '2026-12-26T12:00:00.000Z',
    },
    {
      type: 'invalidation_received',
      roomId: ROOM_ONE,
      messageIds: ['msg-a-only'],
      kind: 'created',
    },
    {
      type: 'read_cursor_updated',
      roomId: ROOM_ONE,
      cursor: {
        serverTimestamp: SYNTHETIC_TIMELINE[0].serverTimestamp,
        messageId: SYNTHETIC_TIMELINE[0].messageId,
      },
    },
    { type: 'member_muted', authorId: AUTHOR_C.authorId },
    { type: 'member_blocked', authorId: AUTHOR_B.authorId },
  ]);

  const loggedOut = reduceRoom(accountA, { type: 'session_changed', accountScopeId: null });
  assert.equal(loggedOut.accountScopeId, null);
  assert.deepEqual(selectAuthorizedRooms(loggedOut), []);
  assert.deepEqual(pendingFetches(loggedOut), []);
  assert.deepEqual(loggedOut.mutedAuthorIds, {});
  assert.deepEqual(loggedOut.blockedAuthorIds, {});
  assert.equal(JSON.stringify(loggedOut).includes('Private A draft'), false);
  assert.equal(JSON.stringify(loggedOut).includes('First synthetic note'), false);
  assert.equal(JSON.stringify(loggedOut).includes('msg-a-only'), false);

  const accountB = reduceRoom(loggedOut, { type: 'session_changed', accountScopeId: ACCOUNT_B });
  assert.equal(accountB.accountScopeId, ACCOUNT_B);
  assert.ok(accountB.sessionGeneration > loggedOut.sessionGeneration);
  assert.ok(loggedOut.sessionGeneration > accountA.sessionGeneration);
  assert.deepEqual(selectAuthorizedRooms(accountB), []);
  assert.deepEqual(pendingFetches(accountB), []);
  assert.deepEqual(accountB.mutedAuthorIds, {});
  assert.deepEqual(accountB.blockedAuthorIds, {});
});
