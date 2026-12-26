/**
 * Public account foundation API (CHE-13).
 *
 * Consumer integration notes (CHE-18 / CHE-14 / CHE-15 / CHE-16 / CHE-17):
 * - Wrap app root in `<AccountProvider>` (already mounted in `app/layout.tsx`).
 * - `useAccount()` returns `{ status, scope, configured, storageBlocked, user,
 *   preferences, error, saving, legacy, migrating, signInWithGoogle, signOut,
 *   saveDisplayName, saveLanguage, savePaths, saveTourCheckpoint,
 *   refreshAccount, refreshLegacyStatus, migrateLegacy, dismissLegacy, clearError }`.
 * - `useAccountScope()` returns the active stable namespace (`'guest'` or `'user:<uuid>'`).
 * - `usePrivatePreferences()` exposes private `displayName`, `language` (`'en' | 'kn' | 'hi'`),
 *   and `paths` (`Array<{ id, role, steps, position }>`).
 * - `useTourCheckpoint()` exposes versioned `{ version, step, status }` checkpoint & saver.
 * - Documents, extracts, titles, quiz content, and voice never leave browser IndexedDB for Supabase.
 */
export {
  AccountProvider,
  useAccount,
  useAccountScope,
  usePrivatePreferences,
  useTourCheckpoint,
  type AccountContextValue,
} from './provider';

export {
  GUEST_SCOPE,
  LEGACY_DB_NAME,
  ACTIVE_SCOPE_POINTER_KEY,
  AUTH_BROADCAST_CHANNEL,
  AUTH_BROADCAST_KEY,
  scopeForUser,
  isValidScope,
  userIdFromScope,
  dbNameForScope,
  appearanceKeyForScope,
  studyPlanKeyForScope,
  pendingJournalKey,
  changeSignalKey,
  guestPrefsKey,
  legacyDecisionKey,
  safeNextPath,
  displayNameSchema,
  languageSchema,
  learningPathSchema,
  tourCheckpointSchema,
  normalizeDisplayName,
  normalizeLanguage,
  normalizePath,
  normalizePaths,
  normalizeTourCheckpoint,
  stablePathId,
  emptyPreferences,
  getScopeSignal,
  setScopeSignal,
  subscribeScopeSignal,
} from './scope';

export {
  createSupabaseAccountAdapter,
  type AccountDataAdapter,
} from './remote';

export {
  inspectLegacyLibrary,
  migrateLegacyLibrary,
  dismissLegacyMigration,
  readLegacyDecision,
} from './migration';

export type {
  SupportedLanguage,
  LearningPath,
  StoredLearningPath,
  TourStatus,
  TourCheckpoint,
  AccountStatus,
  AccountErrorCode,
  AccountError,
  AccountPreferences,
  AccountUserSummary,
  LegacyLibraryStatus,
  LegacyMigrationResult,
} from './types';
