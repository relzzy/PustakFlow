export type RoomAccessStatus = 'joined' | 'revoked' | 'banned' | 'left';

export type ConnectionState = 'online' | 'reconnecting' | 'offline';

export type SendStatus = 'pending' | 'sent' | 'failed';

export type InvalidationKind = 'created' | 'updated' | 'deleted';

export type PageDirection = 'initial' | 'older' | 'newer' | 'refresh' | 'invalidation';

export type FetchKind = 'messages' | 'catchup' | 'older_page';

export type FetchReason = 'invalidation' | 'reconnect' | 'gap' | 'history';

export type FetchStatus = 'queued' | 'in_flight' | 'failed';

/**
 * Deterministic ordering cursor based on server timestamp and stable message ID.
 */
export interface MessageCursor {
  readonly serverTimestamp: string;
  readonly messageId: string;
}

/**
 * Authoritative persisted message record received from server history fetches
 * or send acknowledgements. Never populated from broadcast invalidations.
 */
export interface PersistedRoomMessage {
  readonly roomId: string;
  readonly messageId: string;
  readonly authorId: string;
  readonly alias: string;
  readonly body?: string;
  readonly serverTimestamp: string;
  readonly replyToId?: string;
  readonly clientSendId?: string;
  readonly deleted?: boolean;
  readonly deletedAt?: string;
}

/**
 * Stored server message inside a room snapshot. Deleted messages retain only
 * tombstone metadata so reply links and ordering remain safe without keeping
 * deleted message content.
 */
export interface RoomMessage {
  readonly roomId: string;
  readonly messageId: string;
  readonly authorId: string;
  readonly alias: string;
  readonly body?: string;
  readonly serverTimestamp: string;
  readonly replyToId?: string;
  readonly clientSendId?: string;
  readonly deleted: boolean;
  readonly deletedAt?: string;
  readonly sendStatus: 'sent';
}

/**
 * Client-side optimistic message keyed by clientSendId until reconciled with
 * an authoritative persisted message or wiped on access loss / logout.
 */
export interface OptimisticMessage {
  readonly roomId: string;
  readonly clientSendId: string;
  readonly authorId: string;
  readonly alias: string;
  readonly body: string;
  readonly replyToId?: string;
  readonly createdAt: string;
  readonly status: 'pending' | 'failed';
  readonly attempts: number;
  readonly error?: string;
  readonly retryable?: boolean;
}

export interface FetchRequest {
  readonly id: string;
  readonly roomId: string;
  readonly kind: FetchKind;
  readonly messageIds?: readonly string[];
  readonly afterCursor?: MessageCursor;
  readonly beforeCursor?: MessageCursor;
  readonly reason: FetchReason;
  readonly status: FetchStatus;
  readonly attempts: number;
  readonly lastError?: string;
  readonly retryable?: boolean;
}

export interface RoomState {
  readonly roomId: string;
  readonly access: RoomAccessStatus;
  readonly accessGeneration: number;
  readonly messagesById: Readonly<Record<string, RoomMessage>>;
  readonly pendingByClientSendId: Readonly<Record<string, OptimisticMessage>>;
  readonly messageIdByClientSendId: Readonly<Record<string, string>>;
  readonly deletedMessageIds: Readonly<Record<string, true>>;
  readonly seenEventIds: Readonly<Record<string, true>>;
  readonly fetches: readonly FetchRequest[];
  readonly hasOlder: boolean;
  readonly oldestCursor?: MessageCursor;
  readonly newestCursor?: MessageCursor;
  readonly unreadCursor?: MessageCursor;
}

export interface RoomSnapshot {
  readonly accountScopeId: string | null;
  readonly sessionGeneration: number;
  readonly connection: ConnectionState;
  readonly rooms: Readonly<Record<string, RoomState>>;
  readonly mutedAuthorIds: Readonly<Record<string, true>>;
  readonly blockedAuthorIds: Readonly<Record<string, true>>;
}

interface EventScopeGuard {
  readonly accountScopeId?: string | null;
  readonly sessionGeneration?: number;
}

export type RoomEvent =
  | {
      readonly type: 'session_changed';
      readonly accountScopeId: string | null;
    }
  | (EventScopeGuard & {
      readonly type: 'room_access_updated';
      readonly roomId: string;
      readonly access: RoomAccessStatus;
    })
  | (EventScopeGuard & {
      readonly type: 'page_loaded';
      readonly roomId: string;
      readonly direction: PageDirection;
      readonly messages: readonly PersistedRoomMessage[];
      readonly hasOlder?: boolean;
      readonly oldestCursor?: MessageCursor;
      readonly newestCursor?: MessageCursor;
      readonly fetchId?: string;
    })
  | (EventScopeGuard & {
      readonly type: 'invalidation_received';
      readonly roomId: string;
      readonly messageIds: readonly string[];
      readonly kind?: InvalidationKind;
      readonly eventId?: string;
    })
  | (EventScopeGuard & {
      readonly type: 'send_optimistic';
      readonly roomId: string;
      readonly clientSendId: string;
      readonly authorId: string;
      readonly alias: string;
      readonly body: string;
      readonly createdAt: string;
      readonly replyToId?: string;
    })
  | (EventScopeGuard & {
      readonly type: 'send_failed';
      readonly roomId: string;
      readonly clientSendId: string;
      readonly error: string;
      readonly retryable?: boolean;
    })
  | (EventScopeGuard & {
      readonly type: 'send_retry';
      readonly roomId: string;
      readonly clientSendId: string;
    })
  | (EventScopeGuard & {
      readonly type: 'send_acked';
      readonly roomId: string;
      readonly clientSendId: string;
      readonly message: PersistedRoomMessage;
    })
  | (EventScopeGuard & {
      readonly type: 'message_deleted';
      readonly roomId: string;
      readonly messageId: string;
      readonly deletedAt?: string;
    })
  | (EventScopeGuard & {
      readonly type: 'read_cursor_updated';
      readonly roomId: string;
      readonly cursor: MessageCursor;
    })
  | (EventScopeGuard & {
      readonly type: 'member_muted';
      readonly authorId: string;
    })
  | (EventScopeGuard & {
      readonly type: 'member_unmuted';
      readonly authorId: string;
    })
  | (EventScopeGuard & {
      readonly type: 'member_blocked';
      readonly authorId: string;
    })
  | (EventScopeGuard & {
      readonly type: 'member_unblocked';
      readonly authorId: string;
    })
  | {
      readonly type: 'connection_changed';
      readonly connection: ConnectionState;
    }
  | (EventScopeGuard & {
      readonly type: 'older_history_requested';
      readonly roomId: string;
    })
  | (EventScopeGuard & {
      readonly type: 'fetch_started';
      readonly roomId: string;
      readonly fetchId: string;
    })
  | (EventScopeGuard & {
      readonly type: 'fetch_failed';
      readonly roomId: string;
      readonly fetchId: string;
      readonly error: string;
      readonly retryable?: boolean;
    })
  | (EventScopeGuard & {
      readonly type: 'fetch_completed';
      readonly roomId: string;
      readonly fetchId: string;
    });

export interface ReplyTargetSummary {
  readonly messageId: string;
  readonly status: 'available' | 'deleted' | 'blocked' | 'missing';
  readonly alias?: string;
}

export interface VisiblePersistedMessage {
  readonly kind: 'persisted';
  readonly roomId: string;
  readonly messageId: string;
  readonly authorId: string;
  readonly alias: string;
  readonly body?: string;
  readonly serverTimestamp: string;
  readonly replyToId?: string;
  readonly replyTarget?: ReplyTargetSummary;
  readonly clientSendId?: string;
  readonly deleted: boolean;
  readonly deletedAt?: string;
  readonly sendStatus: 'sent';
  readonly muted: boolean;
}

export interface VisibleOptimisticMessage {
  readonly kind: 'optimistic';
  readonly roomId: string;
  readonly clientSendId: string;
  readonly authorId: string;
  readonly alias: string;
  readonly body: string;
  readonly createdAt: string;
  readonly replyToId?: string;
  readonly replyTarget?: ReplyTargetSummary;
  readonly sendStatus: 'pending' | 'failed';
  readonly attempts: number;
  readonly error?: string;
  readonly retryable?: boolean;
}

export type VisibleMessage = VisiblePersistedMessage | VisibleOptimisticMessage;

export interface SelectVisibleMessagesOptions {
  readonly includeDeleted?: boolean;
  readonly hideMuted?: boolean;
  readonly includeOptimistic?: boolean;
}

export interface SelectUnreadCountOptions {
  readonly excludeAuthorId?: string;
  readonly excludeMuted?: boolean;
}
