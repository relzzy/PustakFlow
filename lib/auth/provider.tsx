'use client';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import * as repo from '@/lib/repository';
import {
  AUTH_BROADCAST_CHANNEL,
  AUTH_BROADCAST_KEY,
  GUEST_SCOPE,
  emptyPreferences,
  guestPrefsKey,
  isStorageBlocked,
  normalizeDisplayName,
  normalizeLanguage,
  normalizePaths,
  normalizeTourCheckpoint,
  safeGetItem,
  safeNextPath,
  safeSetItem,
  scopeForUser,
  setScopeSignal,
  userIdFromScope,
} from './scope';
import { createSupabaseAccountAdapter, type AccountDataAdapter } from './remote';
import {
  dismissLegacyMigration,
  inspectLegacyLibrary,
  migrateLegacyLibrary,
} from './migration';
import type {
  AccountError,
  AccountPreferences,
  AccountStatus,
  AccountUserSummary,
  LearningPath,
  LegacyLibraryStatus,
  LegacyMigrationResult,
  SupportedLanguage,
  TourCheckpoint,
} from './types';

function readGuestPrefs(scope: string): AccountPreferences {
  const raw = safeGetItem(guestPrefsKey(scope));
  if (!raw) return emptyPreferences();
  try {
    const parsed = JSON.parse(raw) as Partial<AccountPreferences>;
    return {
      displayName: normalizeDisplayName(parsed.displayName ?? ''),
      language: normalizeLanguage(parsed.language ?? 'en'),
      paths: normalizePaths(Array.isArray(parsed.paths) ? parsed.paths : []),
      tutorial: normalizeTourCheckpoint(parsed.tutorial ?? null),
    };
  } catch {
    return emptyPreferences();
  }
}

function writeGuestPrefs(scope: string, prefs: AccountPreferences) {
  safeSetItem(guestPrefsKey(scope), JSON.stringify(prefs));
}

export type AccountContextValue = {
  status: AccountStatus;
  scope: string;
  configured: boolean;
  storageBlocked: boolean;
  user: AccountUserSummary | null;
  preferences: AccountPreferences;
  error: AccountError | null;
  saving: boolean;
  legacy: LegacyLibraryStatus;
  migrating: boolean;
  signInWithGoogle: (next?: string) => Promise<{ ok: boolean; error?: AccountError }>;
  signOut: () => Promise<{ ok: boolean; error?: AccountError }>;
  saveDisplayName: (displayName: string) => Promise<{ ok: boolean; error?: AccountError }>;
  saveLanguage: (language: SupportedLanguage) => Promise<{ ok: boolean; error?: AccountError }>;
  savePaths: (paths: LearningPath[]) => Promise<{ ok: boolean; error?: AccountError }>;
  saveTourCheckpoint: (checkpoint: TourCheckpoint) => Promise<{ ok: boolean; error?: AccountError }>;
  refreshAccount: () => Promise<void>;
  refreshLegacyStatus: () => Promise<void>;
  migrateLegacy: (signal?: AbortSignal) => Promise<LegacyMigrationResult>;
  dismissLegacy: () => void;
  clearError: () => void;
};

const AccountContext = createContext<AccountContextValue | null>(null);

function broadcastAuthChange(scope: string) {
  if (typeof window === 'undefined') return;
  const message = { type: 'scope-change', scope, ts: Date.now() };
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
      channel.postMessage(message);
      channel.close();
    }
  } catch {
    /* BroadcastChannel may be unavailable in older/restricted contexts. */
  }
  safeSetItem(AUTH_BROADCAST_KEY, JSON.stringify(message));
}

function toAccountError(err: unknown): AccountError {
  if (err && typeof err === 'object' && 'status' in err) {
    const status = (err as { status?: number }).status;
    if (status === 401 || status === 403) {
      return { code: 'expired', message: 'Your session expired. Sign in again or continue as guest.' };
    }
  }
  if (err instanceof Error && /network|fetch/i.test(err.message)) {
    return { code: 'network', message: 'Could not reach the account service. Check your connection.' };
  }
  return { code: 'unknown', message: 'Could not complete the account request.' };
}

export function AccountProvider({
  children,
  gateWhenPending = true,
  adapterOverride,
}: {
  children: ReactNode;
  gateWhenPending?: boolean;
  adapterOverride?: AccountDataAdapter;
}) {
  const configured = isSupabaseConfigured();
  const [status, setStatus] = useState<AccountStatus>(configured ? 'pending' : 'guest');
  const [scope, setScope] = useState<string>(GUEST_SCOPE);
  const [user, setUser] = useState<AccountUserSummary | null>(null);
  const [preferences, setPreferences] = useState<AccountPreferences>(() => emptyPreferences());
  const [error, setError] = useState<AccountError | null>(null);
  const [saving, setSaving] = useState(false);
  const [storageBlocked, setStorageBlocked] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [legacy, setLegacy] = useState<LegacyLibraryStatus>({
    checked: false,
    exists: false,
    documentCount: 0,
    dismissed: false,
    migrated: false,
  });

  const generationRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const scopeRef = useRef<string>(GUEST_SCOPE);

  const adapter = useMemo<AccountDataAdapter | null>(() => {
    if (adapterOverride) return adapterOverride;
    const client = getSupabaseBrowserClient();
    return client ? createSupabaseAccountAdapter(client) : null;
  }, [adapterOverride]);

  const cancelInFlight = useCallback(() => {
    generationRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    return generationRef.current;
  }, []);

  const applyScope = useCallback((nextScope: string) => {
    scopeRef.current = nextScope;
    setScope(nextScope);
    setScopeSignal(nextScope);
    repo.setActiveScope(nextScope);
  }, []);

  const refreshLegacyForScope = useCallback(async (targetScope: string, gen: number) => {
    const result = await inspectLegacyLibrary(targetScope);
    if (generationRef.current !== gen || scopeRef.current !== targetScope) return;
    setLegacy(result);
  }, []);

  const hydrateGuest = useCallback(
    (gen: number, nextError: AccountError | null = null) => {
      if (generationRef.current !== gen) return;
      applyScope(GUEST_SCOPE);
      setUser(null);
      setPreferences(readGuestPrefs(GUEST_SCOPE));
      setError(nextError);
      setStatus('guest');
      void refreshLegacyForScope(GUEST_SCOPE, gen);
    },
    [applyScope, refreshLegacyForScope],
  );

  const hydrateVerifiedUser = useCallback(
    async (userId: string, emailHint: string | undefined, gen: number) => {
      const nextScope = scopeForUser(userId);
      // Gate UI and swap storage handles BEFORE fetching new user preferences.
      setStatus('pending');
      setPreferences(emptyPreferences());
      applyScope(nextScope);
      setUser({ id: userId, emailHint });
      setError(null);

      try {
        const loaded = adapter ? await adapter.load(userId) : emptyPreferences();
        if (generationRef.current !== gen || scopeRef.current !== nextScope) return;
        setPreferences(loaded);
        setStatus('signed-in');
        void refreshLegacyForScope(nextScope, gen);
      } catch (err) {
        if (generationRef.current !== gen || scopeRef.current !== nextScope) return;
        const parsed = toAccountError(err);
        if (parsed.code === 'expired') {
          hydrateGuest(gen, parsed);
          return;
        }
        setPreferences(emptyPreferences());
        setError(parsed);
        setStatus('signed-in');
        void refreshLegacyForScope(nextScope, gen);
      }
    },
    [adapter, applyScope, hydrateGuest, refreshLegacyForScope],
  );

  const verifySession = useCallback(async () => {
    const gen = cancelInFlight();
    setStorageBlocked(isStorageBlocked());

    if (!configured) {
      hydrateGuest(gen);
      return;
    }

    const client = getSupabaseBrowserClient();
    if (!client) {
      hydrateGuest(gen);
      return;
    }

    setStatus('pending');
    try {
      const { data, error: authError } = await client.auth.getUser();
      if (generationRef.current !== gen) return;

      if (authError) {
        const expired = authError.status === 401 || authError.status === 403;
        hydrateGuest(
          gen,
          expired
            ? { code: 'expired', message: 'Your session expired. Sign in again or continue as guest.' }
            : null,
        );
        return;
      }

      if (data.user?.id) {
        await hydrateVerifiedUser(data.user.id, data.user.email, gen);
      } else {
        hydrateGuest(gen);
      }
    } catch {
      if (generationRef.current !== gen) return;
      hydrateGuest(gen, {
        code: 'network',
        message: 'Could not verify your session. You can continue reading as guest.',
      });
    }
  }, [cancelInFlight, configured, hydrateGuest, hydrateVerifiedUser]);

  useEffect(() => {
    void Promise.resolve().then(() => verifySession());

    const client = getSupabaseBrowserClient();
    const authSub = client?.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      const gen = cancelInFlight();
      if (event === 'SIGNED_OUT' || !session?.user?.id) {
        hydrateGuest(gen);
        broadcastAuthChange(GUEST_SCOPE);
        return;
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        const nextScope = scopeForUser(session.user.id);
        if (nextScope !== scopeRef.current) {
          broadcastAuthChange(nextScope);
        }
        // Re-verify with getUser() instead of trusting raw session payload blindly.
        void client.auth.getUser().then(({ data, error: verifyError }) => {
          if (generationRef.current !== gen) return;
          if (verifyError || !data.user?.id) {
            hydrateGuest(gen, {
              code: 'expired',
              message: 'Your session expired. Sign in again or continue as guest.',
            });
            return;
          }
          void hydrateVerifiedUser(data.user.id, data.user.email, gen);
        });
      }
    });

    // Cross-tab reset listener (BroadcastChannel + localStorage event fallback).
    let channel: BroadcastChannel | null = null;
    const handleCrossTab = (incomingScope: string) => {
      if (incomingScope !== scopeRef.current) {
        void verifySession();
      }
    };
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
        channel.onmessage = (event) => {
          const data = event.data as { type?: string; scope?: string } | null;
          if (data?.type === 'scope-change' && typeof data.scope === 'string') {
            handleCrossTab(data.scope);
          }
        };
      }
    } catch {
      /* Ignore if unsupported. */
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key !== AUTH_BROADCAST_KEY || !event.newValue) return;
      try {
        const data = JSON.parse(event.newValue) as { type?: string; scope?: string };
        if (data?.type === 'scope-change' && typeof data.scope === 'string') {
          handleCrossTab(data.scope);
        }
      } catch {
        /* Ignore malformed messages. */
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      authSub?.data.subscription.unsubscribe();
      channel?.close();
      window.removeEventListener('storage', onStorage);
      abortRef.current?.abort();
    };
  }, [cancelInFlight, hydrateGuest, hydrateVerifiedUser, verifySession]);

  const signInWithGoogle = useCallback(async (next = '/') => {
    const client = getSupabaseBrowserClient();
    if (!client) {
      const err: AccountError = {
        code: 'unconfigured',
        message: 'Google sign-in is not configured yet. You can continue reading as guest.',
      };
      setError(err);
      return { ok: false, error: err };
    }
    setError(null);
    const target = safeNextPath(next, '/');
    const callbackUrl = new URL('/auth/callback', window.location.origin);
    callbackUrl.searchParams.set('next', target);

    try {
      const { error: oauthError } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: callbackUrl.toString(),
          scopes: 'openid email profile',
        },
      });
      if (oauthError) {
        const err = toAccountError(oauthError);
        setError(err);
        return { ok: false, error: err };
      }
      return { ok: true };
    } catch (caught) {
      const err = toAccountError(caught);
      setError(err);
      return { ok: false, error: err };
    }
  }, []);

  const signOut = useCallback(async () => {
    const gen = cancelInFlight();
    setError(null);
    setStatus('pending');
    setPreferences(emptyPreferences());

    const client = getSupabaseBrowserClient();
    try {
      if (client) {
        await client.auth.signOut({ scope: 'local' });
      }
      // Best-effort server cookie clearing too.
      await fetch('/auth/sign-out', {
        method: 'POST',
        headers: { 'x-pustakflow': '1' },
      }).catch(() => {});

      if (generationRef.current !== gen) return { ok: true };
      hydrateGuest(gen);
      broadcastAuthChange(GUEST_SCOPE);
      return { ok: true };
    } catch (caught) {
      if (generationRef.current !== gen) return { ok: false };
      const err = toAccountError(caught);
      hydrateGuest(gen, err);
      broadcastAuthChange(GUEST_SCOPE);
      return { ok: false, error: err };
    }
  }, [cancelInFlight, hydrateGuest]);

  const saveDisplayName = useCallback(
    async (raw: string) => {
      const opScope = scopeRef.current;
      const opGen = generationRef.current;
      const clean = normalizeDisplayName(raw);
      const userId = userIdFromScope(opScope);
      setSaving(true);
      setError(null);
      try {
        if (userId && adapter) {
          const saved = await adapter.saveDisplayName(userId, clean);
          if (generationRef.current !== opGen || scopeRef.current !== opScope) {
            return { ok: false };
          }
          setPreferences((prev) => ({ ...prev, displayName: saved }));
          return { ok: true };
        }
        const next: AccountPreferences = { ...preferences, displayName: clean };
        writeGuestPrefs(opScope, next);
        setPreferences(next);
        return { ok: true };
      } catch (caught) {
        const err = toAccountError(caught);
        if (generationRef.current === opGen && scopeRef.current === opScope) setError(err);
        return { ok: false, error: err };
      } finally {
        if (generationRef.current === opGen) setSaving(false);
      }
    },
    [adapter, preferences],
  );

  const saveLanguage = useCallback(
    async (raw: SupportedLanguage) => {
      const opScope = scopeRef.current;
      const opGen = generationRef.current;
      const clean = normalizeLanguage(raw);
      const userId = userIdFromScope(opScope);
      setSaving(true);
      setError(null);
      try {
        if (userId && adapter) {
          const saved = await adapter.saveLanguage(userId, clean);
          if (generationRef.current !== opGen || scopeRef.current !== opScope) {
            return { ok: false };
          }
          setPreferences((prev) => ({ ...prev, language: saved }));
          return { ok: true };
        }
        const next: AccountPreferences = { ...preferences, language: clean };
        writeGuestPrefs(opScope, next);
        setPreferences(next);
        return { ok: true };
      } catch (caught) {
        const err = toAccountError(caught);
        if (generationRef.current === opGen && scopeRef.current === opScope) setError(err);
        return { ok: false, error: err };
      } finally {
        if (generationRef.current === opGen) setSaving(false);
      }
    },
    [adapter, preferences],
  );

  const savePaths = useCallback(
    async (paths: LearningPath[]) => {
      const opScope = scopeRef.current;
      const opGen = generationRef.current;
      const userId = userIdFromScope(opScope);
      setSaving(true);
      setError(null);
      try {
        if (userId && adapter) {
          const saved = await adapter.replacePaths(userId, paths);
          if (generationRef.current !== opGen || scopeRef.current !== opScope) {
            return { ok: false };
          }
          setPreferences((prev) => ({ ...prev, paths: saved }));
          return { ok: true };
        }
        const normalized = normalizePaths(
          paths.map((item, position) => ({ id: '', role: item.role, steps: item.steps, position })),
        );
        const next: AccountPreferences = { ...preferences, paths: normalized };
        writeGuestPrefs(opScope, next);
        setPreferences(next);
        return { ok: true };
      } catch (caught) {
        const err = toAccountError(caught);
        if (generationRef.current === opGen && scopeRef.current === opScope) setError(err);
        return { ok: false, error: err };
      } finally {
        if (generationRef.current === opGen) setSaving(false);
      }
    },
    [adapter, preferences],
  );

  // Preserve the order of fast transitions (especially Skip during a pending
  // navigation) even when the remote upserts would otherwise finish out of order.
  const tourWrites = useRef(Promise.resolve());
  const saveTourCheckpoint = useCallback(
    async (checkpoint: TourCheckpoint) => {
      const opScope = scopeRef.current;
      const opGen = generationRef.current;
      const clean = normalizeTourCheckpoint(checkpoint);
      if (!clean) {
        return {
          ok: false,
          error: { code: 'invalid' as const, message: 'Invalid tutorial checkpoint.' },
        };
      }
      const userId = userIdFromScope(opScope);
      try {
        if (userId && adapter) {
          // Advance immediately, even on a slow connection. A delayed save must
          // never reopen an earlier step after the reader has already skipped it.
          setPreferences((prev) => ({ ...prev, tutorial: clean }));
          const write = tourWrites.current.then(() => {
            if (generationRef.current !== opGen || scopeRef.current !== opScope) return;
            return adapter.saveTour(userId, clean);
          });
          tourWrites.current = write.then(() => undefined, () => undefined);
          const saved = await write;
          if (!saved) return { ok: false };
          if (generationRef.current !== opGen || scopeRef.current !== opScope) {
            return { ok: false };
          }
          return { ok: true };
        }
        const next: AccountPreferences = { ...preferences, tutorial: clean };
        writeGuestPrefs(opScope, next);
        setPreferences(next);
        return { ok: true };
      } catch (caught) {
        const err = toAccountError(caught);
        if (generationRef.current === opGen && scopeRef.current === opScope) setError(err);
        return { ok: false, error: err };
      }
    },
    [adapter, preferences],
  );

  const refreshLegacyStatus = useCallback(async () => {
    await refreshLegacyForScope(scopeRef.current, generationRef.current);
  }, [refreshLegacyForScope]);

  const migrateLegacy = useCallback(async (signal?: AbortSignal) => {
    const targetScope = scopeRef.current;
    const gen = generationRef.current;
    setMigrating(true);
    try {
      const result = await migrateLegacyLibrary({ targetScope, signal });
      if (generationRef.current === gen && scopeRef.current === targetScope) {
        await refreshLegacyForScope(targetScope, gen);
      }
      return result;
    } finally {
      if (generationRef.current === gen) setMigrating(false);
    }
  }, [refreshLegacyForScope]);

  const dismissLegacy = useCallback(() => {
    dismissLegacyMigration(scopeRef.current);
    setLegacy((prev) => ({ ...prev, dismissed: true }));
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<AccountContextValue>(
    () => ({
      status,
      scope,
      configured,
      storageBlocked,
      user,
      preferences,
      error,
      saving,
      legacy,
      migrating,
      signInWithGoogle,
      signOut,
      saveDisplayName,
      saveLanguage,
      savePaths,
      saveTourCheckpoint,
      refreshAccount: verifySession,
      refreshLegacyStatus,
      migrateLegacy,
      dismissLegacy,
      clearError,
    }),
    [
      status,
      scope,
      configured,
      storageBlocked,
      user,
      preferences,
      error,
      saving,
      legacy,
      migrating,
      signInWithGoogle,
      signOut,
      saveDisplayName,
      saveLanguage,
      savePaths,
      saveTourCheckpoint,
      verifySession,
      refreshLegacyStatus,
      migrateLegacy,
      dismissLegacy,
      clearError,
    ],
  );

  return (
    <AccountContext.Provider value={value}>
      {gateWhenPending && status === 'pending' ? (
        <div
          role="status"
          aria-live="polite"
          style={{
            minHeight: '40vh',
            display: 'grid',
            placeItems: 'center',
            color: 'var(--muted)',
            fontSize: '0.95rem',
          }}
        >
          Checking account session…
        </div>
      ) : (
        children
      )}
    </AccountContext.Provider>
  );
}

export function useAccount(): AccountContextValue {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error('AccountProvider missing');
  return ctx;
}

export function useAccountScope(): string {
  return useAccount().scope;
}

export function usePrivatePreferences() {
  const { preferences, saveDisplayName, saveLanguage, savePaths, saving, error } = useAccount();
  return { preferences, saveDisplayName, saveLanguage, savePaths, saving, error };
}

export function useTourCheckpoint() {
  const { preferences, saveTourCheckpoint } = useAccount();
  return { checkpoint: preferences.tutorial, saveTourCheckpoint };
}
