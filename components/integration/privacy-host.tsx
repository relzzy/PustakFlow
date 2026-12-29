'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  PrivacyView,
  type PrivacyBusyState,
  type PrivacyErrorState,
  type PrivacyMemoryItem,
  type PrivacyPreferences,
  type PrivacyResultState,
} from '@/components/privacy-view';
import { WeeklyRecapView, buildWeeklyRecap } from '@/components/weekly-recap';
import { LiveRegion } from '@/components/accessibility';
import { useAccount, usePrivatePreferences } from '@/lib/auth';
import { profileSubCopy } from '@/lib/interface-copy/profile-sub-copy';
import { useInterfaceLocale } from '@/lib/interface-copy/use-locale';
import {
  buildLocalExportPayload,
  createLocalMemoryStore,
  readPrivacyFeatureFlags,
} from '@/lib/integration/privacy-sync';

type PrivacyHostProps = {
  /** Server-evaluated feature flags passed from the route host. */
  syncEnabled?: boolean;
  chatEnabled?: boolean;
  roomsEnabled?: boolean;
};

export function PrivacyHost({
  syncEnabled = false,
  chatEnabled = false,
  roomsEnabled = false,
}: PrivacyHostProps) {
  const router = useRouter();
  const { status, scope, signOut } = useAccount();
  const { preferences, saveLanguage } = usePrivatePreferences();
  const { locale } = useInterfaceLocale();
  const [temporaryReading, setTemporaryReading] = useState(false);
  const [clearOnSignOut, setClearOnSignOut] = useState(true);
  const [memoryPaused, setMemoryPaused] = useState(false);
  const [optInProgressSync, setOptInProgressSync] = useState(false);
  const [busy, setBusy] = useState<PrivacyBusyState>({});
  const [error, setError] = useState<PrivacyErrorState | null>(null);
  const [lastResult, setLastResult] = useState<PrivacyResultState | null>(null);
  const [version, setVersion] = useState(0);
  const [recapNowMs] = useState(() => Date.now());

  const memoryStore = useMemo(
    () => createLocalMemoryStore(scope, { temporary: temporaryReading }),
    [scope, temporaryReading],
  );
  const memoryItems = useMemo<PrivacyMemoryItem[]>(() => {
    void version;
    return memoryStore.list();
  }, [memoryStore, version]);

  const flags = useMemo(
    () => ({
      ...readPrivacyFeatureFlags({}),
      deviceSync: syncEnabled,
      freeFormChat: chatEnabled,
      rooms: roomsEnabled,
    }),
    [syncEnabled, chatEnabled, roomsEnabled],
  );

  const weeklyRecap = useMemo(
    () =>
      buildWeeklyRecap({
        cards: [],
        now: recapNowMs,
      }),
    [recapNowMs],
  );

  const handleChangePreferences = useCallback(
    async (next: PrivacyPreferences) => {
      setError(null);
      if (next.interfaceLanguage && next.interfaceLanguage !== preferences.language) {
        setBusy({ interfaceLanguage: true });
        const res = await saveLanguage(next.interfaceLanguage);
        setBusy({});
        if (!res.ok) {
          setError({
            operation: 'interfaceLanguage',
            message: profileSubCopy(locale, 'privacyHost.langError'),
            retryable: true,
          });
          return;
        }
      }
      if (next.temporaryReading !== undefined) setTemporaryReading(next.temporaryReading);
      if (next.clearOnSignOut !== undefined) setClearOnSignOut(next.clearOnSignOut);
      if (next.optInProgressSync !== undefined && flags.deviceSync) {
        setOptInProgressSync(next.optInProgressSync);
      }
      setLastResult({
        operation: 'preferences',
        status: 'confirmed',
        message: profileSubCopy(locale, 'privacyHost.prefsUpdated'),
      });
    },
    [preferences.language, saveLanguage, flags.deviceSync, locale],
  );

  const handleExport = useCallback(() => {
    const payload = buildLocalExportPayload({
      scope,
      preferences: {
        displayName: preferences.displayName,
        language: preferences.language,
        memoryPaused,
        clearOnSignOut,
        optInProgressSync,
      },
      memoryItems,
      pendingProgressEvents: [],
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pustakflow-export-${scope.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setLastResult({
      operation: 'localExport',
      status: 'confirmed',
      message: profileSubCopy(locale, 'privacyHost.exported'),
    });
  }, [scope, preferences, memoryPaused, clearOnSignOut, optInProgressSync, memoryItems, locale]);

  const handleEraseLocal = useCallback(() => {
    memoryStore.clear();
    setVersion((v) => v + 1);
    setLastResult({
      operation: 'localErase',
      status: 'confirmed',
      message: profileSubCopy(locale, 'privacyHost.erased'),
    });
  }, [memoryStore, locale]);

  const handleRequestDeletion = useCallback(async () => {
    setBusy({ accountDeletion: true });
    setError(null);
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'request_deletion', confirmed: true }),
      });
      if (res.status === 403) {
        setError({
          operation: 'accountDeletion',
          message: profileSubCopy(locale, 'privacyHost.reauthError'),
          retryable: false,
        });
        return;
      }
      if (!res.ok) {
        setError({
          operation: 'accountDeletion',
          message: profileSubCopy(locale, 'privacyHost.deleteError'),
          retryable: true,
        });
        return;
      }
      setLastResult({
        operation: 'accountDeletion',
        status: 'pending-host',
        message: profileSubCopy(locale, 'privacyHost.deletePending'),
      });
    } catch {
      setError({
        operation: 'accountDeletion',
        message: profileSubCopy(locale, 'privacyHost.networkError'),
        retryable: true,
      });
    } finally {
      setBusy({});
    }
  }, [locale]);

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <PrivacyView
        locale={locale}
        state={status === 'signed-in' ? 'signed-in' : status === 'pending' ? 'pending' : 'guest'}
        scopeKey={scope}
        capabilities={{
          interfaceLanguage: false,
          temporaryReading: true,
          clearOnSignOut: true,
          optInProgressSync: flags.deviceSync,
          memory: true,
          memoryEdit: true,
          memoryPause: true,
          memoryForget: true,
          memoryClearAll: true,
          localExport: true,
          localErase: true,
          accountDeletion: status === 'signed-in',
        }}
        preferences={{
          interfaceLanguage: preferences.language,
          temporaryReading,
          clearOnSignOut,
          optInProgressSync: flags.deviceSync && optInProgressSync,
        }}
        memoryItems={memoryItems}
        memoryPaused={memoryPaused}
        memoryScope="local"
        busy={busy}
        error={error}
        lastResult={lastResult}
        onChangePreferences={(next) => {
          void handleChangePreferences(next);
        }}
        onEditMemory={(id, nextValue) => {
          memoryStore.update(id, nextValue);
          setVersion((v) => v + 1);
          setLastResult({
            operation: 'memoryEdit',
            status: 'confirmed',
            message: profileSubCopy(locale, 'privacyHost.memoryUpdated'),
          });
        }}
        onSetMemoryPaused={(paused) => {
          setMemoryPaused(paused);
          setLastResult({
            operation: 'memoryPause',
            status: 'confirmed',
            message: profileSubCopy(
              locale,
              paused ? 'privacyHost.memoryPaused' : 'privacyHost.memoryResumed',
            ),
          });
        }}
        onForgetMemory={(id) => {
          memoryStore.forget(id);
          setVersion((v) => v + 1);
          setLastResult({
            operation: 'memoryForget',
            status: 'confirmed',
            message: profileSubCopy(locale, 'privacyHost.memoryForgotten'),
          });
        }}
        onClearAllMemory={handleEraseLocal}
        onExportLocal={handleExport}
        onEraseLocal={() => {
          handleEraseLocal();
          if (clearOnSignOut && status === 'signed-in') {
            void signOut();
          }
        }}
        onRequestAccountDeletion={() => {
          void handleRequestDeletion();
        }}
        onReauthenticate={() => router.push('/auth?next=/profile')}
        onDismissError={() => setError(null)}
      />

      <WeeklyRecapView locale={locale} recap={weeklyRecap} />

      <LiveRegion politeness="polite">
        {lastResult?.message ?? ''}
      </LiveRegion>
    </div>
  );
}
