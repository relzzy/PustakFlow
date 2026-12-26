'use client';

import {
  MAX_SHARE_EXCERPT_CHARS,
  MAX_SHARE_QUESTION_CHARS,
  buildSharePayload,
  canIncludeQuote,
  canSubmitShare,
  isDestinationWritable,
  isSelectionStale,
  validateShareExcerpt,
  validateShareQuestion,
  type RoomShareProps,
} from '@/lib/room-share';
import styles from './room-share.module.css';

/**
 * Controlled "Ask my room" reader-to-room composer (CHE-36).
 * Defaults to question alone, enforces a strict allowlist preview before
 * emitting a send intent, distinguishes peer replies from checked book
 * evidence, and never mounts itself or performs network/storage requests.
 */
export function RoomShare({
  destinations,
  selectedRoomId,
  parentId,
  question,
  clientSendId,
  includeQuote,
  quotePermissionGranted,
  currentSelection = null,
  previewSelection = null,
  step,
  previewConfirmed,
  connectionState,
  submitState = 'idle',
  errorMessage = null,
  replies = [],
  accessRevoked = false,
  onSelectDestination,
  onQuestionChange,
  onToggleIncludeQuote,
  onToggleQuotePermission,
  onRefreshPreview,
  onConfirmPreview,
  onStepChange,
  onSubmit,
  onRetry,
  onCancel,
  onBack,
  onBookmarkReply,
}: RoomShareProps) {
  const activeDestination =
    destinations.find((d) => d.roomId === selectedRoomId) ?? null;
  const writable = isDestinationWritable(activeDestination, accessRevoked);
  const quoteAllowedInRoom = canIncludeQuote(activeDestination);
  const selectionStale = isSelectionStale({
    includeQuote,
    currentSelection,
    previewSelection,
  });
  const qState = validateShareQuestion(question);
  const excerptSource = previewSelection?.text ?? currentSelection?.text ?? '';
  const exState = validateShareExcerpt(excerptSource);

  const payloadResult = buildSharePayload({
    roomId: activeDestination?.roomId ?? '',
    parentId,
    question,
    clientSendId,
    includeQuote: includeQuote && quoteAllowedInRoom,
    quotePermissionGranted,
    previewConfirmed: step === 'preview' ? previewConfirmed : true,
    currentSelection,
    previewSelection,
    excerpt: excerptSource,
  });

  const canProceedToPreview =
    writable &&
    qState.ok &&
    (!includeQuote ||
      (quoteAllowedInRoom &&
        quotePermissionGranted &&
        !selectionStale &&
        exState.ok));

  const submitAllowed = canSubmitShare({
    destination: activeDestination,
    accessRevoked,
    connectionState,
    submitState,
    previewConfirmed,
    payloadResult,
  });

  function handleSubmit() {
    if (!submitAllowed || !payloadResult.ok) return;
    onSubmit(payloadResult.payload);
  }

  function handleRetry() {
    if (!onRetry || !payloadResult.ok || connectionState === 'offline' || !writable) return;
    onRetry(payloadResult.payload);
  }

  return (
    <section
      className={styles.panel}
      role="region"
      aria-label="Ask my room"
      data-room-share-step={step}
      data-room-share-state={submitState}
    >
      <div className={styles.header}>
        <div className={styles.titleBlock}>
          <p className={styles.eyebrow}>Ask my room · Voluntary share</p>
          <p className={styles.subtitle}>
            Share only what you preview here. Peer replies are discussion, not checked book evidence.
          </p>
        </div>
        <span className={styles.badge}>
          {includeQuote ? 'Question + quote' : 'Question only'}
        </span>
      </div>

      {connectionState === 'offline' && (
        <p className={`${styles.card} ${styles.warningCard} ${styles.warningText}`} role="alert">
          You are offline. Your draft and send ID are kept ready until you reconnect.
        </p>
      )}

      {accessRevoked && (
        <p className={`${styles.card} ${styles.warningCard} ${styles.warningText}`} role="alert">
          Access to this room was revoked. Choose another eligible room or return to private reading.
        </p>
      )}

      {destinations.length === 0 ? (
        <div className={styles.card} role="status">
          <p className={styles.muted}>
            No eligible rooms are available right now. You can keep reading privately with Ask Smriti.
          </p>
          <div className={styles.row}>
            <button type="button" className={styles.btn} onClick={onCancel}>
              Back to reading
            </button>
          </div>
        </div>
      ) : step === 'compose' ? (
        <div className={styles.form}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Destination room</span>
            <select
              className={styles.select}
              value={selectedRoomId ?? ''}
              disabled={submitState === 'submitting'}
              onChange={(e) => onSelectDestination(e.target.value)}
            >
              <option value="">Choose an eligible room…</option>
              {destinations.map((dest) => (
                <option key={dest.roomId} value={dest.roomId}>
                  {dest.label} ({dest.eligibilityLabel})
                </option>
              ))}
            </select>
          </label>

          {activeDestination && !writable && !accessRevoked && (
            <p className={styles.warningText} role="alert">
              You cannot post in this room ({activeDestination.accessState}). Join an eligible room first.
            </p>
          )}

          {parentId && (
            <p className={styles.muted} role="note">
              Replying to thread message <code>{parentId}</code>.
            </p>
          )}

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Your question (editable)</span>
            <textarea
              className={styles.textarea}
              rows={3}
              dir="auto"
              enterKeyHint="send"
              maxLength={MAX_SHARE_QUESTION_CHARS}
              placeholder="Ask peers about the concept without sharing private notes…"
              value={question}
              disabled={submitState === 'submitting'}
              onChange={(e) => onQuestionChange(e.target.value)}
            />
          </label>
          <span className={styles.meta}>
            {qState.length}/{MAX_SHARE_QUESTION_CHARS} characters
          </span>

          <div className={styles.card}>
            <label className={styles.checkLabel}>
              <input
                type="checkbox"
                className={styles.checkbox}
                checked={includeQuote && quoteAllowedInRoom}
                disabled={!quoteAllowedInRoom || submitState === 'submitting'}
                onChange={(e) => onToggleIncludeQuote(e.target.checked)}
              />
              <span>Include a short approved quote (optional — off by default)</span>
            </label>

            {!quoteAllowedInRoom && activeDestination && (
              <p className={styles.muted}>This room accepts questions only (quotes disabled).</p>
            )}

            {includeQuote && quoteAllowedInRoom && (
              <>
                <label className={styles.checkLabel}>
                  <input
                    type="checkbox"
                    className={styles.checkbox}
                    checked={quotePermissionGranted}
                    disabled={submitState === 'submitting'}
                    onChange={(e) => onToggleQuotePermission(e.target.checked)}
                  />
                  <span>I have permission to share this short quote in this room</span>
                </label>

                {exState.normalized ? (
                  <blockquote className={styles.quoteBox} dir="auto">
                    “{exState.normalized}”
                  </blockquote>
                ) : (
                  <p className={styles.muted}>
                    No excerpt selected. Send your question alone or select text in the reader first.
                  </p>
                )}

                <span className={styles.meta}>
                  {exState.length}/{MAX_SHARE_EXCERPT_CHARS} characters
                </span>

                {exState.tooLong && (
                  <p className={styles.warningText} role="alert">
                    Shorten the quote to {MAX_SHARE_EXCERPT_CHARS} characters or fewer.
                  </p>
                )}

                {selectionStale && (
                  <div className={styles.row} role="alert">
                    <span className={styles.warningText}>
                      Selection changed since your last preview. Refresh before continuing.
                    </span>
                    <button
                      type="button"
                      className={styles.btn}
                      onClick={onRefreshPreview}
                    >
                      Refresh preview
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          <div className={styles.card} aria-label="What stays private">
            <h3 className={styles.cardTitle}>Excluded automatically</h3>
            <p className={styles.muted}>
              File metadata, book title, page numbers, quiz scores, private feedback, Ask Smriti
              history, legal identity, and hidden document IDs are never included.
            </p>
          </div>

          <div className={styles.footer}>
            <div className={styles.row}>
              <button type="button" className={styles.btn} onClick={onCancel}>
                Cancel
              </button>
              {onBack && (
                <button type="button" className={`${styles.btn} ${styles.quiet}`} onClick={onBack}>
                  Back
                </button>
              )}
            </div>
            <button
              type="button"
              className={`${styles.btn} ${styles.primary}`}
              disabled={!canProceedToPreview}
              onClick={() => onStepChange('preview')}
            >
              Final preview
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.form}>
          <div className={`${styles.card} ${styles.previewCard}`} aria-label="Final sharing preview">
            <h3 className={styles.cardTitle}>Final preview before sending</h3>
            <dl className={styles.previewList}>
              <div className={styles.previewRow}>
                <dt>Destination</dt>
                <dd dir="auto">
                  {activeDestination?.label ?? 'None'} ({activeDestination?.roomId ?? '—'})
                </dd>
              </div>
              {parentId && (
                <div className={styles.previewRow}>
                  <dt>Reply to</dt>
                  <dd>
                    <code>{parentId}</code>
                  </dd>
                </div>
              )}
              <div className={styles.previewRow}>
                <dt>Question</dt>
                <dd dir="auto">{qState.trimmed || '—'}</dd>
              </div>
              {includeQuote && quoteAllowedInRoom && payloadResult.ok && payloadResult.payload.approvedExcerpt && (
                <div className={styles.previewRow}>
                  <dt>Approved quote</dt>
                  <dd dir="auto">“{payloadResult.payload.approvedExcerpt}”</dd>
                </div>
              )}
              <div className={styles.previewRow}>
                <dt>Send ID</dt>
                <dd>
                  <code>{clientSendId}</code>
                </dd>
              </div>
            </dl>

            <label className={styles.checkLabel}>
              <input
                type="checkbox"
                className={styles.checkbox}
                checked={previewConfirmed}
                disabled={submitState === 'submitting' || submitState === 'sent'}
                onChange={(e) => onConfirmPreview(e.target.checked)}
              />
              <span>I checked this preview and want to post it to the room</span>
            </label>
          </div>

          {!payloadResult.ok && (
            <p className={styles.warningText} role="alert">
              {payloadResult.reason}
            </p>
          )}

          {selectionStale && (
            <div className={styles.row} role="alert">
              <span className={styles.warningText}>
                Your selection changed. Refresh preview before sending.
              </span>
              <button type="button" className={styles.btn} onClick={onRefreshPreview}>
                Refresh preview
              </button>
            </div>
          )}

          {submitState === 'submitting' && (
            <p className={styles.muted} role="status" aria-live="polite">
              Sending to {activeDestination?.label ?? 'room'}…
            </p>
          )}

          {submitState === 'sent' && (
            <p className={styles.successText} role="status" aria-live="polite">
              Shared with {activeDestination?.label ?? 'room'}.
            </p>
          )}

          {submitState === 'failed' && (
            <div className={`${styles.card} ${styles.warningCard}`} role="alert">
              <p className={styles.warningText}>
                {errorMessage || 'Could not send your question. Retry keeps the same send ID.'}
              </p>
              {onRetry && (
                <div className={styles.row}>
                  <button
                    type="button"
                    className={styles.btn}
                    disabled={connectionState === 'offline' || !writable || !payloadResult.ok}
                    onClick={handleRetry}
                  >
                    Retry
                  </button>
                </div>
              )}
            </div>
          )}

          <div className={styles.footer}>
            <div className={styles.row}>
              <button
                type="button"
                className={styles.btn}
                disabled={submitState === 'submitting'}
                onClick={() => (onBack ? onBack() : onStepChange('compose'))}
              >
                Back to edit
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.quiet}`}
                disabled={submitState === 'submitting'}
                onClick={onCancel}
              >
                Cancel
              </button>
            </div>
            <button
              type="button"
              className={`${styles.btn} ${styles.primary}`}
              disabled={!submitAllowed}
              onClick={handleSubmit}
            >
              {submitState === 'submitting'
                ? 'Sending…'
                : submitState === 'sent'
                  ? 'Shared'
                  : 'Share with room'}
            </button>
          </div>
        </div>
      )}

      {replies.length > 0 && (
        <div className={styles.repliesSection} aria-label="Peer replies">
          <div className={styles.header}>
            <h3 className={styles.cardTitle}>Peer replies</h3>
            <span className={styles.peerBadge}>Peer discussion · not checked book evidence</span>
          </div>
          <ul className={styles.replyList}>
            {replies.map((reply) => (
              <li key={reply.messageId} className={styles.replyCard}>
                <div className={styles.replyHeader}>
                  <strong className={styles.replyAlias} dir="auto">
                    {reply.authorAlias}
                  </strong>
                  <span className={styles.meta}>Peer reply</span>
                </div>
                <p className={styles.replyBody} dir="auto">
                  {reply.body}
                </p>
                {onBookmarkReply && (
                  <div>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.compactBtn}`}
                      aria-pressed={Boolean(reply.bookmarked)}
                      onClick={() => onBookmarkReply(reply)}
                    >
                      {reply.bookmarked ? 'Bookmarked privately' : 'Bookmark privately'}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
