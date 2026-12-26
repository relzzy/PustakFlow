export const MAX_SHARE_QUESTION_CHARS = 500;
export const MAX_SHARE_EXCERPT_CHARS = 300;

export const ALLOWED_SHARE_PAYLOAD_KEYS = [
  'roomId',
  'parentId',
  'question',
  'approvedExcerpt',
  'clientSendId',
] as const;

export type AllowedSharePayloadKey = (typeof ALLOWED_SHARE_PAYLOAD_KEYS)[number];

/**
 * Keys that must never leave the reader in a room-share payload.
 * Exported for reuse by host allowlist tests (Codex CHE-37 / CHE-40).
 */
export const FORBIDDEN_SHARE_KEYS = [
  'docId',
  'documentId',
  'sourceId',
  'bookId',
  'fileName',
  'filename',
  'fileSize',
  'fileHash',
  'mimeType',
  'filePath',
  'fileUrl',
  'blob',
  'title',
  'docTitle',
  'bookTitle',
  'author',
  'score',
  'scores',
  'quizScore',
  'mastery',
  'accuracy',
  'grade',
  'feedback',
  'privateFeedback',
  'privateNote',
  'correction',
  'misconception',
  'weakConcept',
  'assistantHistory',
  'conversation',
  'turns',
  'smritiResult',
  'citations',
  'userId',
  'accountId',
  'email',
  'userEmail',
  'legalName',
  'fullName',
  'realName',
  'displayName',
  'alias',
  'revision',
  'page',
  'blockId',
  'start',
  'end',
] as const;

export type RoomShareAccessState =
  | 'available'
  | 'joined'
  | 'invite-required'
  | 'revoked'
  | 'banned'
  | 'inaccessible';

export type RoomShareConnectionState = 'online' | 'reconnecting' | 'offline';

export type RoomShareSubmitState = 'idle' | 'submitting' | 'sent' | 'failed';

export type RoomShareDestination = {
  roomId: string;
  label: string;
  eligibilityLabel: string;
  eligible: boolean;
  joined: boolean;
  accessState: RoomShareAccessState;
  allowQuotes?: boolean;
};

/**
 * Local-only selection descriptor used to detect stale excerpts before preview.
 * None of these metadata fields (docId, revision, page, offsets) are ever emitted
 * in the room share payload.
 */
export type RoomShareSelectionSnapshot = {
  docId: string;
  revision: string;
  text: string;
  page?: number;
  start?: number;
  end?: number;
};

/**
 * The exact, strictly allowlisted payload emitted by Ask my room (CHE-36).
 */
export type RoomSharePayload = {
  roomId: string;
  parentId?: string;
  question: string;
  approvedExcerpt?: string;
  clientSendId: string;
};

export type BuildSharePayloadInput = {
  roomId: string;
  parentId?: string | null;
  question: string;
  clientSendId: string;
  /** Must be explicitly true to include a short quote; defaults to false. */
  includeQuote?: boolean;
  /** Must be explicitly granted by the reader and room policy. */
  quotePermissionGranted?: boolean;
  /** Must be explicitly confirmed against a fresh preview. */
  previewConfirmed?: boolean;
  /** Current selection in the reader (used only for freshness check). */
  currentSelection?: RoomShareSelectionSnapshot | null;
  /** Selection snapshot captured when the preview was generated. */
  previewSelection?: RoomShareSelectionSnapshot | null;
  /** Candidate quote text (truncated/validated before inclusion). */
  excerpt?: string | null;
};

export type BuildSharePayloadResult =
  | { ok: true; payload: RoomSharePayload }
  | { ok: false; reason: string; code: ShareValidationErrorCode };

export type ShareValidationErrorCode =
  | 'missing_room'
  | 'missing_client_send_id'
  | 'empty_question'
  | 'question_too_long'
  | 'quote_permission_required'
  | 'quote_empty'
  | 'quote_too_long'
  | 'stale_selection'
  | 'preview_required';

export type RoomShareReply = {
  messageId: string;
  roomId: string;
  authorAlias: string;
  body: string;
  serverTimestamp: string;
  /** Explicitly peer-authored discussion; never checked book evidence. */
  evidenceKind: 'peer_reply';
  bookmarked?: boolean;
};

export type RoomShareStep = 'compose' | 'preview';

export type RoomShareProps = {
  /** Eligible (and status-tagged) destinations owned by the host. */
  destinations: readonly RoomShareDestination[];
  /** Currently selected destination room ID. */
  selectedRoomId: string | null;
  /** Optional parent message ID when replying in a thread. */
  parentId?: string;
  /** Controlled editable question text. */
  question: string;
  /** Stable idempotency key retained across retries by the host. */
  clientSendId: string;
  /** Defaults to false (question alone). */
  includeQuote: boolean;
  /** Explicit per-share permission to attach a short excerpt. */
  quotePermissionGranted: boolean;
  /** Current reader selection (kept local; never emitted directly). */
  currentSelection?: RoomShareSelectionSnapshot | null;
  /** Selection snapshot that the reader last previewed. */
  previewSelection?: RoomShareSelectionSnapshot | null;
  /** Current step controlled by the host ('compose' or 'preview'). */
  step: RoomShareStep;
  /** True when the reader has reviewed and confirmed the current final preview. */
  previewConfirmed: boolean;
  /** Network connectivity state owned by the host. */
  connectionState: RoomShareConnectionState;
  /** Submission lifecycle state owned by the host. */
  submitState?: RoomShareSubmitState;
  /** User-safe error message when submission fails. */
  errorMessage?: string | null;
  /** Optional peer replies to display distinctly from checked book evidence. */
  replies?: readonly RoomShareReply[];
  /** True if the active account/room access changed and needs re-check. */
  accessRevoked?: boolean;
  onSelectDestination: (roomId: string) => void;
  onQuestionChange: (question: string) => void;
  onToggleIncludeQuote: (include: boolean) => void;
  onToggleQuotePermission: (granted: boolean) => void;
  onRefreshPreview: () => void;
  onConfirmPreview: (confirmed: boolean) => void;
  onStepChange: (step: RoomShareStep) => void;
  onSubmit: (payload: RoomSharePayload) => void;
  onRetry?: (payload: RoomSharePayload) => void;
  onCancel: () => void;
  onBack?: () => void;
  /** Emitted when the reader bookmarks a helpful peer reply locally. */
  onBookmarkReply?: (reply: RoomShareReply) => void;
};
