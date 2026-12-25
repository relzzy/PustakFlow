'use client';
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useLayoutEffect,
  useSyncExternalStore,
} from 'react';

import * as repo from './repository';
import type { Entry } from './repository';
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
const key = 'pustakflow.appearance';
let appearance = defaults;
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function load() {
  try {
    const a = JSON.parse(localStorage.getItem(key) ?? 'null');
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
      appearance = a;
    }
  } catch {
    /* Private browsing can block storage. */
  }
}
if (typeof window !== 'undefined') load();
function change(patch: Partial<Appearance>) {
  appearance = { ...appearance, ...patch };
  try {
    localStorage.setItem(key, JSON.stringify(appearance));
  } catch {
    /* Preferences remain in memory. */
  }
  listeners.forEach((fn) => fn());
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
  const [entries, set] = useState<Entry[]>([]);
  const [ready, setReady] = useState(false);
  const [unavailable, fail] = useState(false);
  const [warning, warn] = useState('');
  const refresh = useCallback(async () => {
    try {
      const stored = await repo.list();
      set((items) => [...items.filter((i) => i.temporary), ...stored]);
    } catch {
      fail(true);
    } finally {
      setReady(true);
    }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(refresh);
    const sync = (e: StorageEvent) => {
      if (e.key === 'pustakflow.change') void refresh();
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [refresh]);
  function sync() {
    try {
      localStorage.setItem('pustakflow.change', String(Date.now()));
    } catch {}
  }
  async function add(entry: Entry, data: Blob | string, signal: AbortSignal) {
    await repo.insert(entry, data, signal);
    set((items) => [entry, ...items]);
    sync();
  }
  const update = useCallback((id: string, values: Partial<Entry>) => {
    set((items) => items.map((item) => (item.id === id ? { ...item, ...values } : item)));
    return repo
      .patch(id, values)
      .then(() => {
        if (values.title) sync();
      })
      .catch(() => warn('Changes could not be saved. Check your browser storage.'));
  }, []);
  async function remove(id: string) {
    try {
      await repo.erase(id);
      set((items) => items.filter((item) => item.id !== id));
      sync();
    } catch {
      warn('Could not remove this document. Check your browser storage.');
    }
  }
  return { entries, ready, unavailable, warning, add, update, remove, refresh };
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
