import {
  compareCursors,
  cursorFromMessage,
  cursorKey,
  maxCursor,
  minCursor,
} from './ordering';
import type {
  ConnectionState,
  FetchRequest,
  MessageCursor,
  OptimisticMessage,
  PersistedRoomMessage,
  RoomEvent,
  RoomMessage,
  RoomSnapshot,
  RoomState,
} from './types';

export interface CreateInitialRoomStateOptions {
  readonly connection?: ConnectionState;
  readonly sessionGeneration?: number;
}

const EMPTY_RECORD: Readonly<Record<string, never>> = Object.freeze({});

export function createInitialRoomState(
  accountScopeId: string | null = null,
  options: CreateInitialRoomStateOptions = {},
): RoomSnapshot {
  return {
    accountScopeId,
    sessionGeneration: options.sessionGeneration ?? 0,
    connection: options.connection ?? 'online',
    rooms: EMPTY_RECORD,
    mutedAuthorIds: EMPTY_RECORD,
    blockedAuthorIds: EMPTY_RECORD,
  };
}

function createEmptyRoomState(roomId: string, accessGeneration: number): RoomState {
  return {
    roomId,
    access: 'joined',
    accessGeneration,
    messagesById: EMPTY_RECORD,
    pendingByClientSendId: EMPTY_RECORD,
    messageIdByClientSendId: EMPTY_RECORD,
    deletedMessageIds: EMPTY_RECORD,
    seenEventIds: EMPTY_RECORD,
    fetches: [],
    hasOlder: false,
  };
}

function createClearedRoomState(
  roomId: string,
  access: 'revoked' | 'banned' | 'left',
  accessGeneration: number,
): RoomState {
  return {
    roomId,
    access,
    accessGeneration,
    messagesById: EMPTY_RECORD,
    pendingByClientSendId: EMPTY_RECORD,
    messageIdByClientSendId: EMPTY_RECORD,
    deletedMessageIds: EMPTY_RECORD,
    seenEventIds: EMPTY_RECORD,
    fetches: [],
    hasOlder: false,
  };
}

function isScopeAllowed(
  snapshot: RoomSnapshot,
  event: { readonly accountScopeId?: string | null; readonly sessionGeneration?: number },
): boolean {
  if (snapshot.accountScopeId === null) {
    return false;
  }
  if (event.accountScopeId !== undefined && event.accountScopeId !== snapshot.accountScopeId) {
    return false;
  }
  if (event.sessionGeneration !== undefined && event.sessionGeneration !== snapshot.sessionGeneration) {
    return false;
  }
  return true;
}

function getJoinedRoom(snapshot: RoomSnapshot, roomId: string): RoomState | null {
  const room = snapshot.rooms[roomId];
  if (!room || room.access !== 'joined') {
    return null;
  }
  return room;
}

function updateRoom(snapshot: RoomSnapshot, room: RoomState): RoomSnapshot {
  return {
    ...snapshot,
    rooms: {
      ...snapshot.rooms,
      [room.roomId]: room,
    },
  };
}

function toTombstone(
  message: Pick<
    RoomMessage | PersistedRoomMessage,
    'roomId' | 'messageId' | 'authorId' | 'alias' | 'serverTimestamp' | 'replyToId' | 'clientSendId' | 'deletedAt'
  >,
  fallbackDeletedAt?: string,
): RoomMessage {
  const tombstone: RoomMessage = {
    roomId: message.roomId,
    messageId: message.messageId,
    authorId: message.authorId,
    alias: message.alias,
    serverTimestamp: message.serverTimestamp,
    deleted: true,
    sendStatus: 'sent',
    ...(message.replyToId !== undefined ? { replyToId: message.replyToId } : {}),
    ...(message.clientSendId !== undefined ? { clientSendId: message.clientSendId } : {}),
    ...((message.deletedAt ?? fallbackDeletedAt) !== undefined
      ? { deletedAt: message.deletedAt ?? fallbackDeletedAt }
      : {}),
  };
  return tombstone;
}

function mergePersistedMessage(
  existing: RoomMessage | undefined,
  incoming: PersistedRoomMessage,
  isTombstoned: boolean,
): RoomMessage {
  if (isTombstoned || existing?.deleted || incoming.deleted) {
    const base = {
      roomId: incoming.roomId,
      messageId: incoming.messageId,
      authorId: existing?.authorId ?? incoming.authorId,
      alias: existing?.alias ?? incoming.alias,
      serverTimestamp: existing?.serverTimestamp ?? incoming.serverTimestamp,
      replyToId: existing?.replyToId ?? incoming.replyToId,
      clientSendId: existing?.clientSendId ?? incoming.clientSendId,
      deletedAt: existing?.deletedAt ?? incoming.deletedAt,
    };
    return toTombstone(base);
  }

  return {
    roomId: incoming.roomId,
    messageId: incoming.messageId,
    authorId: incoming.authorId,
    alias: incoming.alias,
    body: incoming.body,
    serverTimestamp: incoming.serverTimestamp,
    deleted: false,
    sendStatus: 'sent',
    ...(incoming.replyToId !== undefined ? { replyToId: incoming.replyToId } : {}),
    ...(incoming.clientSendId !== undefined ? { clientSendId: incoming.clientSendId } : {}),
  };
}

function dedupeStrings(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    if (typeof value !== 'string' || value.length === 0) continue;
    if (seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

function enqueueMessageFetch(
  fetches: readonly FetchRequest[],
  roomId: string,
  messageIds: readonly string[],
): readonly FetchRequest[] {
  const uniqueIds = dedupeStrings(messageIds);
  if (uniqueIds.length === 0) return fetches;

  // Exclude IDs already queued or in-flight in a messages fetch for this room.
  const alreadyCovered = new Set<string>();
  let queuedIndex = -1;

  for (let i = 0; i < fetches.length; i += 1) {
    const req = fetches[i];
    if (req.kind !== 'messages' || !req.messageIds) continue;
    if (req.status === 'failed' && req.retryable === false) continue;
    for (const id of req.messageIds) {
      alreadyCovered.add(id);
    }
    if (req.status === 'queued' && queuedIndex === -1) {
      queuedIndex = i;
    }
  }

  const missingIds = uniqueIds.filter((id) => !alreadyCovered.has(id));
  if (missingIds.length === 0) return fetches;

  if (queuedIndex !== -1) {
    const existing = fetches[queuedIndex];
    const mergedIds = dedupeStrings([...(existing.messageIds ?? []), ...missingIds]).sort();
    const updated: FetchRequest = {
      ...existing,
      id: `messages:${roomId}:${mergedIds.join(',')}`,
      messageIds: mergedIds,
    };
    return fetches.map((req, idx) => (idx === queuedIndex ? updated : req));
  }

  const sortedIds = [...missingIds].sort();
  return [
    ...fetches,
    {
      id: `messages:${roomId}:${sortedIds.join(',')}`,
      roomId,
      kind: 'messages',
      messageIds: sortedIds,
      reason: 'invalidation',
      status: 'queued',
      attempts: 0,
    },
  ];
}

function enqueueCatchupFetch(
  fetches: readonly FetchRequest[],
  roomId: string,
  reason: 'reconnect' | 'gap',
  afterCursor?: MessageCursor,
  beforeCursor?: MessageCursor,
): readonly FetchRequest[] {
  const id = `catchup:${roomId}:${reason}:${cursorKey(afterCursor)}:${cursorKey(beforeCursor)}`;
  const existing = fetches.find(
    (req) =>
      req.id === id &&
      (req.status === 'queued' ||
        req.status === 'in_flight' ||
        (req.status === 'failed' && req.retryable !== false)),
  );
  if (existing) {
    return fetches;
  }

  // Also avoid stacking a duplicate queued/in-flight reconnect catch-up for the same room.
  if (reason === 'reconnect') {
    const hasActiveReconnect = fetches.some(
      (req) =>
        req.kind === 'catchup' &&
        req.reason === 'reconnect' &&
        (req.status === 'queued' || req.status === 'in_flight'),
    );
    if (hasActiveReconnect) {
      return fetches;
    }
  }

  return [
    ...fetches,
    {
      id,
      roomId,
      kind: 'catchup',
      reason,
      ...(afterCursor ? { afterCursor: cursorFromMessage(afterCursor) } : {}),
      ...(beforeCursor ? { beforeCursor: cursorFromMessage(beforeCursor) } : {}),
      status: 'queued',
      attempts: 0,
    },
  ];
}

function enqueueOlderPageFetch(
  fetches: readonly FetchRequest[],
  roomId: string,
  beforeCursor: MessageCursor,
): readonly FetchRequest[] {
  const id = `older_page:${roomId}:${cursorKey(beforeCursor)}`;
  const alreadyPresent = fetches.some(
    (req) =>
      req.kind === 'older_page' &&
      (req.id === id || req.status === 'queued' || req.status === 'in_flight'),
  );
  if (alreadyPresent) return fetches;

  return [
    ...fetches,
    {
      id,
      roomId,
      kind: 'older_page',
      reason: 'history',
      beforeCursor: cursorFromMessage(beforeCursor),
      status: 'queued',
      attempts: 0,
    },
  ];
}

function removeFetchById(fetches: readonly FetchRequest[], fetchId: string | undefined): readonly FetchRequest[] {
  if (!fetchId) return fetches;
  const next = fetches.filter((req) => req.id !== fetchId);
  return next.length === fetches.length ? fetches : next;
}

function pruneResolvedFetchesAfterPage(
  fetches: readonly FetchRequest[],
  loadedIds: ReadonlySet<string>,
  direction: 'initial' | 'older' | 'newer' | 'refresh' | 'invalidation',
  fetchId: string | undefined,
  pageMin: MessageCursor | undefined,
  pageMax: MessageCursor | undefined,
  hadOverlapWithExisting: boolean,
  hasOlder: boolean | undefined,
): readonly FetchRequest[] {
  const next: FetchRequest[] = [];
  let changed = false;

  for (const req of fetches) {
    if (fetchId && req.id === fetchId) {
      changed = true;
      continue;
    }

    if (req.kind === 'messages' && req.messageIds) {
      const remaining = req.messageIds.filter((id) => !loadedIds.has(id));
      if (remaining.length === 0) {
        changed = true;
        continue;
      }
      if (remaining.length !== req.messageIds.length) {
        changed = true;
        next.push({ ...req, messageIds: remaining });
        continue;
      }
    }

    if (
      req.kind === 'catchup' &&
      req.reason === 'gap' &&
      req.afterCursor &&
      req.beforeCursor &&
      pageMin &&
      pageMax &&
      compareCursors(pageMin, req.afterCursor) <= 0 &&
      compareCursors(pageMax, req.beforeCursor) >= 0
    ) {
      changed = true;
      continue;
    }

    if (
      req.kind === 'catchup' &&
      req.reason === 'reconnect' &&
      (direction === 'newer' || direction === 'refresh' || direction === 'initial') &&
      hadOverlapWithExisting
    ) {
      changed = true;
      continue;
    }

    if (
      req.kind === 'older_page' &&
      direction === 'older' &&
      (hasOlder === false ||
        (req.beforeCursor && pageMax && compareCursors(pageMax, req.beforeCursor) < 0))
    ) {
      changed = true;
      continue;
    }

    next.push(req);
  }

  return changed ? next : fetches;
}

function addAuthorFlag(
  record: Readonly<Record<string, true>>,
  authorId: string,
): Readonly<Record<string, true>> {
  if (!authorId || record[authorId]) return record;
  return { ...record, [authorId]: true };
}

function removeAuthorFlag(
  record: Readonly<Record<string, true>>,
  authorId: string,
): Readonly<Record<string, true>> {
  if (!record[authorId]) return record;
  const next = { ...record };
  delete next[authorId];
  return next;
}

/**
 * Pure, immutable, deterministic state reducer for room messages, retries,
 * reconnects, invalidations, deletions, unread cursors, and access changes.
 */
export function reduceRoom(snapshot: RoomSnapshot, event: RoomEvent): RoomSnapshot {
  switch (event.type) {
    case 'session_changed': {
      if (event.accountScopeId !== null && event.accountScopeId === snapshot.accountScopeId) {
        return snapshot;
      }
      return createInitialRoomState(event.accountScopeId, {
        connection: snapshot.connection,
        sessionGeneration: snapshot.sessionGeneration + 1,
      });
    }

    case 'connection_changed': {
      const prevConnection = snapshot.connection;
      if (event.connection === prevConnection) {
        return snapshot;
      }

      let rooms = snapshot.rooms;
      const reconnected =
        (prevConnection === 'offline' || prevConnection === 'reconnecting') &&
        event.connection === 'online';

      if (reconnected && snapshot.accountScopeId !== null) {
        let roomsChanged = false;
        const nextRooms: Record<string, RoomState> = { ...snapshot.rooms };

        for (const room of Object.values(snapshot.rooms)) {
          if (room.access !== 'joined') continue;
          const nextFetches = enqueueCatchupFetch(
            room.fetches,
            room.roomId,
            'reconnect',
            room.newestCursor,
          );
          if (nextFetches !== room.fetches) {
            nextRooms[room.roomId] = { ...room, fetches: nextFetches };
            roomsChanged = true;
          }
        }

        if (roomsChanged) {
          rooms = nextRooms;
        }
      }

      return {
        ...snapshot,
        connection: event.connection,
        rooms,
      };
    }

    case 'room_access_updated': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const existing = snapshot.rooms[event.roomId];

      if (event.access === 'joined') {
        if (existing && existing.access === 'joined') {
          return snapshot;
        }
        const nextGeneration = (existing?.accessGeneration ?? 0) + 1;
        return updateRoom(snapshot, createEmptyRoomState(event.roomId, nextGeneration));
      }

      // revoked / banned / left: wipe all messages, pending sends, fetches, cursors immediately.
      if (
        existing &&
        existing.access === event.access &&
        Object.keys(existing.messagesById).length === 0 &&
        Object.keys(existing.pendingByClientSendId).length === 0 &&
        existing.fetches.length === 0
      ) {
        return snapshot;
      }
      const nextGeneration = (existing?.accessGeneration ?? 0) + 1;
      return updateRoom(snapshot, createClearedRoomState(event.roomId, event.access, nextGeneration));
    }

    case 'page_loaded': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const room = getJoinedRoom(snapshot, event.roomId);
      if (!room) return snapshot;

      const existingIds = new Set(Object.keys(room.messagesById));
      const existingMax = room.newestCursor;

      const nextMessagesById: Record<string, RoomMessage> = { ...room.messagesById };
      const nextPending: Record<string, OptimisticMessage> = { ...room.pendingByClientSendId };
      const nextMessageIdByClientSendId: Record<string, string> = { ...room.messageIdByClientSendId };
      const nextDeleted: Record<string, true> = { ...room.deletedMessageIds };
      const loadedIds = new Set<string>();

      let pendingChanged = false;
      let deletedChanged = false;
      let mapChanged = false;
      let hadOverlapWithExisting = false;
      let pageMin: MessageCursor | undefined;
      let pageMax: MessageCursor | undefined;

      for (const incoming of event.messages) {
        if (!incoming || incoming.roomId !== event.roomId) continue;
        if (!incoming.messageId) continue;

        loadedIds.add(incoming.messageId);
        if (existingIds.has(incoming.messageId)) {
          hadOverlapWithExisting = true;
        }

        const cursor = cursorFromMessage(incoming);
        pageMin = minCursor(pageMin, cursor);
        pageMax = maxCursor(pageMax, cursor);

        if (incoming.deleted) {
          nextDeleted[incoming.messageId] = true;
          deletedChanged = true;
        }

        const isTombstoned = Boolean(nextDeleted[incoming.messageId]);
        const merged = mergePersistedMessage(
          nextMessagesById[incoming.messageId],
          incoming,
          isTombstoned,
        );
        nextMessagesById[incoming.messageId] = merged;

        if (incoming.clientSendId) {
          if (nextPending[incoming.clientSendId]) {
            delete nextPending[incoming.clientSendId];
            pendingChanged = true;
          }
          if (nextMessageIdByClientSendId[incoming.clientSendId] !== incoming.messageId) {
            nextMessageIdByClientSendId[incoming.clientSendId] = incoming.messageId;
            mapChanged = true;
          }
        }
      }

      let nextFetches = pruneResolvedFetchesAfterPage(
        room.fetches,
        loadedIds,
        event.direction,
        event.fetchId,
        pageMin,
        pageMax,
        hadOverlapWithExisting,
        event.hasOlder,
      );

      // Detect disconnected catch-up window: newer/refresh/initial page has no
      // overlap with existing window, starts strictly after existingMax, and
      // the server did not certify that no older messages exist.
      const shouldCheckGap =
        (event.direction === 'newer' ||
          event.direction === 'refresh' ||
          event.direction === 'initial') &&
        existingMax !== undefined &&
        pageMin !== undefined &&
        !hadOverlapWithExisting &&
        event.hasOlder !== false &&
        compareCursors(pageMin, existingMax) > 0;

      if (shouldCheckGap && existingMax && pageMin) {
        nextFetches = enqueueCatchupFetch(nextFetches, room.roomId, 'gap', existingMax, pageMin);
      }

      let nextOldest = room.oldestCursor;
      let nextNewest = room.newestCursor;

      nextOldest = minCursor(nextOldest, minCursor(pageMin, event.oldestCursor));
      nextNewest = maxCursor(nextNewest, maxCursor(pageMax, event.newestCursor));

      let nextHasOlder = room.hasOlder;
      if (event.hasOlder !== undefined) {
        if (
          event.direction === 'initial' ||
          event.direction === 'older' ||
          !room.oldestCursor
        ) {
          nextHasOlder = event.hasOlder;
        } else if (
          pageMin &&
          room.oldestCursor &&
          compareCursors(pageMin, room.oldestCursor) <= 0
        ) {
          nextHasOlder = event.hasOlder;
        }
      }

      return updateRoom(snapshot, {
        ...room,
        messagesById: nextMessagesById,
        pendingByClientSendId: pendingChanged ? nextPending : room.pendingByClientSendId,
        messageIdByClientSendId: mapChanged
          ? nextMessageIdByClientSendId
          : room.messageIdByClientSendId,
        deletedMessageIds: deletedChanged ? nextDeleted : room.deletedMessageIds,
        fetches: nextFetches,
        hasOlder: nextHasOlder,
        ...(nextOldest ? { oldestCursor: nextOldest } : {}),
        ...(nextNewest ? { newestCursor: nextNewest } : {}),
      });
    }

    case 'invalidation_received': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const room = getJoinedRoom(snapshot, event.roomId);
      if (!room) return snapshot;

      // Ignore duplicate invalidation events if eventId was already processed.
      if (event.eventId && room.seenEventIds[event.eventId]) {
        return snapshot;
      }

      // Explicitly read only IDs and kind — NEVER trust any broadcast message body.
      const validIds = dedupeStrings(event.messageIds);
      const nextSeenEventIds = event.eventId
        ? { ...room.seenEventIds, [event.eventId]: true as const }
        : room.seenEventIds;

      if (event.kind === 'deleted') {
        if (validIds.length === 0 && nextSeenEventIds === room.seenEventIds) {
          return snapshot;
        }
        const nextDeleted: Record<string, true> = { ...room.deletedMessageIds };
        const nextMessages: Record<string, RoomMessage> = { ...room.messagesById };
        let messagesChanged = false;
        let deletedChanged = false;

        for (const id of validIds) {
          if (!nextDeleted[id]) {
            nextDeleted[id] = true;
            deletedChanged = true;
          }
          const existing = nextMessages[id];
          if (existing && !existing.deleted) {
            nextMessages[id] = toTombstone(existing);
            messagesChanged = true;
          }
        }

        // Remove any queued message fetches for IDs now known to be deleted.
        const deletedSet = new Set(validIds);
        const nextFetches = room.fetches.flatMap((req) => {
          if (req.kind !== 'messages' || !req.messageIds) return [req];
          const remaining = req.messageIds.filter((id) => !deletedSet.has(id));
          if (remaining.length === 0) return [];
          if (remaining.length === req.messageIds.length) return [req];
          return [{ ...req, messageIds: remaining }];
        });

        return updateRoom(snapshot, {
          ...room,
          messagesById: messagesChanged ? nextMessages : room.messagesById,
          deletedMessageIds: deletedChanged ? nextDeleted : room.deletedMessageIds,
          seenEventIds: nextSeenEventIds,
          fetches: nextFetches,
        });
      }

      // For created/updated/unspecified invalidations, queue an authorized fetch
      // skipping IDs already tombstoned.
      const fetchableIds = validIds.filter((id) => !room.deletedMessageIds[id]);
      const nextFetches = enqueueMessageFetch(room.fetches, room.roomId, fetchableIds);

      if (nextFetches === room.fetches && nextSeenEventIds === room.seenEventIds) {
        return snapshot;
      }

      return updateRoom(snapshot, {
        ...room,
        seenEventIds: nextSeenEventIds,
        fetches: nextFetches,
      });
    }

    case 'send_optimistic': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const room = getJoinedRoom(snapshot, event.roomId);
      if (!room) return snapshot;
      if (!event.clientSendId) return snapshot;

      // Ignore if this clientSendId was already persisted/reconciled.
      if (room.messageIdByClientSendId[event.clientSendId]) {
        return snapshot;
      }

      const existing = room.pendingByClientSendId[event.clientSendId];
      if (existing && existing.status === 'pending') {
        return snapshot;
      }

      const entry: OptimisticMessage = {
        roomId: event.roomId,
        clientSendId: event.clientSendId,
        authorId: event.authorId,
        alias: event.alias,
        body: event.body,
        createdAt: existing?.createdAt ?? event.createdAt,
        status: 'pending',
        attempts: (existing?.attempts ?? 0) + 1,
        ...(event.replyToId !== undefined ? { replyToId: event.replyToId } : {}),
      };

      return updateRoom(snapshot, {
        ...room,
        pendingByClientSendId: {
          ...room.pendingByClientSendId,
          [event.clientSendId]: entry,
        },
      });
    }

    case 'send_failed': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const room = getJoinedRoom(snapshot, event.roomId);
      if (!room) return snapshot;

      if (room.messageIdByClientSendId[event.clientSendId]) {
        return snapshot;
      }

      const existing = room.pendingByClientSendId[event.clientSendId];
      if (!existing) return snapshot;

      return updateRoom(snapshot, {
        ...room,
        pendingByClientSendId: {
          ...room.pendingByClientSendId,
          [event.clientSendId]: {
            ...existing,
            status: 'failed',
            error: event.error,
            retryable: event.retryable ?? true,
          },
        },
      });
    }

    case 'send_retry': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const room = getJoinedRoom(snapshot, event.roomId);
      if (!room) return snapshot;

      if (room.messageIdByClientSendId[event.clientSendId]) {
        return snapshot;
      }

      const existing = room.pendingByClientSendId[event.clientSendId];
      if (!existing || existing.status !== 'failed' || existing.retryable === false) {
        return snapshot;
      }

      const retried: OptimisticMessage = {
        roomId: existing.roomId,
        clientSendId: existing.clientSendId,
        authorId: existing.authorId,
        alias: existing.alias,
        body: existing.body,
        createdAt: existing.createdAt,
        status: 'pending',
        attempts: existing.attempts + 1,
        ...(existing.replyToId !== undefined ? { replyToId: existing.replyToId } : {}),
      };

      return updateRoom(snapshot, {
        ...room,
        pendingByClientSendId: {
          ...room.pendingByClientSendId,
          [event.clientSendId]: retried,
        },
      });
    }

    case 'send_acked': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const room = getJoinedRoom(snapshot, event.roomId);
      if (!room) return snapshot;

      const { message, clientSendId } = event;
      if (!message || message.roomId !== event.roomId || !message.messageId) {
        return snapshot;
      }
      if (message.clientSendId !== undefined && message.clientSendId !== clientSendId) {
        return snapshot;
      }

      const pendingEntry = room.pendingByClientSendId[clientSendId];
      const alreadyReconciledId = room.messageIdByClientSendId[clientSendId];

      // Drop delayed/unsolicited acks when neither an active optimistic send
      // nor an already-reconciled message for clientSendId exists in this room
      // session (prevents resurrection after leave/ban/revoke/logout/switch).
      if (!pendingEntry && !alreadyReconciledId) {
        return snapshot;
      }

      const isTombstoned = Boolean(room.deletedMessageIds[message.messageId] || message.deleted);
      const reconciled = mergePersistedMessage(
        room.messagesById[message.messageId],
        { ...message, clientSendId },
        isTombstoned,
      );

      let nextPending = room.pendingByClientSendId;
      if (pendingEntry) {
        const copy = { ...room.pendingByClientSendId };
        delete copy[clientSendId];
        nextPending = copy;
      }

      const nextMap =
        alreadyReconciledId === message.messageId
          ? room.messageIdByClientSendId
          : { ...room.messageIdByClientSendId, [clientSendId]: message.messageId };

      const nextDeleted =
        message.deleted && !room.deletedMessageIds[message.messageId]
          ? { ...room.deletedMessageIds, [message.messageId]: true as const }
          : room.deletedMessageIds;

      const cursor = cursorFromMessage(reconciled);
      const nextOldest = minCursor(room.oldestCursor, cursor);
      const nextNewest = maxCursor(room.newestCursor, cursor);

      const loadedSet = new Set([message.messageId]);
      const nextFetches = pruneResolvedFetchesAfterPage(
        room.fetches,
        loadedSet,
        'invalidation',
        undefined,
        cursor,
        cursor,
        true,
        undefined,
      );

      return updateRoom(snapshot, {
        ...room,
        messagesById: {
          ...room.messagesById,
          [message.messageId]: reconciled,
        },
        pendingByClientSendId: nextPending,
        messageIdByClientSendId: nextMap,
        deletedMessageIds: nextDeleted,
        fetches: nextFetches,
        ...(nextOldest ? { oldestCursor: nextOldest } : {}),
        ...(nextNewest ? { newestCursor: nextNewest } : {}),
      });
    }

    case 'message_deleted': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const room = getJoinedRoom(snapshot, event.roomId);
      if (!room) return snapshot;

      const existing = room.messagesById[event.messageId];
      const alreadyDeletedFlag = Boolean(room.deletedMessageIds[event.messageId]);
      if (alreadyDeletedFlag && (!existing || existing.deleted)) {
        return snapshot;
      }

      const nextDeleted = alreadyDeletedFlag
        ? room.deletedMessageIds
        : { ...room.deletedMessageIds, [event.messageId]: true as const };

      const nextMessages =
        existing && !existing.deleted
          ? {
              ...room.messagesById,
              [event.messageId]: toTombstone(existing, event.deletedAt),
            }
          : room.messagesById;

      return updateRoom(snapshot, {
        ...room,
        messagesById: nextMessages,
        deletedMessageIds: nextDeleted,
      });
    }

    case 'read_cursor_updated': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const room = getJoinedRoom(snapshot, event.roomId);
      if (!room) return snapshot;

      if (room.unreadCursor && compareCursors(event.cursor, room.unreadCursor) <= 0) {
        return snapshot;
      }

      return updateRoom(snapshot, {
        ...room,
        unreadCursor: cursorFromMessage(event.cursor),
      });
    }

    case 'member_muted': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const nextMuted = addAuthorFlag(snapshot.mutedAuthorIds, event.authorId);
      return nextMuted === snapshot.mutedAuthorIds
        ? snapshot
        : { ...snapshot, mutedAuthorIds: nextMuted };
    }

    case 'member_unmuted': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const nextMuted = removeAuthorFlag(snapshot.mutedAuthorIds, event.authorId);
      return nextMuted === snapshot.mutedAuthorIds
        ? snapshot
        : { ...snapshot, mutedAuthorIds: nextMuted };
    }

    case 'member_blocked': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const nextBlocked = addAuthorFlag(snapshot.blockedAuthorIds, event.authorId);
      return nextBlocked === snapshot.blockedAuthorIds
        ? snapshot
        : { ...snapshot, blockedAuthorIds: nextBlocked };
    }

    case 'member_unblocked': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const nextBlocked = removeAuthorFlag(snapshot.blockedAuthorIds, event.authorId);
      return nextBlocked === snapshot.blockedAuthorIds
        ? snapshot
        : { ...snapshot, blockedAuthorIds: nextBlocked };
    }

    case 'older_history_requested': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const room = getJoinedRoom(snapshot, event.roomId);
      if (!room || !room.hasOlder || !room.oldestCursor) return snapshot;

      const nextFetches = enqueueOlderPageFetch(room.fetches, room.roomId, room.oldestCursor);
      return nextFetches === room.fetches
        ? snapshot
        : updateRoom(snapshot, { ...room, fetches: nextFetches });
    }

    case 'fetch_started': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const room = getJoinedRoom(snapshot, event.roomId);
      if (!room) return snapshot;

      let changed = false;
      const nextFetches = room.fetches.map((req) => {
        if (req.id !== event.fetchId) return req;
        changed = true;
        return {
          ...req,
          status: 'in_flight' as const,
          attempts: req.attempts + 1,
        };
      });

      return changed ? updateRoom(snapshot, { ...room, fetches: nextFetches }) : snapshot;
    }

    case 'fetch_failed': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const room = getJoinedRoom(snapshot, event.roomId);
      if (!room) return snapshot;

      let changed = false;
      const nextFetches = room.fetches.map((req) => {
        if (req.id !== event.fetchId) return req;
        changed = true;
        return {
          ...req,
          status: 'failed' as const,
          lastError: event.error,
          retryable: event.retryable ?? true,
        };
      });

      return changed ? updateRoom(snapshot, { ...room, fetches: nextFetches }) : snapshot;
    }

    case 'fetch_completed': {
      if (!isScopeAllowed(snapshot, event)) return snapshot;
      const room = getJoinedRoom(snapshot, event.roomId);
      if (!room) return snapshot;

      const nextFetches = removeFetchById(room.fetches, event.fetchId);
      return nextFetches === room.fetches
        ? snapshot
        : updateRoom(snapshot, { ...room, fetches: nextFetches });
    }
  }
}

/**
 * Returns all authorized fetch requests that should be dispatched next:
 * queued requests and retryable failed requests for currently joined rooms.
 * Never includes in-flight, non-retryable failed, revoked/banned/left rooms,
 * or fetches when logged out.
 */
export function pendingFetches(snapshot: RoomSnapshot): FetchRequest[] {
  if (snapshot.accountScopeId === null) {
    return [];
  }

  const out: FetchRequest[] = [];
  const roomIds = Object.keys(snapshot.rooms).sort();

  for (const roomId of roomIds) {
    const room = snapshot.rooms[roomId];
    if (!room || room.access !== 'joined') continue;
    for (const req of room.fetches) {
      if (req.status === 'queued' || (req.status === 'failed' && req.retryable !== false)) {
        out.push(req);
      }
    }
  }

  return out;
}
