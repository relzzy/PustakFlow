import { z } from 'zod';
import {
  assertAllowlistedSharePayload,
  type RoomSharePayload,
  type RoomShareReply,
} from '@/lib/room-share';
import {
  buildModerationActionIntent,
  type ModerationActionIntent,
  type ModerationCapabilities,
} from '@/lib/room-moderation';
import { reduceRoom, type RoomEvent, type RoomSnapshot } from '@/lib/room-state';

export type PilotDecisionRecord = {
  decision: 'HOLD' | 'GO';
  recordedAt: string;
  envFlag: 'PUSTAKFLOW_ROOMS_ENABLED';
  requiredValue: '1';
  responseOwner: string;
  moderatorCoverage: string;
  cohortPolicy: string;
  rollback: string;
  monitoring: readonly string[];
  requiredBeforeGo: readonly string[];
};

/**
 * Pilot launch decision record for CHE-40.
 * Stays HOLD until two real permitted adult accounts, a named moderator,
 * verified appeal routing, and a live emergency shutdown drill are signed off.
 */
export const ROOMS_PILOT_DECISION: Readonly<PilotDecisionRecord> = Object.freeze({
  decision: 'HOLD',
  recordedAt: '2026-12-26',
  envFlag: 'PUSTAKFLOW_ROOMS_ENABLED',
  requiredValue: '1',
  responseOwner: 'Relzzy (product & server owner)',
  moderatorCoverage: 'Named primary + backup adult moderator required before enabling pilot cohort',
  cohortPolicy: 'Single invite-only verified-adult cohort; minors strictly excluded; no public channels or DMs',
  rollback: 'Unset PUSTAKFLOW_ROOMS_ENABLED (or set != 1) and redeploy/restart; Rooms UI and APIs fail closed immediately with 503',
  monitoring: [
    '5xx and 403 error rates on /api/rooms/** (metadata only, zero message bodies)',
    'Open moderation report count and triage SLA (critical: 15m, high: 1h, standard: 24h)',
    'Revocation and ban propagation latency across connected clients',
    'Rejected outbound RoomShare payloads failing strict allowlist inspection',
  ],
  requiredBeforeGo: [
    'Two real verified-adult accounts completing join, send, reply, duplicate retry, reconnect, and live revocation',
    'One ineligible/minor account confirmed denied at directory, API, and Realtime subscription layers',
    'Report -> triage -> content removal/ban -> appeal routing exercised with a named moderator',
    'Emergency shutdown rehearsal turning PUSTAKFLOW_ROOMS_ENABLED off without breaking local reading',
    'Explicit human approval recorded in CHE-40 before unhiding Rooms in masthead (CHE-43)',
  ],
});

export function isRoomsPilotEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.PUSTAKFLOW_ROOMS_ENABLED?.trim() === '1';
}

export const moderationIntentSchema = z
  .object({
    caseId: z.string().trim().min(1).max(128),
    caseVersion: z.number().int().min(1),
    roomId: z.string().uuid(),
    action: z.enum([
      'triage',
      'remove_content',
      'set_slow_mode',
      'ban_member',
      'escalate',
      'close_case',
      'send_reporter_feedback',
    ]),
    reasonCode: z.enum([
      'harassment',
      'spam',
      'privacy',
      'off-topic',
      'unsafe-content',
      'hate-speech',
      'other',
    ]),
    note: z.string().max(500).optional(),
    durationSeconds: z.number().int().min(0).max(365 * 24 * 60 * 60).optional(),
    reporterFeedback: z.string().max(400).optional(),
    clientActionId: z.string().trim().min(4).max(128),
    requestedAt: z.string().min(1).max(64),
  })
  .strict();

export function validateModerationIntent(
  raw: unknown,
): { ok: true; value: ModerationActionIntent } | { ok: false; reason: string } {
  const parsed = moderationIntentSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, reason: 'Invalid moderation action payload.' };
  }
  return { ok: true, value: parsed.data };
}

/** Fail-closed server capability bundle for non-moderators vs verified moderators. */
export function resolvePilotModerationCapabilities(isModerator: boolean): ModerationCapabilities {
  if (!isModerator) {
    return {
      canViewQueue: false,
      canTriage: false,
      canRemoveContent: false,
      canSetSlowMode: false,
      canBanMember: false,
      canEscalate: false,
      canCloseCase: false,
      canSendReporterFeedback: false,
    };
  }
  return {
    canViewQueue: true,
    canTriage: true,
    canRemoveContent: true,
    canSetSlowMode: true,
    canBanMember: true,
    canEscalate: true,
    canCloseCase: true,
    canSendReporterFeedback: true,
  };
}

/**
 * Inspects an outbound RoomShare payload against CHE-36's strict allowlist
 * before submitting to /api/rooms/**.
 */
export function verifyOutboundSharePayload(
  candidate: unknown,
): { ok: true; payload: RoomSharePayload } | { ok: false; reason: string } {
  if (!assertAllowlistedSharePayload(candidate)) {
    return {
      ok: false,
      reason: 'Outbound room-share payload contains disallowed or missing fields.',
    };
  }
  return { ok: true, payload: candidate };
}

export function replyBookmarksStorageKey(scope: string): string {
  const safe = scope.startsWith('user:') ? `u_${scope.slice(5)}` : 'guest';
  return `pustakflow.scope.${safe}.room-reply-bookmarks`;
}

export type LocalReplyBookmark = {
  messageId: string;
  roomId: string;
  authorAlias: string;
  body: string;
  savedAt: string;
};

export type LocalReplyBookmarkStore = {
  list: () => LocalReplyBookmark[];
  has: (messageId: string) => boolean;
  toggle: (reply: RoomShareReply, nowIso?: string) => LocalReplyBookmark[];
  clear: () => void;
};

/**
 * Local-only private bookmark storage for helpful peer replies (CHE-40).
 * Scoped per account; never uploaded to Supabase or shared back to any room.
 */
export function createLocalReplyBookmarkStore(
  scope: string,
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
): LocalReplyBookmarkStore {
  const key = replyBookmarksStorageKey(scope);
  const backing =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? (() => {
            try {
              return window.localStorage;
            } catch {
              return null;
            }
          })()
        : null;

  let ephemeral: LocalReplyBookmark[] = [];

  function read(): LocalReplyBookmark[] {
    if (!backing) return ephemeral.map((b) => ({ ...b }));
    try {
      const raw = backing.getItem(key);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (b): b is LocalReplyBookmark =>
          Boolean(b) &&
          typeof b === 'object' &&
          typeof (b as LocalReplyBookmark).messageId === 'string' &&
          typeof (b as LocalReplyBookmark).roomId === 'string' &&
          typeof (b as LocalReplyBookmark).body === 'string',
      );
    } catch {
      return [];
    }
  }

  function write(items: readonly LocalReplyBookmark[]): LocalReplyBookmark[] {
    const clean = items.map((b) => ({ ...b }));
    ephemeral = clean;
    if (backing) {
      try {
        backing.setItem(key, JSON.stringify(clean));
      } catch {
        // Private browsing or quota errors degrade to RAM-only.
      }
    }
    return clean;
  }

  return {
    list: read,
    has(messageId) {
      return read().some((b) => b.messageId === messageId);
    },
    toggle(reply, nowIso = new Date().toISOString()) {
      const current = read();
      const exists = current.some((b) => b.messageId === reply.messageId);
      if (exists) {
        return write(current.filter((b) => b.messageId !== reply.messageId));
      }
      return write([
        ...current,
        {
          messageId: reply.messageId,
          roomId: reply.roomId,
          authorAlias: reply.authorAlias,
          body: reply.body,
          savedAt: nowIso,
        },
      ]);
    },
    clear() {
      ephemeral = [];
      if (backing) {
        try {
          backing.removeItem(key);
        } catch {
          // Ignore storage removal errors.
        }
      }
    },
  };
}

export function createInitialPilotSnapshot(accountScopeId: string | null): RoomSnapshot {
  return {
    accountScopeId,
    sessionGeneration: 1,
    connection: 'online',
    rooms: {},
    mutedAuthorIds: {},
    blockedAuthorIds: {},
  };
}

export function applyPilotRoomEvent(snapshot: RoomSnapshot, event: RoomEvent): RoomSnapshot {
  return reduceRoom(snapshot, event);
}

export { buildModerationActionIntent };
