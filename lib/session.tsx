'use client';
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from 'react';

import * as repo from './repository';
import type { Entry } from './repository';
import {
  GUEST_SCOPE,
  appearanceKeyForScope,
  changeSignalKey,
  getScopeSignal,
  subscribeScopeSignal,
} from './auth/scope';
import {
  MAX_USER_DOCUMENT_BYTES,
  deleteCloudDocument,
  listCloudDocuments,
  uploadDocumentToCloud,
} from './document-sync';
import { purgeDocumentReviewCards } from './integration/review-store';

export type { Entry } from './repository';
export type Appearance = {
  theme: 'paper' | 'night';
  font: 'Serif' | 'Sans';
  size: number;
  spacing: 'Tight' | 'Regular' | 'Loose';
  width: 'Narrow' | 'Medium' | 'Wide';
};
export const defaults: Appearance = {
  theme: 'paper',
  font: 'Serif',
  size: 0,
  spacing: 'Regular',
  width: 'Medium',
};

let appearanceScope = getScopeSignal();
let appearance: Appearance = defaults;
const listeners = new Set<() => void>();

function notifyAppearance() {
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function parseAppearance(raw: string | null): Appearance {
  if (!raw) return defaults;
  try {
    const a = JSON.parse(raw);
    if (
      a &&
      ['night', 'paper'].includes(a.theme) &&
      ['Serif', 'Sans'].includes(a.font) &&
      Number.isInteger(a.size) &&
      a.size >= -2 &&
      a.size <= 6 &&
      ['Tight', 'Regular', 'Loose'].includes(a.spacing) &&
      ['Narrow', 'Medium', 'Wide'].includes(a.width)
    ) {
      return a as Appearance;
    }
  } catch {
    /* Private browsing can block storage. */
  }
  return defaults;
}

function loadAppearanceForScope(scope: string) {
  appearanceScope = scope;
  try {
    appearance = parseAppearance(localStorage.getItem(appearanceKeyForScope(scope)));
  } catch {
    appearance = defaults;
  }
}

if (typeof window !== 'undefined') {
  loadAppearanceForScope(getScopeSignal());
  subscribeScopeSignal((nextScope) => {
    if (nextScope !== appearanceScope) {
      loadAppearanceForScope(nextScope);
      notifyAppearance();
    }
  });
  window.addEventListener('storage', (event) => {
    if (event.key === appearanceKeyForScope(appearanceScope)) {
      loadAppearanceForScope(appearanceScope);
      notifyAppearance();
    }
  });
}

function change(patch: Partial<Appearance>) {
  const scope = getScopeSignal();
  if (scope !== appearanceScope) {
    loadAppearanceForScope(scope);
  }
  appearance = { ...appearance, ...patch };
  try {
    localStorage.setItem(appearanceKeyForScope(scope), JSON.stringify(appearance));
  } catch {
    /* Preferences remain in memory. */
  }
  notifyAppearance();
}

export function useAppearance() {
  const settings = useSyncExternalStore(
    subscribe,
    () => appearance,
    () => defaults,
  );
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = appearance.theme;
  }, [settings]);
  return { settings, change };
}

function useEntries() {
  const scope = useSyncExternalStore(subscribeScopeSignal, getScopeSignal, () => 'guest');
  const scopeRef = useRef(scope);
  const runIdRef = useRef(0);
  const [state, setState] = useState<{
    scope: string;
    entries: Entry[];
    ready: boolean;
    unavailable: boolean;
    warning: string;
  }>({
    scope,
    entries: [],
    ready: false,
    unavailable: false,
    warning: '',
  });
  const entriesRef = useRef<Entry[]>(state.entries);
  useEffect(() => {
    entriesRef.current = state.scope === scope ? state.entries : [];
  }, [scope, state.entries, state.scope]);

  // Immediately hide previous identity's entries if scope changes mid-render.
  const entries = state.scope === scope ? state.entries : [];
  const ready = state.scope === scope ? state.ready : false;
  const unavailable = state.scope === scope ? state.unavailable : false;
  const warning = state.scope === scope ? state.warning : '';

  const refresh = useCallback(async (targetScope?: string) => {
    const active = targetScope ?? scopeRef.current;
    const runId = ++runIdRef.current;
    try {
      const stored = await repo.list(active);
      if (runIdRef.current !== runId || scopeRef.current !== active) return;
      setState((prev) => {
        const base = prev.scope === active ? prev : { scope: active, entries: [], ready: false, unavailable: false, warning: '' };
        return {
          ...base,
          scope: active,
          entries: [...base.entries.filter((i) => i.temporary), ...stored],
          ready: true,
          unavailable: false,
        };
      });
    } catch (error) {
      if (error instanceof repo.ScopeChangedError) return;
      if (runIdRef.current !== runId || scopeRef.current !== active) return;
      setState({
        scope: active,
        entries: [],
        ready: true,
        unavailable: true,
        warning: '',
      });
    }
  }, []);

  useEffect(() => {
    scopeRef.current = scope;
    repo.setActiveScope(scope);
    void Promise.resolve().then(() => {
      if (scopeRef.current === scope) return refresh(scope);
    });
    const signalKey = changeSignalKey(scope);
    const syncListener = (e: StorageEvent) => {
      if (e.key === signalKey) void refresh(scope);
    };
    window.addEventListener('storage', syncListener);
    return () => {
      window.removeEventListener('storage', syncListener);
      runIdRef.current += 1;
    };
  }, [scope, refresh]);

  const emitSync = useCallback((activeScope: string) => {
    try {
      localStorage.setItem(changeSignalKey(activeScope), String(Date.now()));
    } catch {}
  }, []);

  const add = useCallback(
    async (entry: Entry, data: Blob | string, signal: AbortSignal) => {
      const opScope = scopeRef.current;
      await repo.insert(entry, data, signal, opScope);
      if (scopeRef.current !== opScope) return;
      setState((prev) => {
        if (prev.scope !== opScope) return prev;
        return { ...prev, entries: [entry, ...prev.entries] };
      });
      emitSync(opScope);

      // Silently sync signed-in users' PDF/TXT uploads to owner-scoped cloud storage.
      // Any offline/unconfigured/server failure falls back gracefully to local storage.
      if (
        opScope !== GUEST_SCOPE &&
        !entry.temporary &&
        (entry.kind === 'PDF' || entry.kind === 'TXT') &&
        data instanceof Blob &&
        data.size > 0 &&
        data.size <= MAX_USER_DOCUMENT_BYTES
      ) {
        const ext = entry.kind === 'PDF' ? 'pdf' : 'txt';
        const filename = data instanceof File && data.name ? data.name : `${entry.title}.${ext}`;
        void uploadDocumentToCloud({
          file: data,
          filename,
          title: entry.title,
          clientDocId: entry.id,
          pageCount: entry.count,
          excerpt: entry.excerpt,
        })
          .then((result) => {
            if (!result.ok || scopeRef.current !== opScope) return;
            const cloudDocId = result.data.id;
            void repo.patch(entry.id, { cloudDocId }, opScope).catch(() => {});
            setState((prev) =>
              prev.scope === opScope
                ? {
                    ...prev,
                    entries: prev.entries.map((item) =>
                      item.id === entry.id ? { ...item, cloudDocId } : item,
                    ),
                  }
                : prev,
            );
          })
          .catch(() => {});
      }
    },
    [emitSync],
  );

  const update = useCallback(
    (id: string, values: Partial<Entry>, expectedScope?: string) => {
      const opScope = expectedScope ?? scopeRef.current;
      if (scopeRef.current !== opScope) return Promise.resolve();
      setState((prev) => {
        if (prev.scope !== opScope) return prev;
        return {
          ...prev,
          entries: prev.entries.map((item) => (item.id === id ? { ...item, ...values } : item)),
        };
      });
      return repo
        .patch(id, values, opScope)
        .then(() => {
          if (values.title && scopeRef.current === opScope) emitSync(opScope);
        })
        .catch(() => {
          if (scopeRef.current !== opScope) return;
          setState((prev) =>
            prev.scope === opScope
              ? { ...prev, warning: 'Changes could not be saved right now.' }
              : prev,
          );
        });
    },
    [emitSync],
  );

  const remove = useCallback(
    async (id: string) => {
      const opScope = scopeRef.current;
      const existing = entriesRef.current.find((item) => item.id === id);
      const knownCloudDocId = existing?.cloudDocId;
      try {
        await repo.erase(id, opScope);
        await purgeDocumentReviewCards(opScope, id).catch(() => 0);
        if (scopeRef.current !== opScope) return;
        setState((prev) =>
          prev.scope === opScope
            ? { ...prev, entries: prev.entries.filter((item) => item.id !== id) }
            : prev,
        );
        emitSync(opScope);

        // Silently remove the matching cloud copy for signed-in accounts.
        if (opScope !== GUEST_SCOPE && !existing?.temporary) {
          if (knownCloudDocId) {
            void deleteCloudDocument(knownCloudDocId).catch(() => {});
          } else {
            void listCloudDocuments()
              .then((res) => {
                if (!res.ok) return;
                const match = res.data.find((doc) => doc.clientDocId === id);
                if (match) return deleteCloudDocument(match.id);
              })
              .catch(() => {});
          }
        }
      } catch {
        if (scopeRef.current !== opScope) return;
        setState((prev) =>
          prev.scope === opScope
            ? { ...prev, warning: 'Could not remove this document right now.' }
            : prev,
        );
      }
    },
    [emitSync],
  );

  const refreshActive = useCallback(() => refresh(scopeRef.current), [refresh]);

  return { entries, ready, unavailable, warning, add, update, remove, refresh: refreshActive };
}

const Session = createContext<ReturnType<typeof useEntries> | null>(null);
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const session = useEntries();
  return (
    <Session.Provider value={session}>
      {session.warning && (
        <p role="alert" className="storage-warning">
          {session.warning}
        </p>
      )}
      {children}
    </Session.Provider>
  );
}
export function useSession() {
  const session = useContext(Session);
  if (!session) throw Error('Session provider missing');
  return session;
}
