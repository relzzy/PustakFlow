import {
  mergeProgress,
  validateProgress,
  type MergeResult,
  type ProgressEvent,
} from '@/lib/progress-sync';
import type { PrivacyMemoryItem } from '@/components/privacy-view';

export type PrivacyFeatureFlags = {
  /** Free-form Smriti follow-up conversation (default OFF until verified). */
  freeFormChat: boolean;
  /** Opt-in cross-device allowlisted progress sync (default OFF until verified). */
  deviceSync: boolean;
  /** Live Rooms pilot surface (default OFF until pilot sign-off). */
  rooms: boolean;
  /** Cloud personalization for minors stays disabled pending safety review. */
  cloudPersonalizationForMinors: false;
};

export function readPrivacyFeatureFlags(
  env: Record<string, string | undefined> = process.env,
): PrivacyFeatureFlags {
  return {
    freeFormChat: env.SMRITI_FOLLOWUP_ENABLED?.trim() === 'true' || env.PUSTAKFLOW_CHAT_ENABLED?.trim() === '1',
    deviceSync: env.PUSTAKFLOW_SYNC_ENABLED?.trim() === '1',
    rooms: env.PUSTAKFLOW_ROOMS_ENABLED?.trim() === '1',
    cloudPersonalizationForMinors: false,
  };
}

export type DataInventoryEntry = {
  scope: 'local-only' | 'session-only' | 'server-optional';
  category: string;
  storedWhere: string;
  retention: string;
  includedInExport: boolean;
  neverUploaded?: boolean;
};

export const DATA_INVENTORY: readonly DataInventoryEntry[] = Object.freeze([
  {
    scope: 'local-only',
    category: 'Books, PDFs, TXT, notes, and extracted text',
    storedWhere: 'Browser IndexedDB (scoped per guest or verified account)',
    retention: 'Until removed by the reader or cleared on sign-out',
    includedInExport: false,
    neverUploaded: true,
  },
  {
    scope: 'local-only',
    category: 'Quiz attempts, mastery records, and review cards',
    storedWhere: 'Browser IndexedDB (scoped per guest or verified account)',
    retention: 'Until document deletion, local erase, or sign-out clear',
    includedInExport: true,
    neverUploaded: true,
  },
  {
    scope: 'local-only',
    category: 'Explicit local assistant memory notes',
    storedWhere: 'Browser localStorage (or RAM only during temporary sessions)',
    retention: 'Until forgotten, paused, cleared on sign-out, or erased',
    includedInExport: true,
    neverUploaded: true,
  },
  {
    scope: 'session-only',
    category: 'Voice recordings, transcripts, and follow-up conversation turns',
    storedWhere: 'Transient memory only (cleared on account switch or reload)',
    retention: 'Discarded immediately when session resets',
    includedInExport: false,
    neverUploaded: true,
  },
  {
    scope: 'server-optional',
    category: 'Profile display name, language, learning paths, tour checkpoint, and privacy settings',
    storedWhere: 'Supabase Postgres (owner-only RLS)',
    retention: 'Until updated or account deletion',
    includedInExport: true,
  },
  {
    scope: 'server-optional',
    category: 'Opt-in progress sync events (CHE-31 v1 allowlist only)',
    storedWhere: 'Supabase Postgres (owner-only RLS, gated behind PUSTAKFLOW_SYNC_ENABLED=1)',
    retention: 'Retains tombstones permanently until user forgets sync events or deletes account',
    includedInExport: true,
  },
]);

export const REAUTH_MAX_AGE_MS = 10 * 60 * 1000;

/**
 * Checks whether the current account session was freshly re-authenticated
 * before allowing destructive actions such as account deletion.
 */
export function isReauthFresh(
  lastSignInAt: string | number | null | undefined,
  nowMs: number = Date.now(),
  maxAgeMs: number = REAUTH_MAX_AGE_MS,
): boolean {
  if (lastSignInAt === null || lastSignInAt === undefined) return false;
  const signedInMs =
    typeof lastSignInAt === 'number' ? lastSignInAt : Date.parse(lastSignInAt);
  if (!Number.isFinite(signedInMs) || signedInMs > nowMs + 60_000) return false;
  return nowMs - signedInMs <= maxAgeMs;
}

export function memoryStorageKey(scope: string): string {
  const safe = scope.startsWith('user:') ? `u_${scope.slice(5)}` : 'guest';
  return `pustakflow.scope.${safe}.memory-notes`;
}

export type LocalMemoryStore = {
  list: () => PrivacyMemoryItem[];
  save: (items: readonly PrivacyMemoryItem[]) => PrivacyMemoryItem[];
  update: (id: string, value: string, nowIso?: string) => PrivacyMemoryItem[];
  forget: (id: string) => PrivacyMemoryItem[];
  clear: () => void;
};

/**
 * Scoped local memory store. When `temporary` is true (or browser storage is
 * unavailable), data stays strictly in process memory for the current session.
 */
export function createLocalMemoryStore(
  scope: string,
  options: { temporary?: boolean; storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null } = {},
): LocalMemoryStore {
  const key = memoryStorageKey(scope);
  const temporary = options.temporary === true;
  const backing =
    temporary
      ? null
      : options.storage !== undefined
        ? options.storage
        : typeof window !== 'undefined'
          ? (() => {
              try {
                return window.localStorage;
              } catch {
                return null;
              }
            })()
          : null;

  let ephemeral: PrivacyMemoryItem[] = [];

  function read(): PrivacyMemoryItem[] {
    if (!backing) return ephemeral.map((item) => ({ ...item }));
    try {
      const raw = backing.getItem(key);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (entry): entry is PrivacyMemoryItem =>
          Boolean(entry) &&
          typeof entry === 'object' &&
          typeof (entry as PrivacyMemoryItem).id === 'string' &&
          typeof (entry as PrivacyMemoryItem).label === 'string' &&
          typeof (entry as PrivacyMemoryItem).value === 'string',
      );
    } catch {
      return [];
    }
  }

  function write(items: readonly PrivacyMemoryItem[]): PrivacyMemoryItem[] {
    const clean = items.map((item) => ({ ...item }));
    ephemeral = clean;
    if (backing) {
      try {
        backing.setItem(key, JSON.stringify(clean));
      } catch {
        // Storage quota exhaustion or private browsing falls back to RAM.
      }
    }
    return clean;
  }

  return {
    list: read,
    save: write,
    update(id, value, nowIso = new Date().toISOString()) {
      return write(
        read().map((item) =>
          item.id === id ? { ...item, value, updatedAt: nowIso } : item,
        ),
      );
    },
    forget(id) {
      return write(read().filter((item) => item.id !== id));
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

/**
 * Pure offline progress sync queue adapter wrapping CHE-31's strict allowlist
 * and reconciliation helpers. Never forwards when sync is disabled or when an
 * event belongs to a different account.
 */
export function reconcileOfflineProgressBatch(args: {
  accountId: string;
  localEvents: unknown[];
  remoteEvents: unknown[];
  syncEnabled: boolean;
}): { ok: true; result: MergeResult } | { ok: false; errors: string[] } {
  const localCheck = validateProgress(args.localEvents);
  const remoteCheck = validateProgress(args.remoteEvents);
  const errors: string[] = [];
  if (!localCheck.ok) errors.push(...localCheck.errors.map((e) => `local: ${e}`));
  if (!remoteCheck.ok) errors.push(...remoteCheck.errors.map((e) => `remote: ${e}`));
  if (errors.length > 0) return { ok: false, errors };

  const localValid = (localCheck as { ok: true; events: ProgressEvent[] }).events;
  const remoteValid = (remoteCheck as { ok: true; events: ProgressEvent[] }).events;
  const result = mergeProgress(localValid, remoteValid, {
    accountId: args.accountId,
    syncEnabled: args.syncEnabled,
  });
  return { ok: true, result };
}

export function buildLocalExportPayload(args: {
  scope: string;
  exportedAt?: string;
  preferences: {
    displayName?: string;
    language?: string;
    explanationLanguage?: string;
    level?: string;
    memoryPaused?: boolean;
    clearOnSignOut?: boolean;
    optInProgressSync?: boolean;
  };
  memoryItems: readonly PrivacyMemoryItem[];
  pendingProgressEvents: readonly ProgressEvent[];
}) {
  return {
    exportVersion: 1,
    scope: args.scope,
    exportedAt: args.exportedAt ?? new Date().toISOString(),
    notes: 'Contains local preferences, explicit memory notes, and allowlisted progress events only. No raw PDF/TXT bytes or provider secrets.',
    preferences: { ...args.preferences },
    memoryItems: args.memoryItems.map((m) => ({
      id: m.id,
      label: m.label,
      value: m.value,
      ...(m.updatedAt ? { updatedAt: m.updatedAt } : {}),
    })),
    progressEvents: args.pendingProgressEvents.filter((e) => e.schemaVersion === 1),
  };
}
