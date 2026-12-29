'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Moon, Sun } from 'lucide-react';
import { ProfileView, type ProfileDraft } from '@/components/profile-view';
import { LearningPathPicker, type LearningPath } from '@/components/learning-paths';
import { PrivacyHost } from '@/components/integration/privacy-host';
import { useAccount, usePrivatePreferences, useTourCheckpoint } from '@/lib/auth';
import { useAppearance } from '@/lib/session';
import { guideCheckpoint } from '@/lib/reader-tour/desk';
import { pathsEqual, toProfileState } from '@/lib/integration/adapters';

type DraftBundle = {
  scope: string;
  draft: ProfileDraft;
  paths: LearningPath[];
};

export function ProfileHost() {
  const router = useRouter();
  const { status, scope, saving, error, signOut, clearError } = useAccount();
  const { preferences, saveDisplayName, saveLanguage, savePaths } = usePrivatePreferences();
  const { saveTourCheckpoint } = useTourCheckpoint();
  const { settings, change: changeAppearance } = useAppearance();
  const [bundle, setBundle] = useState<DraftBundle | null>(null);
  const [saveError, setSaveError] = useState<string | undefined>(undefined);

  const savedPaths = useMemo<LearningPath[]>(
    () => preferences.paths.map(({ role, steps }) => ({ role, steps })),
    [preferences.paths],
  );
  const savedDraft = useMemo<ProfileDraft>(
    () => ({
      displayName: preferences.displayName,
      language: preferences.language,
    }),
    [preferences.displayName, preferences.language],
  );

  // Immediately drop any unsaved edits from a previous identity when scope switches.
  const activeDraft = bundle && bundle.scope === scope ? bundle.draft : savedDraft;
  const activePaths = bundle && bundle.scope === scope ? bundle.paths : savedPaths;

  const dirty =
    activeDraft.displayName !== savedDraft.displayName ||
    activeDraft.language !== savedDraft.language ||
    !pathsEqual(activePaths, savedPaths);

  async function handleSave() {
    setSaveError(undefined);
    clearError();
    const [nameRes, langRes, pathsRes] = await Promise.all([
      activeDraft.displayName !== savedDraft.displayName
        ? saveDisplayName(activeDraft.displayName)
        : Promise.resolve({ ok: true }),
      activeDraft.language !== savedDraft.language
        ? saveLanguage(activeDraft.language)
        : Promise.resolve({ ok: true }),
      !pathsEqual(activePaths, savedPaths)
        ? savePaths(activePaths)
        : Promise.resolve({ ok: true }),
    ]);

    if (!nameRes.ok || !langRes.ok || !pathsRes.ok) {
      setSaveError('Could not save your profile preferences. Check your connection and retry.');
      return;
    }
    if (!pathsEqual(activePaths, savedPaths) && status === 'signed-in') {
      // Automatically move the user into the fixed room for their newly saved track.
      void fetch('/api/rooms/sync-track', { method: 'POST' }).catch(() => {
        /* Rooms page also auto-syncs on load. */
      });
    }
    setBundle(null);
  }

  async function handlePathsChange(next: LearningPath[]) {
    setSaveError(undefined);
    clearError();
    const res = await savePaths(next);
    if (!res.ok) {
      setBundle({ scope, draft: activeDraft, paths: next });
      setSaveError('Could not save your learning path. Check your connection and retry.');
      return;
    }
    const draftChanged =
      activeDraft.displayName !== savedDraft.displayName ||
      activeDraft.language !== savedDraft.language;
    setBundle(draftChanged ? { scope, draft: activeDraft, paths: next } : null);
    if (status === 'signed-in') {
      // Automatically place the user into the fixed room for their newly saved track.
      void fetch('/api/rooms/sync-track', { method: 'POST' }).catch(() => {
        /* Rooms page also auto-syncs on load. */
      });
    }
  }

  return (
    <ProfileView
      state={toProfileState(status)}
      value={activeDraft}
      saving={saving}
      dirty={dirty}
      error={saveError ?? error?.message}
      onChange={(next) => {
        setSaveError(undefined);
        setBundle({ scope, draft: next, paths: activePaths });
      }}
      paths={
        <LearningPathPicker
          value={activePaths}
          onChange={(next) => {
            void handlePathsChange(next);
          }}
          onSkip={() => {
            setBundle({ scope, draft: activeDraft, paths: savedPaths });
          }}
        />
      }
      onSave={() => {
        void handleSave();
      }}
      onSignIn={() => router.push('/auth?next=/profile')}
      onSignOut={() => {
        setBundle(null);
        void signOut();
      }}
      onReplay={() => {
        void saveTourCheckpoint(guideCheckpoint('smriti'));
        router.push('/');
      }}
      onContinue={() => router.push('/')}
      appearance={
        <fieldset style={{ border: 0, margin: 0, padding: 0, display: 'grid', gap: 8 }}>
          <legend style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--ink)' }}>
            Appearance
          </legend>
          <div className="segments" style={{ maxWidth: '18rem' }}>
            <button
              type="button"
              aria-pressed={settings.theme === 'paper'}
              onClick={() => changeAppearance({ theme: 'paper' })}
            >
              <Sun size={16} aria-hidden="true" />
              Paper
            </button>
            <button
              type="button"
              aria-pressed={settings.theme === 'night'}
              onClick={() => changeAppearance({ theme: 'night' })}
            >
              <Moon size={16} aria-hidden="true" />
              Night
            </button>
          </div>
        </fieldset>
      }
      privacy={<PrivacyHost />}
    />
  );
}
