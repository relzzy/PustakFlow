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
import { LiveRegion, MotionPreferenceNote } from '@/components/accessibility';
import { getCopy } from '@/lib/interface-copy';
import { useAccount, usePrivatePreferences } from '@/lib/auth';
import {
  DATA_INVENTORY,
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
            message: 'Could not update interface language.',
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
        message: 'Privacy preferences updated for this scope.',
      });
    },
    [preferences.language, saveLanguage, flags.deviceSync],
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
    URL.revokeObjectURL(url);
    setLastResult({
      operation: 'localExport',
      status: 'confirmed',
      message: 'Exported local preferences and explicit memory notes (no raw books).',
    });
  }, [scope, preferences, memoryPaused, clearOnSignOut, optInProgressSync, memoryItems]);

  const handleEraseLocal = useCallback(() => {
    memoryStore.clear();
    setVersion((v) => v + 1);
    setLastResult({
      operation: 'localErase',
      status: 'confirmed',
      message: 'Cleared local memory notes for this account scope.',
    });
  }, [memoryStore]);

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
          message: 'Please sign in again before deleting your account.',
          retryable: false,
        });
        return;
      }
      if (!res.ok) {
        setError({
          operation: 'accountDeletion',
          message: 'Could not submit deletion request. Try again shortly.',
          retryable: true,
        });
        return;
      }
      if (clearOnSignOut) memoryStore.clear();
      setLastResult({
        operation: 'accountDeletion',
        status: 'pending-host',
        message: 'Account deletion request recorded. Re-authentication verified.',
      });
    } catch {
      setError({
        operation: 'accountDeletion',
        message: 'Network error while requesting deletion.',
        retryable: true,
      });
    } finally {
      setBusy({});
    }
  }, [clearOnSignOut, memoryStore]);

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <PrivacyView
        state={status === 'signed-in' ? 'signed-in' : status === 'pending' ? 'pending' : 'guest'}
        scopeKey={scope}
        capabilities={{
          interfaceLanguage: true,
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
            message: 'Updated local memory note.',
          });
        }}
        onSetMemoryPaused={(paused) => {
          setMemoryPaused(paused);
          setLastResult({
            operation: 'memoryPause',
            status: 'confirmed',
            message: paused ? 'Local memory paused.' : 'Local memory resumed.',
          });
        }}
        onForgetMemory={(id) => {
          memoryStore.forget(id);
          setVersion((v) => v + 1);
          setLastResult({
            operation: 'memoryForget',
            status: 'confirmed',
            message: 'Removed local memory note.',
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

      <section
        aria-label="Data inventory and feature gates"
        style={{
          background: 'var(--sheet)',
          border: '1px solid var(--line)',
          borderRadius: '16px',
          padding: '1rem 1.25rem',
          display: 'grid',
          gap: '0.65rem',
        }}
      >
        <h3 style={{ margin: 0, fontFamily: 'var(--literary)', fontSize: '1.05rem' }}>
          Data inventory &amp; safety switches
        </h3>
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--muted)' }}>
          Free-form chat: {flags.freeFormChat ? 'Enabled' : 'Off (default)'} · Device sync:{' '}
          {flags.deviceSync ? 'Enabled (opt-in)' : 'Off (default)'} · Live Rooms:{' '}
          {flags.rooms ? 'Pilot enabled' : 'Hidden (default)'} · Cloud personalization for minors: Off pending review.
        </p>
        <ul style={{ margin: 0, paddingLeft: '1.2rem', display: 'grid', gap: '0.35rem', fontSize: '0.84rem' }}>
          {DATA_INVENTORY.map((item) => (
            <li key={item.category}>
              <strong>{item.category}</strong> — {item.storedWhere}. {item.retention}
            </li>
          ))}
        </ul>
      </section>

      <WeeklyRecapView recap={weeklyRecap} />

      <LiveRegion politeness="polite">
        {lastResult?.message ?? ''}
      </LiveRegion>
      <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--muted)' }} lang={preferences.language} dir="auto">
        {getCopy('profile.localOnlyNote', preferences.language)}
      </p>
      <MotionPreferenceNote locale={preferences.language} />
    </div>
  );
}
