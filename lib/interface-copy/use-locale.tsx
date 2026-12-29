'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useAccount, usePrivatePreferences } from '@/lib/auth';
import { getCopy, normalizeLocale, type CopyParams, type InterfaceLocale } from './index';

export type InterfaceLocaleContextValue = {
  locale: InterfaceLocale;
  t: (key: string, params?: CopyParams & { count?: number }) => string;
  setLocale: (next: InterfaceLocale) => Promise<{ ok: boolean }>;
};

const NOOP_SET_LOCALE = async (): Promise<{ ok: boolean }> => ({ ok: false });

const DEFAULT_LOCALE_CONTEXT: InterfaceLocaleContextValue = {
  locale: 'en',
  t: (key, params) => getCopy(key, 'en', params),
  setLocale: NOOP_SET_LOCALE,
};

const InterfaceLocaleContext = createContext<InterfaceLocaleContextValue>(DEFAULT_LOCALE_CONTEXT);

/**
 * Bridges `usePrivatePreferences()` into a safe React context so any component
 * can call `useInterfaceLocale()` reactively for both guest and signed-in users,
 * while standalone SSR unit tests without providers cleanly default to `'en'`.
 */
export function InterfaceLocaleProvider({ children }: { children: ReactNode }) {
  const { preferences, saveLanguage } = usePrivatePreferences();
  const locale = normalizeLocale(preferences.language);

  const t = useCallback(
    (key: string, params?: CopyParams & { count?: number }) => getCopy(key, locale, params),
    [locale],
  );

  const setLocale = useCallback(
    async (next: InterfaceLocale): Promise<{ ok: boolean }> => saveLanguage(normalizeLocale(next)),
    [saveLanguage],
  );

  const value = useMemo<InterfaceLocaleContextValue>(
    () => ({ locale, t, setLocale }),
    [locale, t, setLocale],
  );

  return (
    <InterfaceLocaleContext.Provider value={value}>{children}</InterfaceLocaleContext.Provider>
  );
}

/**
 * Returns the active interface locale, a lookup helper `t(key, params)`, and
 * `setLocale(next)` backed by `usePrivatePreferences()` (works for both guest
 * and signed-in users). Falls back safely to `'en'` when rendered outside
 * `<InterfaceLocaleProvider>` (e.g. standalone SSR unit tests).
 */
export function useInterfaceLocale(): InterfaceLocaleContextValue {
  return useContext(InterfaceLocaleContext);
}

/**
 * Keeps `<html lang="...">` synchronized with the active interface locale
 * for screen readers, Indic font shaping, and browser localization features.
 */
export function DocumentLangSync() {
  const { preferences } = useAccount();
  const locale = normalizeLocale(preferences.language);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  return null;
}
