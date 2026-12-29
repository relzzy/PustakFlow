export type SupportedLanguage =
  | 'en'
  | 'hi'
  | 'bn'
  | 'ta'
  | 'te'
  | 'kn'
  | 'ml'
  | 'mr'
  | 'gu'
  | 'pa'
  | 'od';

export type LearningPath = {
  role: string;
  steps: string[];
};

export type StoredLearningPath = LearningPath & {
  id: string;
  position: number;
};

export type TourStatus = 'active' | 'skipped' | 'complete';

export type TourCheckpoint = {
  version: number;
  step: string;
  status: TourStatus;
};

export type AccountStatus = 'pending' | 'guest' | 'signed-in';

export type AccountErrorCode =
  | 'unconfigured'
  | 'canceled'
  | 'expired'
  | 'storage-blocked'
  | 'network'
  | 'unauthorized'
  | 'invalid'
  | 'unknown';

export type AccountError = {
  code: AccountErrorCode;
  message: string;
};

export type AccountPreferences = {
  displayName: string;
  language: SupportedLanguage;
  paths: StoredLearningPath[];
  tutorial: TourCheckpoint | null;
};

export type AccountUserSummary = {
  id: string;
  /** Informational only; never used as a room alias or public identity. */
  emailHint?: string;
};

export type LegacyLibraryStatus = {
  checked: boolean;
  exists: boolean;
  documentCount: number;
  dismissed: boolean;
  migrated: boolean;
  error?: string;
};

export type LegacyMigrationResult = {
  copied: number;
  skippedDuplicates: number;
  failed: number;
  canceled: boolean;
  error?: string;
};
