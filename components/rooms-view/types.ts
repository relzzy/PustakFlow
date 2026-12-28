import type { RoomAttachmentSummary } from '@/lib/rooms-transport';

export type RoomConnectionState = 'online' | 'reconnecting' | 'offline';

export type RoomAccessState =
  | 'available'
  | 'joined'
  | 'invite-required'
  | 'revoked'
  | 'banned'
  | 'inaccessible';

export type RoomMessageStatus = 'pending' | 'sent' | 'failed';

export type RoomUnreadCursor = {
  serverTimestamp: string;
  messageId: string;
};

export type RoomMemberState = {
  roomId: string;
  alias?: string;
  joined: boolean;
  following: boolean;
  muted: boolean;
  blockedAuthorIds: readonly string[];
  mutedAuthorIds?: readonly string[];
  accessState?: RoomAccessState;
  unreadCursor?: RoomUnreadCursor;
  slowModeRemainingSeconds?: number;
  slowModeUntil?: string;
  statusNote?: string;
};

export type RoomSummary = {
  roomId: string;
  title: string;
  subject?: string;
  topicSummary: string;
  rules: readonly string[];
  eligibilityLabel: string;
  inviteRequired?: boolean;
  eligible: boolean;
  joined: boolean;
  accessState: RoomAccessState;
  unreadCount?: number;
  unreadCursor?: RoomUnreadCursor;
  muted?: boolean;
  following?: boolean;
  slowModeSeconds?: number;
  hasOlder?: boolean;
  loadingOlder?: boolean;
  memberCount?: number;
  suggestedAlias?: string;
};

export type RoomMessage = {
  roomId: string;
  messageId: string;
  clientSendId: string;
  authorId: string;
  alias: string;
  body: string;
  serverTimestamp: string;
  replyToId?: string;
  status?: RoomMessageStatus;
  deleted?: boolean;
  isSelf?: boolean;
  errorMessage?: string;
  attachments?: readonly RoomAttachmentSummary[];
};

export type RoomJoinIntent = {
  roomId: string;
  alias: string;
  inviteCode?: string;
};

export type RoomSendIntent = {
  roomId: string;
  clientSendId: string;
  body: string;
  replyToId?: string;
  attachmentIds?: readonly string[];
};

export type RoomRetryIntent = {
  roomId: string;
  clientSendId: string;
};

export type RoomAcknowledgeIntent = {
  roomId: string;
  cursor: RoomUnreadCursor;
};

export type RoomReportReason =
  | 'harassment'
  | 'spam'
  | 'privacy'
  | 'off-topic'
  | 'unsafe-content'
  | 'other';

export type RoomReportIntent = {
  roomId: string;
  messageId?: string;
  authorId: string;
  reason: string;
  note?: string;
};

export type RoomsBusyState = {
  joiningRoomId?: string;
  sending?: boolean;
  fetchingOlder?: boolean;
  leaving?: boolean;
  muting?: boolean;
  following?: boolean;
  blockingAuthorId?: string;
  reporting?: boolean;
  uploadingAttachment?: boolean;
};

export type RoomsProps = {
  /** Changes when the signed-in account changes; clears local drafts, replies, confirmations, and reports. */
  scopeKey?: string;
  /** Optional current room alias suggestion (must be a pseudonymous alias, never a legal name or email). */
  accountAlias?: string;
  rooms: readonly RoomSummary[];
  activeRoomId?: string;
  messages: readonly RoomMessage[];
  memberState?: RoomMemberState;
  connectionState: RoomConnectionState;
  /** Optional explicit clock timestamp (ISO-8601 UTC or epoch ms) for deterministic slow-mode formatting. */
  now?: string | number;
  /** Safe local reading fallback link when no rooms are eligible or joined. */
  localLibraryHref?: string;
  /** Optional accessible status message supplied by the controller. */
  statusMessage?: string;
  /** Optional accessible error message supplied by the controller. */
  errorMessage?: string;
  busy?: RoomsBusyState;
  /** Optional clientSendId factory for deterministic optimistic send retries. */
  createClientSendId?: () => string;
  /** Optional pending uploaded attachments staged for the next message. */
  pendingAttachments?: readonly RoomAttachmentSummary[];
  /** Optional upload error shown inside the composer. */
  uploadError?: string;
  /** When true, opens the user's single track-assigned room directly without a room switcher sidebar. */
  assignedMode?: boolean;
  /** Optional subtitle shown in the Rooms header (e.g. assigned track label). */
  headerSubtitle?: string;
  /** Optional action link rendered next to the header (e.g. Change track in Profile). */
  changeTrackHref?: string;
  onUploadAttachment?: (roomId: string, file: File) => void;
  onRemovePendingAttachment?: (attachmentId: string) => void;
  onSelectRoom: (roomId: string) => void;
  onJoin: (intent: RoomJoinIntent) => void;
  onSend: (intent: RoomSendIntent) => void;
  onRetry: (intent: RoomRetryIntent) => void;
  onFetchOlder: (roomId: string) => void;
  onAcknowledge: (intent: RoomAcknowledgeIntent) => void;
  onFollow: (roomId: string, following: boolean) => void;
  onMute: (roomId: string, muted: boolean) => void;
  onLeave: (roomId: string) => void;
  onBlock: (roomId: string, authorId: string) => void;
  onReport: (intent: RoomReportIntent) => void;
};
