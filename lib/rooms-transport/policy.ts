import { z } from 'zod';
import type { InvalidationKind, PersistedRoomMessage, RoomEvent } from '@/lib/room-state';
import { MAX_ATTACHMENTS_PER_MESSAGE } from './attachments';

export const MAX_ROOM_MESSAGE_CHARS = 1200;
export const MAX_ROOM_ALIAS_CHARS = 32;

/** Rooms stay disabled until explicit pilot sign-off. */
export function isRoomsEnabled(): boolean {
  return process.env.PUSTAKFLOW_ROOMS_ENABLED?.trim() === '1';
}

const UNSOLICITED_LINK_RE = /(https?:\/\/|www\.|mailto:|tel:|data:)/i;

export const roomMessageInputSchema = z
  .object({
    body: z
      .string()
      .transform((s) => s.trim())
      .refine((s) => s.length <= MAX_ROOM_MESSAGE_CHARS, {
        message: `Message must be ${MAX_ROOM_MESSAGE_CHARS} characters or fewer.`,
      })
      .refine((s) => !UNSOLICITED_LINK_RE.test(s), {
        message: 'External links are disabled in study rooms.',
      }),
    clientSendId: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9_-]{8,100}$/, 'Invalid clientSendId.'),
    replyToId: z.string().uuid().optional(),
    attachmentIds: z
      .array(z.string().uuid())
      .max(MAX_ATTACHMENTS_PER_MESSAGE, `Attach up to ${MAX_ATTACHMENTS_PER_MESSAGE} files per message.`)
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const hasAttachments = Boolean(data.attachmentIds && data.attachmentIds.length > 0);
    if (!hasAttachments && data.body.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['body'],
        message: `Message must be 1 to ${MAX_ROOM_MESSAGE_CHARS} characters.`,
      });
    }
  });

export function validateAlias(raw: string): string | null {
  const clean = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (clean.length < 2 || clean.length > MAX_ROOM_ALIAS_CHARS) return null;
  if (clean.includes('@')) return null; // Never allow emails as room aliases.
  return clean;
}

export type MembershipGate = {
  isAdultVerified: boolean;
  revokedAt?: string | null;
  status: 'active' | 'banned' | 'left';
  mutedUntil?: string | null;
  lastPostAtMs?: number | null;
  slowModeSeconds?: number;
};

export function canMemberPost(
  gate: MembershipGate,
  nowMs = Date.now(),
): { allowed: true } | { allowed: false; status: 403 | 429; reason: string } {
  if (!gate.isAdultVerified || gate.revokedAt) {
    return { allowed: false, status: 403, reason: 'Adult room eligibility is required.' };
  }
  if (gate.status !== 'active') {
    return { allowed: false, status: 403, reason: 'Active room membership is required.' };
  }
  if (gate.mutedUntil && Date.parse(gate.mutedUntil) > nowMs) {
    return { allowed: false, status: 403, reason: 'You are temporarily muted in this room.' };
  }
  const slowMs = (gate.slowModeSeconds ?? 0) * 1000;
  if (slowMs > 0 && gate.lastPostAtMs && nowMs - gate.lastPostAtMs < slowMs) {
    return { allowed: false, status: 429, reason: 'Slow mode is active. Wait a moment before posting.' };
  }
  return { allowed: true };
}

/**
 * ID-only private Realtime invalidation payload.
 * Never includes message bodies, emails, aliases, or document text.
 */
export type RoomInvalidationPayload = {
  eventId: string;
  roomId: string;
  messageId: string;
  kind: InvalidationKind;
  emittedAt: string;
};

export function buildInvalidationPayload(args: {
  eventId: string;
  roomId: string;
  messageId: string;
  kind: InvalidationKind;
  emittedAt?: string;
}): RoomInvalidationPayload {
  return {
    eventId: args.eventId,
    roomId: args.roomId,
    messageId: args.messageId,
    kind: args.kind,
    emittedAt: args.emittedAt ?? new Date().toISOString(),
  };
}

export function privateRoomChannelName(roomId: string): string {
  return `room:${roomId}:private`;
}

export function toInvalidationEvent(
  payload: RoomInvalidationPayload,
  accountScopeId: string,
  sessionGeneration: number,
): RoomEvent {
  return {
    type: 'invalidation_received',
    roomId: payload.roomId,
    eventId: payload.eventId,
    messageIds: [payload.messageId],
    kind: payload.kind,
    accountScopeId,
    sessionGeneration,
  };
}

export function toPersistedRoomMessage(row: {
  id: string;
  room_id: string;
  author_id: string;
  alias: string;
  body?: string | null;
  server_timestamp: string;
  reply_to_id?: string | null;
  client_send_id?: string | null;
  deleted_at?: string | null;
}): PersistedRoomMessage {
  const deleted = Boolean(row.deleted_at);
  return {
    roomId: row.room_id,
    messageId: row.id,
    authorId: row.author_id,
    alias: row.alias,
    body: deleted ? undefined : (row.body ?? undefined),
    serverTimestamp: row.server_timestamp,
    replyToId: row.reply_to_id ?? undefined,
    clientSendId: row.client_send_id ?? undefined,
    deleted,
    deletedAt: row.deleted_at ?? undefined,
  };
}
