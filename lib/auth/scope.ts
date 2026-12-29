import { z } from 'zod';
import type {
  AccountPreferences,
  LearningPath,
  StoredLearningPath,
  SupportedLanguage,
  TourCheckpoint,
} from './types';

export const GUEST_SCOPE = 'guest' as const;
export const LEGACY_DB_NAME = 'pustakflow' as const;
export const ACTIVE_SCOPE_POINTER_KEY = 'pustakflow.active-scope' as const;
export const AUTH_BROADCAST_CHANNEL = 'pustakflow.auth-sync' as const;
export const AUTH_BROADCAST_KEY = 'pustakflow.auth-event' as const;

const USER_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function scopeForUser(userId: string | null | undefined): string {
  const trimmed = userId?.trim();
  if (!trimmed || !USER_ID_RE.test(trimmed)) return GUEST_SCOPE;
  return `user:${trimmed}`;
}

export function isValidScope(scope: string | null | undefined): scope is string {
  if (!scope) return false;
  if (scope === GUEST_SCOPE) return true;
  if (!scope.startsWith('user:')) return false;
  return USER_ID_RE.test(scope.slice(5));
}

export function userIdFromScope(scope: string): string | null {
  return scope.startsWith('user:') && isValidScope(scope) ? scope.slice(5) : null;
}

/**
 * Maps an account scope to a distinct IndexedDB database name.
 * Never returns the unscoped legacy database name `pustakflow`.
 */
export function dbNameForScope(scope: string): string {
  const safe = isValidScope(scope) ? scope : GUEST_SCOPE;
  if (safe === GUEST_SCOPE) return 'pustakflow.guest';
  return `pustakflow.acct.${safe.slice(5)}`;
}

export function appearanceKeyForScope(scope: string): string {
  return `pustakflow.scope.${encodeScope(scope)}.appearance`;
}

export function studyPlanKeyForScope(scope: string): string {
  return `pustakflow.scope.${encodeScope(scope)}.study-plan.v1`;
}

export function pendingJournalKey(scope: string, docId: string, field: 'mark' | 'position'): string {
  return `pustakflow.scope.${encodeScope(scope)}.pending.${docId}.${field}`;
}

export function changeSignalKey(scope: string): string {
  return `pustakflow.scope.${encodeScope(scope)}.change`;
}

export function guestPrefsKey(scope: string): string {
  return `pustakflow.scope.${encodeScope(scope)}.prefs.v1`;
}

export function legacyDecisionKey(scope: string): string {
  return `pustakflow.scope.${encodeScope(scope)}.legacy-migration.v1`;
}

function encodeScope(scope: string): string {
  const safe = isValidScope(scope) ? scope : GUEST_SCOPE;
  return safe === GUEST_SCOPE ? 'guest' : `u_${safe.slice(5)}`;
}

/**
 * Validates an OAuth or sign-in return target so it can only point to a local
 * app path and never loops through auth callback/sign-out handlers.
 */
export function safeNextPath(raw: string | null | undefined, fallback = '/'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const value = raw.trim();
  if (!value.startsWith('/')) return fallback;
  if (value.startsWith('//') || value.startsWith('/\\')) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return fallback;

  let parsed: URL;
  try {
    parsed = new URL(value, 'https://local.invalid');
  } catch {
    return fallback;
  }
  if (parsed.origin !== 'https://local.invalid') return fallback;
  const pathname = parsed.pathname;
  if (pathname.startsWith('/auth/callback') || pathname.startsWith('/auth/sign-out')) {
    return fallback;
  }
  return `${pathname}${parsed.search}${parsed.hash}`;
}

// Validation schemas — treat all path strings and display names as inert data.
export const languageSchema = z.enum([
  'en',
  'hi',
  'bn',
  'ta',
  'te',
  'kn',
  'ml',
  'mr',
  'gu',
  'pa',
  'od',
]);

export const displayNameSchema = z
  .string()
  .transform((s) => s.replace(/[\u0000-\u001f\u007f]/g, '').trim())
  .refine((s) => s.length <= 120, 'Display name must be 120 characters or fewer.');

export const learningPathSchema = z.object({
  role: z
    .string()
    .transform((s) => s.trim())
    .refine((s) => s.length >= 1 && s.length <= 80, 'Role must be 1 to 80 characters.'),
  steps: z
    .array(
      z
        .string()
        .transform((s) => s.trim())
        .refine((s) => s.length >= 1 && s.length <= 120, 'Step must be 1 to 120 characters.'),
    )
    .max(12),
});

export const tourCheckpointSchema = z.object({
  version: z.number().int().positive(),
  step: z
    .string()
    .transform((s) => s.trim())
    .refine((s) => s.length >= 1 && s.length <= 80, 'Step must be 1 to 80 characters.'),
  status: z.enum(['active', 'skipped', 'complete']),
});

export function normalizeDisplayName(raw: unknown): string {
  const parsed = displayNameSchema.safeParse(typeof raw === 'string' ? raw : '');
  return parsed.success ? parsed.data : '';
}

export function normalizeLanguage(raw: unknown): SupportedLanguage {
  const parsed = languageSchema.safeParse(raw);
  return parsed.success ? parsed.data : 'en';
}

export function normalizePath(raw: LearningPath): LearningPath | null {
  const parsed = learningPathSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function normalizePaths(raw: readonly StoredLearningPath[]): StoredLearningPath[] {
  const seen = new Set<string>();
  const result: StoredLearningPath[] = [];
  raw.forEach((item, index) => {
    const clean = normalizePath(item);
    if (!clean) return;
    const key = `${clean.role}::${clean.steps.join('>')}`;
    if (seen.has(key)) return;
    seen.add(key);
    result.push({
      id: item.id?.trim() || stablePathId(clean, index),
      role: clean.role,
      steps: clean.steps,
      position: Number.isInteger(item.position) && item.position >= 0 ? item.position : index,
    });
  });
  return result.sort((a, b) => a.position - b.position);
}

export function stablePathId(path: LearningPath, index = 0): string {
  const seed = `${path.role}|${path.steps.join('|')}|${index}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `lp-${(hash >>> 0).toString(36)}`;
}

export function normalizeTourCheckpoint(raw: unknown): TourCheckpoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = tourCheckpointSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function emptyPreferences(): AccountPreferences {
  return {
    displayName: '',
    language: 'en',
    paths: [],
    tutorial: null,
  };
}

// Lightweight active-scope pointer shared between storage helpers and UI hooks.
let currentScope: string = GUEST_SCOPE;
const scopeListeners = new Set<(scope: string) => void>();

export function readStoredScopePointer(): string {
  if (typeof window === 'undefined') return GUEST_SCOPE;
  try {
    const raw = window.localStorage.getItem(ACTIVE_SCOPE_POINTER_KEY);
    return isValidScope(raw) ? raw : GUEST_SCOPE;
  } catch {
    return GUEST_SCOPE;
  }
}

export function writeStoredScopePointer(scope: string) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      ACTIVE_SCOPE_POINTER_KEY,
      isValidScope(scope) ? scope : GUEST_SCOPE,
    );
  } catch {
    /* Storage can be blocked in private browsing. */
  }
}

export function getScopeSignal(): string {
  return currentScope;
}

export function setScopeSignal(next: string) {
  const safe = isValidScope(next) ? next : GUEST_SCOPE;
  if (currentScope === safe) return;
  currentScope = safe;
  writeStoredScopePointer(safe);
  for (const listener of scopeListeners) listener(safe);
}

export function subscribeScopeSignal(listener: (scope: string) => void): () => void {
  scopeListeners.add(listener);
  return () => {
    scopeListeners.delete(listener);
  };
}

/**
 * Safe storage wrapper that degrades silently when localStorage is blocked.
 */
export function safeGetItem(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetItem(key: string, value: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function safeRemoveItem(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* Blocked storage. */
  }
}

export function isStorageBlocked(): boolean {
  if (typeof window === 'undefined') return false;
  const probe = 'pustakflow.__storage_probe__';
  try {
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return false;
  } catch {
    return true;
  }
}
