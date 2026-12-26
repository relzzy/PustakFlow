import type {
  RoomAccessState,
  RoomConnectionState,
  RoomMemberState,
  RoomMessage,
  RoomMessageStatus,
  RoomReportReason,
  RoomSummary,
  RoomUnreadCursor,
} from '@/components/rooms-view/types';

export const MIN_ALIAS_LENGTH = 2;
export const MAX_ALIAS_LENGTH = 32;
export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_REPORT_NOTE_LENGTH = 400;
export const MAX_INVITE_CODE_LENGTH = 64;

export const REPORT_REASON_OPTIONS: readonly { value: RoomReportReason; label: string }[] = [
  { value: 'harassment', label: 'Harassment or disrespect' },
  { value: 'spam', label: 'Spam or repeated noise' },
  { value: 'privacy', label: 'Personal or contact details shared' },
  { value: 'off-topic', label: 'Off-topic for this study room' },
  { value: 'unsafe-content', label: 'Unsafe or harmful content' },
  { value: 'other', label: 'Other concern' },
];

const CONTROL_CHAR_PATTERN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const ALL_CONTROL_PATTERN = /[\u0000-\u001f\u007f]/;
const BIDI_OVERRIDE_PATTERN = /[\u202a-\u202e\u2066-\u2069]/;
const EMAIL_PATTERN = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const URL_PATTERN = /\b(?:https?:\/\/|www\.)\S+/i;
const PHONE_CANDIDATE_PATTERN = /(?:\+?\d[\d\s().-]{6,}\d)/;

export type ValidationResult =
  | { ok: true; value: string }
  | { ok: false; reason: string };

function codePointLength(value: string): number {
  return Array.from(value).length;
}

function collapseSpaces(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function looksLikePhoneNumber(value: string): boolean {
  const match = value.match(PHONE_CANDIDATE_PATTERN);
  if (!match) return false;
  const digits = match[0].replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

/**
 * Validates a pseudonymous room alias. Rejects email addresses, phone numbers,
 * URLs, control/bidi characters, empty strings, and overlong values.
 */
export function validateAlias(raw: string): ValidationResult {
  const value = collapseSpaces(raw);
  if (!value) {
    return { ok: false, reason: 'Enter a room alias before joining.' };
  }
  if (ALL_CONTROL_PATTERN.test(value) || BIDI_OVERRIDE_PATTERN.test(value)) {
    return { ok: false, reason: 'Aliases cannot contain control or formatting characters.' };
  }
  const length = codePointLength(value);
  if (length < MIN_ALIAS_LENGTH) {
    return { ok: false, reason: `Use at least ${MIN_ALIAS_LENGTH} characters for your alias.` };
  }
  if (length > MAX_ALIAS_LENGTH) {
    return { ok: false, reason: `Keep your alias under ${MAX_ALIAS_LENGTH} characters.` };
  }
  if (value.includes('@') || EMAIL_PATTERN.test(value)) {
    return {
      ok: false,
      reason: 'Use a pseudonymous room alias — never an email address.',
    };
  }
  if (looksLikePhoneNumber(value)) {
    return {
      ok: false,
      reason: 'Use a pseudonymous room alias — never a phone number.',
    };
  }
  if (URL_PATTERN.test(value)) {
    return { ok: false, reason: 'Aliases cannot contain links or web addresses.' };
  }
  return { ok: true, value };
}

/**
 * Validates an outgoing message draft. Keeps newlines and tabs while rejecting
 * empty drafts, control/bidi characters, and oversized posts.
 */
export function validateMessageBody(raw: string): ValidationResult {
  if (CONTROL_CHAR_PATTERN.test(raw) || BIDI_OVERRIDE_PATTERN.test(raw)) {
    return { ok: false, reason: 'Remove hidden control characters before posting.' };
  }
  const value = raw.replace(/\r\n/g, '\n').trim();
  if (!value) {
    return { ok: false, reason: 'Write a note before sending.' };
  }
  if (codePointLength(value) > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      reason: `Keep messages under ${MAX_MESSAGE_LENGTH} characters.`,
    };
  }
  return { ok: true, value };
}

/**
 * Detects potential contact-sharing or external link text in a draft so the UI
 * can show a quiet reminder before posting. Messages are always rendered as plain text.
 */
export function detectContactSharingWarning(raw: string): string | undefined {
  if (EMAIL_PATTERN.test(raw)) {
    return 'Avoid sharing email addresses in shared study rooms.';
  }
  if (looksLikePhoneNumber(raw)) {
    return 'Avoid sharing phone numbers in shared study rooms.';
  }
  if (URL_PATTERN.test(raw)) {
    return 'External links stay plain text and are not auto-linked in rooms.';
  }
  return undefined;
}

export function normalizeInviteCode(raw: string): string | undefined {
  const value = raw.trim();
  if (!value) return undefined;
  if (ALL_CONTROL_PATTERN.test(value) || BIDI_OVERRIDE_PATTERN.test(value)) return undefined;
  return Array.from(value).slice(0, MAX_INVITE_CODE_LENGTH).join('');
}

export function parseTimestampMs(iso: string): number | undefined {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : undefined;
}

function compareStrings(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Deterministic comparator matching CHE-35 contract:
 * chronological `serverTimestamp` (ISO-8601 UTC), then ascending `messageId`.
 */
export function compareMessageOrder(
  a: Pick<RoomMessage, 'serverTimestamp' | 'messageId'>,
  b: Pick<RoomMessage, 'serverTimestamp' | 'messageId'>,
): number {
  const aMs = parseTimestampMs(a.serverTimestamp);
  const bMs = parseTimestampMs(b.serverTimestamp);
  if (aMs !== undefined && bMs !== undefined && aMs !== bMs) {
    return aMs - bMs;
  }
  if (aMs !== undefined && bMs === undefined) return -1;
  if (aMs === undefined && bMs !== undefined) return 1;
  const tsCmp = compareStrings(a.serverTimestamp, b.serverTimestamp);
  if (tsCmp !== 0) return tsCmp;
  return compareStrings(a.messageId, b.messageId);
}

function statusRank(status: RoomMessageStatus | undefined): number {
  if (status === 'sent' || status === undefined) return 3;
  if (status === 'pending') return 2;
  return 1;
}

function pickPreferredMessage(existing: RoomMessage, candidate: RoomMessage): RoomMessage {
  // Never re-expose a deleted message body if either event marks it deleted.
  if (existing.deleted || candidate.deleted) {
    const base = statusRank(candidate.status) >= statusRank(existing.status) ? candidate : existing;
    return {
      ...base,
      deleted: true,
      body: '',
      status: base.status ?? 'sent',
    };
  }
  const existingRank = statusRank(existing.status);
  const candidateRank = statusRank(candidate.status);
  if (candidateRank !== existingRank) {
    return candidateRank > existingRank ? candidate : existing;
  }
  const order = compareMessageOrder(existing, candidate);
  return order >= 0 ? existing : candidate;
}

/**
 * Orders messages deterministically by `(serverTimestamp, messageId)` and
 * deduplicates duplicate `messageId` or `clientSendId` entries (keeping server-sent
 * records over optimistic copies and always honoring deletion).
 */
export function sortAndDeduplicateMessages(
  messages: readonly RoomMessage[],
  roomId?: string,
): RoomMessage[] {
  const byMessageId = new Map<string, RoomMessage>();
  const messageIdByClientSend = new Map<string, string>();

  for (const raw of messages) {
    if (roomId && raw.roomId !== roomId) continue;
    const normalized: RoomMessage = raw.deleted ? { ...raw, body: '' } : { ...raw };

    const existingIdForClient = normalized.clientSendId
      ? messageIdByClientSend.get(normalized.clientSendId)
      : undefined;

    if (existingIdForClient !== undefined && existingIdForClient !== normalized.messageId) {
      const prior = byMessageId.get(existingIdForClient);
      if (prior) {
        const winner = pickPreferredMessage(prior, normalized);
        byMessageId.delete(existingIdForClient);
        byMessageId.set(winner.messageId, winner);
        if (winner.clientSendId) {
          messageIdByClientSend.set(winner.clientSendId, winner.messageId);
        }
        continue;
      }
    }

    const priorById = byMessageId.get(normalized.messageId);
    const winner = priorById ? pickPreferredMessage(priorById, normalized) : normalized;
    byMessageId.set(winner.messageId, winner);
    if (winner.clientSendId) {
      messageIdByClientSend.set(winner.clientSendId, winner.messageId);
    }
  }

  return Array.from(byMessageId.values()).sort(compareMessageOrder);
}

export function isAfterCursor(
  message: Pick<RoomMessage, 'serverTimestamp' | 'messageId'>,
  cursor?: RoomUnreadCursor,
): boolean {
  if (!cursor) return true;
  return compareMessageOrder(message, cursor) > 0;
}

/**
 * Computes unread message count strictly after `cursor`, excluding deleted,
 * self-authored, and blocked-author messages.
 */
export function calculateUnreadCount(
  messages: readonly RoomMessage[],
  cursor?: RoomUnreadCursor,
  options?: { blockedAuthorIds?: readonly string[] },
): number {
  const blocked = new Set(options?.blockedAuthorIds ?? []);
  const ordered = sortAndDeduplicateMessages(messages);
  let count = 0;
  for (const message of ordered) {
    if (message.deleted || message.isSelf) continue;
    if (message.status === 'pending' || message.status === 'failed') continue;
    if (blocked.has(message.authorId)) continue;
    if (isAfterCursor(message, cursor)) count += 1;
  }
  return count;
}

/**
 * Returns the latest server-acknowledged cursor from an ordered or unordered list.
 */
export function getLatestReadableCursor(
  messages: readonly RoomMessage[],
  roomId?: string,
): RoomUnreadCursor | undefined {
  const ordered = sortAndDeduplicateMessages(messages, roomId);
  for (let i = ordered.length - 1; i >= 0; i -= 1) {
    const item = ordered[i];
    if (item.status === 'pending' || item.status === 'failed') continue;
    if (!item.messageId || !item.serverTimestamp) continue;
    return {
      serverTimestamp: item.serverTimestamp,
      messageId: item.messageId,
    };
  }
  return undefined;
}

export function lookupReplyTarget(
  messages: readonly RoomMessage[],
  replyToId?: string,
): RoomMessage | undefined {
  if (!replyToId) return undefined;
  return messages.find((item) => item.messageId === replyToId);
}

export function formatReplyPreviewText(
  target: RoomMessage | undefined,
  blockedAuthorIds: ReadonlySet<string>,
  mutedAuthorIds: ReadonlySet<string>,
): string {
  if (!target) return 'Original message is not loaded.';
  if (target.deleted) return 'This message was deleted.';
  if (blockedAuthorIds.has(target.authorId)) return 'Message from a blocked participant.';
  if (mutedAuthorIds.has(target.authorId)) return 'Message from a muted participant.';
  const compact = target.body.replace(/\s+/g, ' ').trim();
  const chars = Array.from(compact);
  if (chars.length <= 96) return compact;
  return `${chars.slice(0, 95).join('')}…`;
}

export function computeSlowModeRemainingSeconds(
  memberState?: RoomMemberState,
  now?: string | number,
): number {
  if (!memberState) return 0;
  if (
    typeof memberState.slowModeRemainingSeconds === 'number' &&
    Number.isFinite(memberState.slowModeRemainingSeconds) &&
    memberState.slowModeRemainingSeconds > 0
  ) {
    return Math.ceil(memberState.slowModeRemainingSeconds);
  }
  if (!memberState.slowModeUntil) return 0;
  const untilMs = parseTimestampMs(memberState.slowModeUntil);
  if (untilMs === undefined) return 0;
  const nowMs =
    typeof now === 'number'
      ? now
      : typeof now === 'string'
        ? parseTimestampMs(now)
        : undefined;
  if (nowMs === undefined) return 0;
  const remaining = Math.ceil((untilMs - nowMs) / 1000);
  return remaining > 0 ? remaining : 0;
}

export function formatSlowModeDuration(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  if (total === 0) return '';
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  const rem = total % 60;
  return rem === 0 ? `${minutes}m` : `${minutes}m ${rem}s`;
}

export function isRestrictedAccessState(accessState?: RoomAccessState): boolean {
  return accessState === 'revoked' || accessState === 'banned' || accessState === 'inaccessible';
}

export function canPostInRoom(args: {
  room?: RoomSummary;
  memberState?: RoomMemberState;
  connectionState: RoomConnectionState;
  slowModeSeconds: number;
  sending?: boolean;
}): boolean {
  const { room, memberState, connectionState, slowModeSeconds, sending } = args;
  if (!room) return false;
  const effectiveAccess = memberState?.accessState ?? room.accessState;
  const joined = memberState ? memberState.joined : room.joined;
  if (!joined) return false;
  if (isRestrictedAccessState(effectiveAccess) || effectiveAccess === 'invite-required') {
    return false;
  }
  if (connectionState !== 'online') return false;
  if (slowModeSeconds > 0) return false;
  if (sending) return false;
  return true;
}

export function formatMessageTimestamp(iso: string): string {
  const ms = parseTimestampMs(iso);
  if (ms === undefined) return iso;
  const date = new Date(ms);
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${day}/${month} · ${hours}:${minutes} UTC`;
}

export function formatReportReason(reason: string): string {
  const match = REPORT_REASON_OPTIONS.find((item) => item.value === reason);
  return match ? match.label : reason;
}

export function generateClientSendId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `cmsg-${crypto.randomUUID()}`;
  }
  return `cmsg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function sanitizeDisplayAlias(alias: string): string {
  const trimmed = collapseSpaces(alias);
  if (!trimmed || trimmed.includes('@') || EMAIL_PATTERN.test(trimmed)) {
    return 'Participant';
  }
  return trimmed;
}

export function isRoomUnread(room: RoomSummary, computedUnread?: number): number {
  if (typeof room.unreadCount === 'number' && Number.isFinite(room.unreadCount)) {
    return Math.max(0, Math.floor(room.unreadCount));
  }
  return Math.max(0, computedUnread ?? 0);
}
