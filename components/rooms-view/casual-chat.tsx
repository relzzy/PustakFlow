'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Clock,
  Download,
  FileText,
  Flag,
  Image as ImageIcon,
  Info,
  Paperclip,
  Reply,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import {
  MAX_ATTACHMENTS_PER_MESSAGE,
  formatByteSize,
  type RoomAttachmentSummary,
} from '@/lib/rooms-transport';
import {
  MAX_MESSAGE_LENGTH,
  generateClientSendId,
  lookupReplyTarget,
  sortAndDeduplicateMessages,
  validateMessageBody,
} from '@/lib/rooms-view';
import type {
  RoomConnectionState,
  RoomMemberState,
  RoomMessage,
  RoomReportIntent,
  RoomRetryIntent,
  RoomSendIntent,
  RoomSummary,
  RoomsBusyState,
} from './types';
import { pageCopy, usePageLocale } from '@/lib/interface-copy/page-copy';
import { CASUAL_CHAT_STYLES } from './casual-chat-styles';

const SENDER_COLORS = ['#2f6f5e', '#8b5e3c', '#3d5a80', '#7b4b94', '#b5654d', '#2b7a78'];

function aliasColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return SENDER_COLORS[Math.abs(h) % SENDER_COLORS.length];
}

function monogram(title: string): string {
  const sem = title.match(/Semester\s+(\d+)/i);
  const head = title.split(/[·/]/)[0]?.trim() ?? 'R';
  const letters = head
    .split(/\s+/)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
    .slice(0, sem ? 2 : 2);
  return sem ? `${letters[0] ?? 'R'}${sem[1]}` : letters || 'R';
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatDay(iso: string, locale = 'en'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const key = (dt: Date) => `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;
  if (key(d) === key(now)) return pageCopy('common.today', locale);
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (key(d) === key(y)) return pageCopy('common.yesterday', locale);
  return d.toLocaleDateString(locale === 'od' ? 'or-IN' : locale, { month: 'short', day: 'numeric' });
}

function initials(alias: string): string {
  const cleaned = alias.replace(/^Reader-?/i, '').trim();
  return (cleaned.slice(0, 2) || alias.slice(0, 2) || 'R').toUpperCase();
}

export function CasualChat({
  room,
  messages,
  memberState,
  connectionState,
  busy,
  createClientSendId,
  pendingAttachments,
  uploadError,
  changeTrackHref = '/profile',
  statusMessage,
  errorMessage,
  onUploadAttachment,
  onRemovePendingAttachment,
  onSend,
  onRetry,
  onFetchOlder,
  onMute,
  onReport,
  locale: localeProp,
}: {
  room: RoomSummary;
  messages: readonly RoomMessage[];
  memberState?: RoomMemberState;
  connectionState: RoomConnectionState;
  busy?: RoomsBusyState;
  createClientSendId?: () => string;
  pendingAttachments?: readonly RoomAttachmentSummary[];
  uploadError?: string;
  changeTrackHref?: string;
  statusMessage?: string;
  errorMessage?: string;
  onUploadAttachment?: (roomId: string, file: File) => void;
  onRemovePendingAttachment?: (attachmentId: string) => void;
  onSend: (intent: RoomSendIntent) => void;
  onRetry: (intent: RoomRetryIntent) => void;
  onFetchOlder: (roomId: string) => void;
  onMute: (roomId: string, muted: boolean) => void;
  onReport: (intent: RoomReportIntent) => void;
  locale?: string;
}) {
  const hookLocale = usePageLocale();
  const locale = localeProp ?? hookLocale;
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState<string | undefined>(undefined);
  const [replyToId, setReplyToId] = useState<string | undefined>(undefined);
  const [infoOpen, setInfoOpen] = useState(false);
  const [muted, setMuted] = useState(Boolean(memberState?.muted));
  const [reportingMsg, setReportingMsg] = useState<RoomMessage | null>(null);
  const [reportReason, setReportReason] = useState('spam');
  const [reportNote, setReportNote] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const prevCountRef = useRef(0);

  const ordered = useMemo(() => sortAndDeduplicateMessages(messages), [messages]);
  const replyTarget = useMemo(
    () => (replyToId ? lookupReplyTarget(ordered, replyToId) : undefined),
    [ordered, replyToId],
  );
  const staged = pendingAttachments ?? [];
  const restricted =
    room.accessState === 'banned' ||
    room.accessState === 'revoked' ||
    room.accessState === 'inaccessible';
  const offline = connectionState === 'offline';
  const disabled = restricted || offline;

  useEffect(() => {
    const el = streamRef.current;
    if (!el) return;
    if (ordered.length !== prevCountRef.current) {
      prevCountRef.current = ordered.length;
      el.scrollTop = el.scrollHeight;
    }
  }, [ordered.length]);

  function autoResize(el: HTMLTextAreaElement) {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (disabled || busy?.sending) return;
    const trimmed = draft.trim();
    if (!trimmed && staged.length === 0) return;
    if (trimmed) {
      const checked = validateMessageBody(trimmed);
      if (!checked.ok) {
        setDraftError(checked.reason);
        return;
      }
    }
    setDraftError(undefined);
    const sendId = createClientSendId?.() ?? generateClientSendId();
    onSend({
      roomId: room.roomId,
      clientSendId: sendId,
      body: trimmed,
      replyToId,
      attachmentIds: staged.length > 0 ? staged.map((a) => a.id) : undefined,
    });
    setDraft('');
    setReplyToId(undefined);
    if (inputRef.current) inputRef.current.style.height = 'auto';
  }

  const notice = errorMessage ?? (restricted ? pageCopy('rooms.messagingDisabled', locale) : undefined);
  const activeCount = staged.length;
  const canAttach =
    Boolean(onUploadAttachment) &&
    !disabled &&
    !busy?.uploadingAttachment &&
    activeCount < MAX_ATTACHMENTS_PER_MESSAGE;

  return (
    <section className="pf-cc-shell" aria-label={`${room.title} group chat`}>
      <style>{CASUAL_CHAT_STYLES}</style>
      <header className="pf-cc-header">
        <div className="pf-cc-avatar" aria-hidden="true">
          {monogram(room.title)}
        </div>
        <div className="pf-cc-headMeta">
          <h1 className="pf-cc-title" dir="auto">
            {room.title}
          </h1>
          {(offline || memberState?.alias) && (
            <p className="pf-cc-status">
              {offline && <span className="pf-cc-dotOffline" aria-hidden="true" />}
              {offline
                ? pageCopy('rooms.offline', locale)
                : memberState?.alias
                  ? pageCopy('rooms.youAre', locale, { alias: memberState.alias })
                  : null}
            </p>
          )}
        </div>
        <div className="pf-cc-headActions">
          <button
            type="button"
            className="pf-cc-iconBtn"
            aria-label={muted ? pageCopy('common.unmute', locale) : pageCopy('common.mute', locale)}
            title={muted ? pageCopy('common.unmute', locale) : pageCopy('common.mute', locale)}
            onClick={() => {
              const next = !muted;
              setMuted(next);
              onMute(room.roomId, next);
            }}
          >
            {muted ? <BellOff size={19} /> : <Bell size={19} />}
          </button>
          <button
            type="button"
            className="pf-cc-iconBtn"
            aria-label={pageCopy('rooms.roomInfo', locale)}
            title={pageCopy('rooms.roomInfo', locale)}
            aria-expanded={infoOpen}
            onClick={() => setInfoOpen((v) => !v)}
          >
            <Info size={19} />
          </button>
        </div>
      </header>

      {infoOpen && (
        <div className="pf-cc-infoPopover" role="dialog" aria-label={pageCopy('rooms.roomInfo', locale)}>
          <p>
            <strong>{room.title}</strong>
            <br />
            {room.topicSummary}
          </p>
          <ul>
            {room.rules.map((rule, i) => (
              <li key={i}>{rule}</li>
            ))}
          </ul>
          <Link href={changeTrackHref} className="pf-cc-changeTrackLink">
            {pageCopy('rooms.changeTrackProfile', locale)} →
          </Link>
        </div>
      )}

      {notice && (
        <div className="pf-cc-alertStrip" role="alert">
          <AlertCircle size={15} />
          <span>{notice}</span>
        </div>
      )}
      {!notice && statusMessage && (
        <div className="pf-cc-alertStrip" role="status">
          <span>{statusMessage}</span>
        </div>
      )}

      <div ref={streamRef} className="pf-cc-stream">
        {room.hasOlder && (
          <button
            type="button"
            className="pf-cc-loadOlder"
            disabled={busy?.fetchingOlder}
            onClick={() => onFetchOlder(room.roomId)}
          >
            {busy?.fetchingOlder ? pageCopy('common.loading', locale) : pageCopy('rooms.loadEarlier', locale)}
          </button>
        )}

        {ordered.length === 0 ? (
          <div className="pf-cc-empty">
            <h3>{pageCopy('rooms.sayHi', locale)}</h3>
            <p>{pageCopy('rooms.emptyRoomBody', locale, { title: room.title })}</p>
          </div>
        ) : (
          ordered.map((msg, idx) => {
            const day = formatDay(msg.serverTimestamp, locale);
            const prevDay = idx > 0 ? formatDay(ordered[idx - 1].serverTimestamp, locale) : '';
            const showDay = day && day !== prevDay;
            const self = Boolean(msg.isSelf);
            const color = aliasColor(msg.alias);
            const quote = msg.replyToId ? lookupReplyTarget(ordered, msg.replyToId) : undefined;
            const prevSameAuthor =
              idx > 0 &&
              !showDay &&
              ordered[idx - 1].authorId === msg.authorId &&
              !ordered[idx - 1].deleted;

            return (
              <div key={msg.clientSendId || msg.messageId} style={{ display: 'contents' }}>
                {showDay && <span className="pf-cc-dayPill">{day}</span>}
                <div className={self ? "pf-cc-rowSelf" : "pf-cc-row"}>
                  {!self && (
                    <span
                      className="pf-cc-senderDot"
                      style={{
                        background: prevSameAuthor ? 'transparent' : color,
                        visibility: prevSameAuthor ? 'hidden' : 'visible',
                      }}
                      aria-hidden="true"
                    >
                      {initials(msg.alias)}
                    </span>
                  )}
                  <div className="pf-cc-bubbleWrap">
                    <article className={self ? "pf-cc-bubbleSelf" : "pf-cc-bubble"}>
                      {!self && !prevSameAuthor && (
                        <span className="pf-cc-senderName" style={{ color }} dir="auto">
                          {msg.alias}
                        </span>
                      )}

                      {quote && !msg.deleted && (
                        <span className="pf-cc-replyQuote">
                          <strong>{quote.alias}</strong>
                          {quote.body.slice(0, 90)}
                        </span>
                      )}

                      {msg.deleted ? (
                        <p className="pf-cc-deleted">{pageCopy('rooms.msgDeleted', locale)}</p>
                      ) : (
                        <>
                          {msg.attachments && msg.attachments.length > 0 && (
                            <div className="pf-cc-attachments">
                              {msg.attachments.map((att) =>
                                att.kind === 'image' && att.downloadUrl ? (
                                  <a
                                    key={att.id}
                                    href={att.downloadUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="pf-cc-attImgLink"
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={att.downloadUrl}
                                      alt={att.filename}
                                      className="pf-cc-attImg"
                                    />
                                  </a>
                                ) : (
                                  <a
                                    key={att.id}
                                    href={att.downloadUrl ?? '#'}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="pf-cc-attFile"
                                  >
                                    {att.kind === 'image' ? (
                                      <ImageIcon size={16} />
                                    ) : (
                                      <FileText size={16} />
                                    )}
                                    <span>{att.filename}</span>
                                    <small>{formatByteSize(att.byteSize)}</small>
                                    <Download size={14} />
                                  </a>
                                ),
                              )}
                            </div>
                          )}
                          {msg.body && (
                            <p className="pf-cc-text" dir="auto">
                              {msg.body}
                            </p>
                          )}
                        </>
                      )}

                      <span className="pf-cc-meta">
                        {formatTime(msg.serverTimestamp)}
                        {self &&
                          (msg.status === 'pending' ? (
                            <Clock size={11} aria-label={pageCopy('rooms.sending', locale)} />
                          ) : msg.status === 'failed' ? (
                            <button
                              type="button"
                              className="pf-cc-retryBtn"
                              onClick={() =>
                                onRetry({ roomId: room.roomId, clientSendId: msg.clientSendId })
                              }
                            >
                              <RotateCcw size={11} /> {pageCopy('common.retry', locale)}
                            </button>
                          ) : msg.status === 'sent' ? (
                            <CheckCheck size={13} aria-label={pageCopy('rooms.sent', locale)} />
                          ) : (
                            <Check size={12} aria-label={pageCopy('rooms.sent', locale)} />
                          ))}
                      </span>
                    </article>

                    {!msg.deleted && !restricted && (
                      <div className="pf-cc-quickActions">
                        <button
                          type="button"
                          className="pf-cc-tinyBtn"
                          aria-label={pageCopy('common.reply', locale)}
                          title={pageCopy('common.reply', locale)}
                          onClick={() => {
                            setReplyToId(msg.messageId);
                            inputRef.current?.focus();
                          }}
                        >
                          <Reply size={14} />
                        </button>
                        {!self && (
                          <button
                            type="button"
                            className="pf-cc-tinyBtn"
                            aria-label={pageCopy('common.report', locale)}
                            title={pageCopy('common.report', locale)}
                            onClick={() => {
                              setReportingMsg(msg);
                              setReportNote('');
                            }}
                          >
                            <Flag size={13} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <footer className="pf-cc-composerZone">
        {reportingMsg && (
          <div className="pf-cc-reportBox">
            <span>{pageCopy('rooms.reportFrom', locale, { alias: reportingMsg.alias })}</span>
            <select value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
              <option value="spam">{pageCopy('rooms.reasonSpam', locale)}</option>
              <option value="harassment">{pageCopy('rooms.reasonHarassment', locale)}</option>
              <option value="privacy">{pageCopy('rooms.reasonPrivacy', locale)}</option>
              <option value="unsafe-content">{pageCopy('rooms.reasonUnsafe', locale)}</option>
              <option value="off-topic">{pageCopy('rooms.reasonOffTopic', locale)}</option>
              <option value="other">{pageCopy('rooms.reasonOther', locale)}</option>
            </select>
            <input
              type="text"
              placeholder={pageCopy('rooms.optionalNote', locale)}
              value={reportNote}
              maxLength={240}
              onChange={(e) => setReportNote(e.target.value)}
            />
            <div className="pf-cc-reportActions">
              <button type="button" onClick={() => setReportingMsg(null)}>
                {pageCopy('common.cancel', locale)}
              </button>
              <button
                type="button"
                data-primary="true"
                onClick={() => {
                  onReport({
                    roomId: room.roomId,
                    messageId: reportingMsg.messageId,
                    authorId: reportingMsg.authorId,
                    reason: reportReason,
                    note: reportNote.trim() || undefined,
                  });
                  setReportingMsg(null);
                }}
              >
                {pageCopy('rooms.sendReport', locale)}
              </button>
            </div>
          </div>
        )}

        {replyTarget && (
          <div className="pf-cc-strip">
            <Reply size={14} />
            <span>
              <strong>{replyTarget.alias}:</strong> {replyTarget.body.slice(0, 80)}
            </span>
            <button
              type="button"
              aria-label={pageCopy('rooms.cancelReply', locale)}
              onClick={() => setReplyToId(undefined)}
            >
              <X size={15} />
            </button>
          </div>
        )}

        {staged.length > 0 && (
          <div className="pf-cc-pendingChips">
            {staged.map((att) => (
              <span key={att.id} className="pf-cc-pendingChip">
                {att.kind === 'image' ? <ImageIcon size={13} /> : <FileText size={13} />}
                <span>{att.filename}</span>
                {onRemovePendingAttachment && (
                  <button
                    type="button"
                    aria-label={`Remove ${att.filename}`}
                    onClick={() => onRemovePendingAttachment(att.id)}
                  >
                    <X size={13} />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}

        {(draftError || uploadError) && (
          <p className="pf-cc-stripErr" role="alert">
            {draftError || uploadError}
          </p>
        )}

        <form className="pf-cc-bar" onSubmit={submit}>
          <div className="pf-cc-pill">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              className="pf-cc-hiddenInput"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file && onUploadAttachment) {
                  onUploadAttachment(room.roomId, file);
                }
              }}
            />
            <button
              type="button"
              className="pf-cc-attachBtn"
              aria-label={pageCopy('rooms.attach', locale)}
              title={pageCopy('rooms.attach', locale)}
              disabled={!canAttach}
              onClick={() => fileRef.current?.click()}
            >
              <Paperclip size={19} />
            </button>
            <textarea
              ref={inputRef}
              rows={1}
              maxLength={MAX_MESSAGE_LENGTH}
              className="pf-cc-input"
              placeholder={offline ? pageCopy('rooms.offline', locale) : pageCopy('rooms.messagePlaceholder', locale)}
              aria-label={pageCopy('rooms.messagePlaceholder', locale)}
              disabled={disabled}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (draftError) setDraftError(undefined);
                autoResize(e.target);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
            />
          </div>
          <button
            type="submit"
            className="pf-cc-sendBtn"
            aria-label={pageCopy('rooms.sendMessage', locale)}
            disabled={disabled || busy?.sending || (!draft.trim() && staged.length === 0)}
          >
            <Send size={19} />
          </button>
        </form>
      </footer>
    </section>
  );
}
