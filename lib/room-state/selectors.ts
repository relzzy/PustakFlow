import {
  compareMessages,
  compareOptimisticMessages,
  isCursorAfter,
} from './ordering';
import type {
  OptimisticMessage,
  ReplyTargetSummary,
  RoomMessage,
  RoomSnapshot,
  RoomState,
  SelectUnreadCountOptions,
  SelectVisibleMessagesOptions,
  VisibleMessage,
} from './types';

function resolveReplyTarget(
  room: RoomState,
  replyToId: string | undefined,
  blockedAuthorIds: Readonly<Record<string, true>>,
): ReplyTargetSummary | undefined {
  if (!replyToId) return undefined;

  if (room.deletedMessageIds[replyToId]) {
    return { messageId: replyToId, status: 'deleted' };
  }

  const parent = room.messagesById[replyToId];
  if (!parent) {
    return { messageId: replyToId, status: 'missing' };
  }

  if (parent.deleted) {
    return { messageId: replyToId, status: 'deleted' };
  }

  if (blockedAuthorIds[parent.authorId]) {
    return { messageId: replyToId, status: 'blocked' };
  }

  return {
    messageId: replyToId,
    status: 'available',
    alias: parent.alias,
  };
}

export function selectAuthorizedRooms(snapshot: RoomSnapshot): RoomState[] {
  if (snapshot.accountScopeId === null) return [];
  return Object.values(snapshot.rooms)
    .filter((room) => room.access === 'joined')
    .sort((a, b) => (a.roomId < b.roomId ? -1 : a.roomId > b.roomId ? 1 : 0));
}

export function selectRoomMessages(snapshot: RoomSnapshot, roomId: string): RoomMessage[] {
  if (snapshot.accountScopeId === null) return [];
  const room = snapshot.rooms[roomId];
  if (!room || room.access !== 'joined') return [];
  return Object.values(room.messagesById).sort(compareMessages);
}

export function selectPendingSends(snapshot: RoomSnapshot, roomId: string): OptimisticMessage[] {
  if (snapshot.accountScopeId === null) return [];
  const room = snapshot.rooms[roomId];
  if (!room || room.access !== 'joined') return [];
  return Object.values(room.pendingByClientSendId).sort(compareOptimisticMessages);
}

export function selectIsMemberMuted(snapshot: RoomSnapshot, authorId: string): boolean {
  return Boolean(snapshot.mutedAuthorIds[authorId]);
}

export function selectIsMemberBlocked(snapshot: RoomSnapshot, authorId: string): boolean {
  return Boolean(snapshot.blockedAuthorIds[authorId]);
}

/**
 * Returns deterministically ordered visible messages for an authorized room,
 * hiding blocked authors immediately, flagging (or optionally hiding) muted
 * authors, and attaching safe reply-target metadata without mutating server
 * records.
 */
export function selectVisibleMessages(
  snapshot: RoomSnapshot,
  roomId: string,
  options: SelectVisibleMessagesOptions = {},
): VisibleMessage[] {
  if (snapshot.accountScopeId === null) return [];
  const room = snapshot.rooms[roomId];
  if (!room || room.access !== 'joined') return [];

  const includeDeleted = options.includeDeleted ?? true;
  const hideMuted = options.hideMuted ?? false;
  const includeOptimistic = options.includeOptimistic ?? true;

  const persisted = Object.values(room.messagesById).sort(compareMessages);
  const visible: VisibleMessage[] = [];

  for (const message of persisted) {
    if (snapshot.blockedAuthorIds[message.authorId]) {
      continue;
    }
    if (message.deleted && !includeDeleted) {
      continue;
    }
    const muted = Boolean(snapshot.mutedAuthorIds[message.authorId]);
    if (muted && hideMuted) {
      continue;
    }
    const replyTarget = resolveReplyTarget(room, message.replyToId, snapshot.blockedAuthorIds);

    visible.push({
      kind: 'persisted',
      roomId: message.roomId,
      messageId: message.messageId,
      authorId: message.authorId,
      alias: message.alias,
      ...(message.deleted ? {} : { body: message.body }),
      serverTimestamp: message.serverTimestamp,
      ...(message.replyToId !== undefined ? { replyToId: message.replyToId } : {}),
      ...(replyTarget ? { replyTarget } : {}),
      ...(message.clientSendId !== undefined ? { clientSendId: message.clientSendId } : {}),
      deleted: message.deleted,
      ...(message.deletedAt !== undefined ? { deletedAt: message.deletedAt } : {}),
      sendStatus: 'sent',
      muted,
    });
  }

  if (includeOptimistic) {
    const optimistic = Object.values(room.pendingByClientSendId).sort(compareOptimisticMessages);
    for (const pending of optimistic) {
      const replyTarget = resolveReplyTarget(room, pending.replyToId, snapshot.blockedAuthorIds);
      visible.push({
        kind: 'optimistic',
        roomId: pending.roomId,
        clientSendId: pending.clientSendId,
        authorId: pending.authorId,
        alias: pending.alias,
        body: pending.body,
        createdAt: pending.createdAt,
        ...(pending.replyToId !== undefined ? { replyToId: pending.replyToId } : {}),
        ...(replyTarget ? { replyTarget } : {}),
        sendStatus: pending.status,
        attempts: pending.attempts,
        ...(pending.error !== undefined ? { error: pending.error } : {}),
        ...(pending.retryable !== undefined ? { retryable: pending.retryable } : {}),
      });
    }
  }

  return visible;
}

/**
 * Counts persisted, non-deleted, non-blocked messages strictly after the
 * room's monotonic `unreadCursor`.
 */
export function selectUnreadCount(
  snapshot: RoomSnapshot,
  roomId: string,
  options: SelectUnreadCountOptions = {},
): number {
  if (snapshot.accountScopeId === null) return 0;
  const room = snapshot.rooms[roomId];
  if (!room || room.access !== 'joined') return 0;

  let count = 0;
  for (const message of Object.values(room.messagesById)) {
    if (message.deleted) continue;
    if (snapshot.blockedAuthorIds[message.authorId]) continue;
    if (options.excludeMuted && snapshot.mutedAuthorIds[message.authorId]) continue;
    if (options.excludeAuthorId && message.authorId === options.excludeAuthorId) continue;

    if (!room.unreadCursor || isCursorAfter(message, room.unreadCursor)) {
      count += 1;
    }
  }

  return count;
}
