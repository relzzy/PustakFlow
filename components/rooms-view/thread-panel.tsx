'use client';

import { useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCheck,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  Flag,
  History,
  Image as ImageIcon,
  Paperclip,
  Reply,
  RotateCcw,
  Send,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import {
  MAX_ATTACHMENTS_PER_MESSAGE,
  formatByteSize,
  type RoomAttachmentSummary,
} from '@/lib/rooms-transport';
import {
  MAX_MESSAGE_LENGTH,
  calculateUnreadCount,
  canPostInRoom,
  computeSlowModeRemainingSeconds,
  detectContactSharingWarning,
  formatMessageTimestamp,
  formatReplyPreviewText,
  formatSlowModeDuration,
  generateClientSendId,
  getLatestReadableCursor,
  isAfterCursor,
  isRestrictedAccessState,
  lookupReplyTarget,
  sanitizeDisplayAlias,
  sortAndDeduplicateMessages,
  validateMessageBody,
} from '@/lib/rooms-view';
import { InlineReportForm, ParticipantControls } from './participant-controls';
import type {
  RoomAcknowledgeIntent,
  RoomConnectionState,
  RoomMemberState,
  RoomMessage,
  RoomReportIntent,
  RoomRetryIntent,
  RoomSendIntent,
  RoomSummary,
  RoomsBusyState,
} from './types';

function restrictedBannerCopy(accessState: RoomSummary['accessState']): string | undefined {
  if (accessState === 'banned') {
    return 'Your access to this room has been banned. Messaging and room actions are disabled.';
  }
  if (accessState === 'revoked') {
    return 'Your membership in this room was revoked. Messaging and room actions are disabled.';
  }
  if (accessState === 'inaccessible') {
    return 'This room is currently inaccessible. Messaging is disabled.';
  }
  return undefined;
}

export function ThreadPanel({
  room,
  messages,
  memberState,
  connectionState,
  now,
  busy,
  createClientSendId,
  pendingAttachments,
  uploadError,
  onUploadAttachment,
  onRemovePendingAttachment,
  onSend,
  onRetry,
  onFetchOlder,
  onAcknowledge,
  onFollow,
  onMute,
  onLeave,
  onBlock,
  onReport,
  onAnnounce,
}: {
  room: RoomSummary;
  messages: readonly RoomMessage[];
  memberState?: RoomMemberState;
  connectionState: RoomConnectionState;
  now?: string | number;
  busy?: RoomsBusyState;
  createClientSendId?: () => string;
  pendingAttachments?: readonly RoomAttachmentSummary[];
  uploadError?: string;
  onUploadAttachment?: (roomId: string, file: File) => void;
  onRemovePendingAttachment?: (attachmentId: string) => void;
  onSend: (intent: RoomSendIntent) => void;
  onRetry: (intent: RoomRetryIntent) => void;
  onFetchOlder: (roomId: string) => void;
  onAcknowledge: (intent: RoomAcknowledgeIntent) => void;
  onFollow: (roomId: string, following: boolean) => void;
  onMute: (roomId: string, muted: boolean) => void;
  onLeave: (roomId: string) => void;
  onBlock: (roomId: string, authorId: string) => void;
  onReport: (intent: RoomReportIntent) => void;
  onAnnounce: (message: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState<string | undefined>(undefined);
  const [replyToId, setReplyToId] = useState<string | undefined>(undefined);
  const [confirmBlock, setConfirmBlock] = useState<{ authorId: string; alias: string } | undefined>(
    undefined,
  );
  const [reportingMessage, setReportingMessage] = useState<
    { messageId: string; authorId: string; alias: string } | undefined
  >(undefined);
  const [revealedMutedIds, setRevealedMutedIds] = useState<ReadonlySet<string>>(() => new Set());

  const streamRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollAnchorRef = useRef<{
    scrollHeight: number;
    scrollTop: number;
    firstMessageId?: string;
  } | null>(null);

  const orderedMessages = useMemo(
    () => sortAndDeduplicateMessages(messages, room.roomId),
    [messages, room.roomId],
  );

  const blockedAuthorIds = useMemo(
    () => new Set(memberState?.blockedAuthorIds ?? []),
    [memberState?.blockedAuthorIds],
  );
  const mutedAuthorIds = useMemo(
    () => new Set(memberState?.mutedAuthorIds ?? []),
    [memberState?.mutedAuthorIds],
  );

  const effectiveAccess = memberState?.accessState ?? room.accessState;
  const restricted = isRestrictedAccessState(effectiveAccess);
  const restrictedMessage = restrictedBannerCopy(effectiveAccess);
  const following = memberState ? memberState.following : Boolean(room.following);
  const muted = memberState ? memberState.muted : Boolean(room.muted);
  const effectiveCursor = memberState?.unreadCursor ?? room.unreadCursor;
  const latestCursor = useMemo(() => getLatestReadableCursor(orderedMessages), [orderedMessages]);

  const computedUnread = useMemo(
    () =>
      calculateUnreadCount(orderedMessages, effectiveCursor, {
        blockedAuthorIds: memberState?.blockedAuthorIds,
      }),
    [orderedMessages, effectiveCursor, memberState?.blockedAuthorIds],
  );

  const canAcknowledge =
    !restricted &&
    Boolean(
      latestCursor && (!effectiveCursor || isAfterCursor(latestCursor, effectiveCursor)),
    );

  const slowModeRemaining = computeSlowModeRemainingSeconds(memberState, now);
  const slowModeText = formatSlowModeDuration(slowModeRemaining);
  const composerEnabled = canPostInRoom({
    room,
    memberState,
    connectionState,
    slowModeSeconds: slowModeRemaining,
    sending: busy?.sending,
  });

  const activeReplyTarget = useMemo(
    () => lookupReplyTarget(orderedMessages, replyToId),
    [orderedMessages, replyToId],
  );
  const contactWarning = useMemo(() => detectContactSharingWarning(draft), [draft]);
  const loadingOlder = Boolean(busy?.fetchingOlder || room.loadingOlder);

  // Preserve scroll position when older messages are prepended above the viewport.
  useLayoutEffect(() => {
    const anchor = scrollAnchorRef.current;
    const container = streamRef.current;
    if (!anchor || !container) return;

    const currentFirstId = orderedMessages[0]?.messageId;
    if (currentFirstId && currentFirstId !== anchor.firstMessageId) {
      const delta = container.scrollHeight - anchor.scrollHeight;
      if (delta > 0) {
        container.scrollTop = anchor.scrollTop + delta;
      }
      scrollAnchorRef.current = null;
    } else if (!loadingOlder) {
      scrollAnchorRef.current = null;
    }
  }, [orderedMessages, loadingOlder]);

  function handleLoadOlder() {
    const container = streamRef.current;
    if (container) {
      scrollAnchorRef.current = {
        scrollHeight: container.scrollHeight,
        scrollTop: container.scrollTop,
        firstMessageId: orderedMessages[0]?.messageId,
      };
    }
    onFetchOlder(room.roomId);
    onAnnounce('Loading older messages.');
  }

  function handleToggleRevealMuted(messageId: string) {
    setRevealedMutedIds((prev) => {
      const next = new Set(prev);
      if (next.has(messageId)) {
        next.delete(messageId);
      } else {
        next.add(messageId);
      }
      return next;
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!composerEnabled) return;
    const attachmentIds = (pendingAttachments ?? []).map((a) => a.id);
    let bodyValue = '';
    if (draft.trim().length > 0 || attachmentIds.length === 0) {
      const result = validateMessageBody(draft);
      if (!result.ok) {
        setDraftError(result.reason);
        onAnnounce(result.reason);
        return;
      }
      bodyValue = result.value;
    }
    const idFactory = createClientSendId ?? generateClientSendId;
    const clientSendId = idFactory();
    onSend({
      roomId: room.roomId,
      clientSendId,
      body: bodyValue,
      ...(replyToId ? { replyToId } : {}),
      ...(attachmentIds.length > 0 ? { attachmentIds } : {}),
    });
    setDraft('');
    setDraftError(undefined);
    setReplyToId(undefined);
    onAnnounce('Sending message.');
  }

  const displayAlias = memberState?.alias
    ? sanitizeDisplayAlias(memberState.alias)
    : undefined;
  const charCount = Array.from(draft).length;

  return (
    <section className="pf-rooms-card pf-rooms-thread-card" aria-label={`Room: ${room.title}`}>
      <header className="pf-rooms-thread-head">
        <div className="pf-rooms-thread-top">
          <div className="pf-rooms-thread-titles">
            <div className="pf-rooms-preview-meta">
              {room.subject && (
                <span className="pf-rooms-chip" data-tone="primary" dir="auto">
                  {room.subject}
                </span>
              )}
              {displayAlias && (
                <span className="pf-rooms-chip">
                  Posting as <strong dir="auto">{displayAlias}</strong>
                </span>
              )}
              {typeof room.slowModeSeconds === 'number' && room.slowModeSeconds > 0 && (
                <span className="pf-rooms-chip">
                  <Clock size={12} aria-hidden="true" />
                  Slow mode · {room.slowModeSeconds}s
                </span>
              )}
              {computedUnread > 0 && (
                <span className="pf-rooms-unread" aria-label={`${computedUnread} unread messages`}>
                  {computedUnread}
                </span>
              )}
            </div>
            <h2 dir="auto">{room.title}</h2>
            <p dir="auto">{room.topicSummary}</p>
          </div>

          <ParticipantControls
            roomId={room.roomId}
            roomTitle={room.title}
            following={following}
            muted={muted}
            restricted={restricted}
            busyFollowing={busy?.following}
            busyMuting={busy?.muting}
            busyLeaving={busy?.leaving}
            onFollow={onFollow}
            onMute={onMute}
            onLeave={onLeave}
            onAnnounce={onAnnounce}
          />
        </div>
      </header>

      <div className="pf-rooms-thread-status">
        {restrictedMessage && (
          <div className="pf-rooms-banner" data-tone="danger">
            <ShieldAlert size={18} aria-hidden="true" />
            <span>{restrictedMessage}</span>
          </div>
        )}

        {memberState?.statusNote && (
          <div className="pf-rooms-banner" data-tone="info">
            <AlertCircle size={18} aria-hidden="true" />
            <span dir="auto">{memberState.statusNote}</span>
          </div>
        )}

        {connectionState !== 'online' && !restricted && (
          <div className="pf-rooms-banner" data-tone="warn">
            <WifiOff size={18} aria-hidden="true" />
            <span>
              {connectionState === 'reconnecting'
                ? 'Reconnecting to the room… sending is paused until the connection returns.'
                : 'You are offline. New messages will load once you reconnect.'}
            </span>
          </div>
        )}

        {slowModeRemaining > 0 && !restricted && (
          <div className="pf-rooms-banner" data-tone="info">
            <Clock size={18} aria-hidden="true" />
            <span>Slow mode active — you can post again in {slowModeText}.</span>
          </div>
        )}
      </div>

      <div className="pf-rooms-stream-wrap">
        {(room.hasOlder || canAcknowledge) && (
          <div className="pf-rooms-older-row">
            {room.hasOlder ? (
              <button
                type="button"
                className="pf-rooms-btn pf-rooms-btn-sm"
                data-variant="outline"
                disabled={loadingOlder || connectionState === 'offline'}
                onClick={handleLoadOlder}
              >
                <History size={16} aria-hidden="true" />
                {loadingOlder ? 'Loading older messages…' : 'Load older messages'}
              </button>
            ) : (
              <span />
            )}

            {canAcknowledge && latestCursor && (
              <button
                type="button"
                className="pf-rooms-btn pf-rooms-btn-sm"
                data-variant="quiet"
                onClick={() => {
                  onAcknowledge({ roomId: room.roomId, cursor: latestCursor });
                  onAnnounce('Marked messages as read.');
                }}
              >
                <CheckCheck size={16} aria-hidden="true" />
                Mark read
              </button>
            )}
          </div>
        )}

        <div
          ref={streamRef}
          className="pf-rooms-stream"
          role="log"
          aria-label="Room messages"
          aria-live="off"
          aria-relevant="additions"
        >
          {orderedMessages.length === 0 ? (
            <div className="pf-rooms-stream-empty">
              No messages in this room yet. Share a question or note from the passage you are
              reading.
            </div>
          ) : (
            orderedMessages.map((message) => {
              const safeAlias = sanitizeDisplayAlias(message.alias);
              const isDeleted = Boolean(message.deleted);
              const isBlocked = !isDeleted && !message.isSelf && blockedAuthorIds.has(message.authorId);
              const isAuthorMuted =
                !isDeleted && !isBlocked && !message.isSelf && mutedAuthorIds.has(message.authorId);
              const isRevealed = isAuthorMuted && revealedMutedIds.has(message.messageId);
              const status = message.status ?? 'sent';
              const isFailed = status === 'failed';
              const isPending = status === 'pending';
              const replyTarget = lookupReplyTarget(orderedMessages, message.replyToId);
              const showReplyQuote = Boolean(message.replyToId);
              const showBody = !isDeleted && !isBlocked && (!isAuthorMuted || isRevealed);
              const isReportingThis = reportingMessage?.messageId === message.messageId;
              const isConfirmingBlockThis =
                confirmBlock?.authorId === message.authorId && !message.isSelf;

              return (
                <article
                  key={message.messageId || message.clientSendId}
                  className="pf-rooms-message"
                  data-self={message.isSelf ? 'true' : undefined}
                  data-failed={isFailed ? 'true' : undefined}
                  data-deleted={isDeleted ? 'true' : undefined}
                  data-muted={isBlocked || (isAuthorMuted && !isRevealed) ? 'true' : undefined}
                >
                  <div className="pf-rooms-msg-head">
                    <div className="pf-rooms-msg-author-row">
                      <span className="pf-rooms-alias" dir="auto">
                        {isDeleted ? 'Deleted message' : safeAlias}
                      </span>
                      {message.isSelf && !isDeleted && (
                        <span className="pf-rooms-chip" data-tone="primary">
                          You
                        </span>
                      )}
                      {isAuthorMuted && (
                        <span className="pf-rooms-chip">Muted participant</span>
                      )}
                      {isBlocked && <span className="pf-rooms-chip">Blocked</span>}
                    </div>
                    <time className="pf-rooms-time" dateTime={message.serverTimestamp}>
                      {formatMessageTimestamp(message.serverTimestamp)}
                    </time>
                  </div>

                  {showReplyQuote && !isDeleted && !isBlocked && (
                    <div className="pf-rooms-reply-quote">
                      <strong>
                        Replying to{' '}
                        <span dir="auto">
                          {replyTarget && !replyTarget.deleted
                            ? sanitizeDisplayAlias(replyTarget.alias)
                            : 'earlier message'}
                        </span>
                      </strong>
                      <span dir="auto">
                        {formatReplyPreviewText(replyTarget, blockedAuthorIds, mutedAuthorIds)}
                      </span>
                    </div>
                  )}

                  {isDeleted && (
                    <p className="pf-rooms-placeholder">This message was deleted.</p>
                  )}

                  {isBlocked && (
                    <p className="pf-rooms-placeholder">
                      Message hidden because you blocked this participant.
                    </p>
                  )}

                  {isAuthorMuted && !isRevealed && (
                    <div className="pf-rooms-controls">
                      <p className="pf-rooms-placeholder">
                        Message hidden from muted participant.
                      </p>
                      <button
                        type="button"
                        className="pf-rooms-btn pf-rooms-btn-sm"
                        data-variant="outline"
                        onClick={() => handleToggleRevealMuted(message.messageId)}
                      >
                        <Eye size={15} aria-hidden="true" />
                        Show message
                      </button>
                    </div>
                  )}

                  {showBody && message.body && (
                    <p className="pf-rooms-body" dir="auto">
                      {message.body}
                    </p>
                  )}

                  {showBody && message.attachments && message.attachments.length > 0 && (
                    <ul className="pf-rooms-attachments" aria-label="Message attachments">
                      {message.attachments.map((att) => (
                        <li key={att.id} className="pf-rooms-attachment-item">
                          {att.kind === 'image' ? (
                            <a
                              href={att.downloadUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="pf-rooms-attachment-image-link"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={att.downloadUrl}
                                alt={att.filename}
                                loading="lazy"
                                className="pf-rooms-attachment-thumb"
                              />
                              <span className="pf-rooms-attachment-meta" dir="auto">
                                <ImageIcon size={14} aria-hidden="true" />
                                {att.filename} · {formatByteSize(att.byteSize)}
                              </span>
                            </a>
                          ) : (
                            <div className="pf-rooms-attachment-pdf">
                              <FileText size={18} aria-hidden="true" />
                              <div className="pf-rooms-attachment-pdf-copy">
                                <strong dir="auto">{att.filename}</strong>
                                <span>PDF · {formatByteSize(att.byteSize)}</span>
                              </div>
                              <a
                                href={`${att.downloadUrl}?download=1`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="pf-rooms-btn pf-rooms-btn-sm"
                                data-variant="outline"
                              >
                                <Download size={14} aria-hidden="true" />
                                Open PDF
                              </a>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

                  {isAuthorMuted && isRevealed && (
                    <div>
                      <button
                        type="button"
                        className="pf-rooms-btn pf-rooms-btn-sm"
                        data-variant="quiet"
                        onClick={() => handleToggleRevealMuted(message.messageId)}
                      >
                        <EyeOff size={15} aria-hidden="true" />
                        Hide message
                      </button>
                    </div>
                  )}

                  {isFailed && message.errorMessage && (
                    <p className="pf-rooms-error" dir="auto">
                      {message.errorMessage}
                    </p>
                  )}

                  <div className="pf-rooms-msg-foot">
                    <div>
                      {isPending && (
                        <span className="pf-rooms-status-tag" data-status="pending">
                          <Clock size={14} aria-hidden="true" />
                          Sending…
                        </span>
                      )}
                      {isFailed && (
                        <span className="pf-rooms-status-tag" data-status="failed">
                          <AlertCircle size={14} aria-hidden="true" />
                          Not sent
                        </span>
                      )}
                      {!isPending && !isFailed && message.isSelf && !isDeleted && (
                        <span className="pf-rooms-status-tag" data-status="sent">
                          Sent
                        </span>
                      )}
                    </div>

                    <div className="pf-rooms-msg-actions">
                      {isFailed && !restricted && (
                        <button
                          type="button"
                          className="pf-rooms-btn pf-rooms-btn-sm"
                          data-variant="outline"
                          disabled={connectionState !== 'online'}
                          onClick={() => {
                            onRetry({
                              roomId: room.roomId,
                              clientSendId: message.clientSendId,
                            });
                            onAnnounce('Retrying message.');
                          }}
                        >
                          <RotateCcw size={15} aria-hidden="true" />
                          Retry
                        </button>
                      )}

                      {!isDeleted && !isBlocked && !restricted && !isPending && !isFailed && (
                        <button
                          type="button"
                          className="pf-rooms-btn pf-rooms-btn-sm"
                          data-variant="quiet"
                          onClick={() => {
                            setReplyToId(message.messageId);
                            composerRef.current?.focus();
                            onAnnounce(`Replying to ${safeAlias}.`);
                          }}
                        >
                          <Reply size={15} aria-hidden="true" />
                          Reply
                        </button>
                      )}

                      {!isDeleted && !message.isSelf && !restricted && (
                        <button
                          type="button"
                          className="pf-rooms-btn pf-rooms-btn-sm"
                          data-variant="quiet"
                          onClick={() => {
                            setConfirmBlock(undefined);
                            setReportingMessage({
                              messageId: message.messageId,
                              authorId: message.authorId,
                              alias: safeAlias,
                            });
                          }}
                        >
                          <Flag size={15} aria-hidden="true" />
                          Report
                        </button>
                      )}

                      {!isDeleted && !message.isSelf && !isBlocked && !restricted && (
                        <button
                          type="button"
                          className="pf-rooms-btn pf-rooms-btn-sm"
                          data-variant="quiet"
                          disabled={busy?.blockingAuthorId === message.authorId}
                          onClick={() => {
                            setReportingMessage(undefined);
                            setConfirmBlock({ authorId: message.authorId, alias: safeAlias });
                          }}
                        >
                          <Ban size={15} aria-hidden="true" />
                          Block
                        </button>
                      )}
                    </div>
                  </div>

                  {!restricted && isConfirmingBlockThis && (
                    <div
                      className="pf-rooms-confirm-bar"
                      role="region"
                      aria-label={`Confirm blocking ${safeAlias}`}
                    >
                      <span>
                        Block <strong dir="auto">{safeAlias}</strong>? Their messages will be hidden
                        in this room.
                      </span>
                      <div className="pf-rooms-confirm-actions">
                        <button
                          type="button"
                          className="pf-rooms-btn pf-rooms-btn-sm"
                          data-variant="outline"
                          onClick={() => setConfirmBlock(undefined)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="pf-rooms-btn pf-rooms-btn-sm"
                          data-variant="danger"
                          disabled={busy?.blockingAuthorId === message.authorId}
                          onClick={() => {
                            onBlock(room.roomId, message.authorId);
                            setConfirmBlock(undefined);
                            onAnnounce(`Blocked ${safeAlias}.`);
                          }}
                        >
                          Confirm block
                        </button>
                      </div>
                    </div>
                  )}

                  {!restricted && isReportingThis && (
                    <InlineReportForm
                      roomId={room.roomId}
                      messageId={message.messageId}
                      authorId={message.authorId}
                      authorAlias={safeAlias}
                      busyReporting={busy?.reporting}
                      onSubmit={onReport}
                      onCancel={() => setReportingMessage(undefined)}
                      onAnnounce={onAnnounce}
                    />
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>

      <form className="pf-rooms-composer" onSubmit={handleSubmit} noValidate>
        {replyToId && !restricted && (
          <div className="pf-rooms-reply-bar">
            <div className="pf-rooms-reply-bar-text">
              <strong>
                Replying to{' '}
                <span dir="auto">
                  {activeReplyTarget && !activeReplyTarget.deleted
                    ? sanitizeDisplayAlias(activeReplyTarget.alias)
                    : 'message'}
                </span>
              </strong>
              <span dir="auto">
                {formatReplyPreviewText(activeReplyTarget, blockedAuthorIds, mutedAuthorIds)}
              </span>
            </div>
            <button
              type="button"
              className="pf-rooms-btn pf-rooms-btn-sm"
              data-variant="quiet"
              onClick={() => {
                setReplyToId(undefined);
                onAnnounce('Reply cancelled.');
              }}
            >
              <X size={16} aria-hidden="true" />
              Cancel
            </button>
          </div>
        )}

        <div className="pf-rooms-field">
          <label className="pf-rooms-label" htmlFor={`pf-composer-${room.roomId}`}>
            Share a study note
          </label>
          <textarea
            ref={composerRef}
            id={`pf-composer-${room.roomId}`}
            className="pf-rooms-textarea"
            dir="auto"
            value={draft}
            disabled={!composerEnabled}
            maxLength={MAX_MESSAGE_LENGTH + 100}
            enterKeyHint="send"
            placeholder={
              restricted
                ? 'Messaging is disabled in this room.'
                : slowModeRemaining > 0
                  ? `Slow mode active (${slowModeText} remaining)…`
                  : connectionState !== 'online'
                    ? 'Waiting to reconnect…'
                    : 'Write a plain-text message for this room…'
            }
            aria-invalid={draftError ? 'true' : undefined}
            aria-describedby={
              draftError
                ? `pf-composer-err-${room.roomId}`
                : contactWarning
                  ? `pf-composer-warn-${room.roomId}`
                  : undefined
            }
            onChange={(event) => {
              setDraft(event.target.value);
              if (draftError) setDraftError(undefined);
            }}
          />
        </div>

        {(pendingAttachments?.length ?? 0) > 0 && (
          <ul className="pf-rooms-pending-attachments" aria-label="Staged attachments">
            {pendingAttachments!.map((att) => (
              <li key={att.id} className="pf-rooms-pending-chip">
                {att.kind === 'image' ? (
                  <ImageIcon size={14} aria-hidden="true" />
                ) : (
                  <FileText size={14} aria-hidden="true" />
                )}
                <span className="pf-rooms-pending-name" dir="auto">
                  {att.filename} ({formatByteSize(att.byteSize)})
                </span>
                {onRemovePendingAttachment && (
                  <button
                    type="button"
                    className="pf-rooms-btn pf-rooms-btn-sm"
                    data-variant="quiet"
                    aria-label={`Remove ${att.filename}`}
                    onClick={() => onRemovePendingAttachment(att.id)}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="pf-rooms-composer-foot">
          <div className="pf-rooms-composer-meta">
            {draftError && (
              <p className="pf-rooms-error" id={`pf-composer-err-${room.roomId}`}>
                {draftError}
              </p>
            )}
            {uploadError && (
              <p className="pf-rooms-error" role="alert">
                {uploadError}
              </p>
            )}
            {!draftError && !uploadError && contactWarning && (
              <p className="pf-rooms-warning" id={`pf-composer-warn-${room.roomId}`}>
                {contactWarning}
              </p>
            )}
            <span className="pf-rooms-char-count">
              {charCount}/{MAX_MESSAGE_LENGTH} · Text, PNG/JPEG/WebP (≤5 MB) or PDF (≤15 MB)
            </span>
          </div>

          <div className="pf-rooms-composer-actions">
            {onUploadAttachment && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  className="pf-rooms-sr-only"
                  aria-label="Upload image or PDF"
                  disabled={
                    !composerEnabled ||
                    Boolean(busy?.uploadingAttachment) ||
                    (pendingAttachments?.length ?? 0) >= MAX_ATTACHMENTS_PER_MESSAGE
                  }
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) onUploadAttachment(room.roomId, file);
                  }}
                />
                <button
                  type="button"
                  className="pf-rooms-btn"
                  data-variant="outline"
                  disabled={
                    !composerEnabled ||
                    Boolean(busy?.uploadingAttachment) ||
                    (pendingAttachments?.length ?? 0) >= MAX_ATTACHMENTS_PER_MESSAGE
                  }
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Paperclip size={16} aria-hidden="true" />
                  {busy?.uploadingAttachment ? 'Uploading…' : 'Attach'}
                </button>
              </>
            )}

            <button
              type="submit"
              className="pf-rooms-btn"
              data-variant="primary"
              disabled={!composerEnabled || Boolean(busy?.uploadingAttachment)}
            >
              <Send size={16} aria-hidden="true" />
              {busy?.sending ? 'Sending…' : 'Send'}
            </button>
          </div>
        </div>
      </form>

      {room.rules.length > 0 && (
        <details className="pf-rooms-rules-details">
          <summary>Room rules ({room.rules.length})</summary>
          <ul>
            {room.rules.map((rule, index) => (
              <li key={`${room.roomId}-thread-rule-${index}`} dir="auto">
                {rule}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
