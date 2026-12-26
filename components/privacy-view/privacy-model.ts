import {
  countGraphemes,
  type ProfileLanguage,
  type ProfileLevel,
  type ProfilePreferences,
} from '@/lib/profile-view';

export type PrivacyState = 'pending' | 'guest' | 'signed-in';

export type PrivacyPreferences = ProfilePreferences;

export type PrivacyOperationKey =
  | 'preferences'
  | 'interfaceLanguage'
  | 'explanationLanguage'
  | 'level'
  | 'goals'
  | 'temporaryReading'
  | 'clearOnSignOut'
  | 'optInProgressSync'
  | 'memoryEdit'
  | 'memoryPause'
  | 'memoryForget'
  | 'memoryClearAll'
  | 'localExport'
  | 'localErase'
  | 'accountDeletion';

export type PrivacyCapabilities = {
  interfaceLanguage?: boolean;
  explanationLanguage?: boolean;
  level?: boolean;
  goals?: boolean;
  temporaryReading?: boolean;
  clearOnSignOut?: boolean;
  optInProgressSync?: boolean;
  memory?: boolean;
  memoryEdit?: boolean;
  memoryPause?: boolean;
  memoryForget?: boolean;
  memoryClearAll?: boolean;
  localExport?: boolean;
  localErase?: boolean;
  accountDeletion?: boolean;
};

export type PrivacyMemoryItem = {
  id: string;
  label: string;
  value: string;
  updatedAt?: string;
  editable?: boolean;
};

export type PrivacyBusyState = Partial<Record<PrivacyOperationKey, boolean>> & {
  memoryItemId?: string;
};

export type PrivacyErrorState = {
  message: string;
  operation?: PrivacyOperationKey;
  memoryItemId?: string;
  partial?: boolean;
  details?: string;
  retryable?: boolean;
};

export type PrivacyConfirmationKind =
  | 'forget-memory'
  | 'clear-memory'
  | 'local-erase'
  | 'account-deletion';

export type PrivacyConfirmationState = {
  kind: PrivacyConfirmationKind;
  itemId?: string;
  stage?: 1 | 2;
  acknowledged?: boolean;
};

export type PrivacyResultStatus = 'confirmed' | 'pending-host' | 'partial' | 'cancelled';

export type PrivacyResultState = {
  operation: PrivacyOperationKey;
  status: PrivacyResultStatus;
  message: string;
  timestamp?: string;
};

export const MAX_MEMORY_VALUE_GRAPHEMES = 200;
export const MAX_MEMORY_VALUE_CODE_UNITS = 800;

// Disallow ASCII/C1 control characters and Unicode bidi override/isolate controls.
// Deliberately allows ZWNJ (U+200C) and ZWJ (U+200D) used in Kannada and Devanagari text.
const UNSUPPORTED_CHARS_RE = /[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/;

export type MemoryValueErrorCode = 'empty' | 'whitespace' | 'control-chars' | 'too-long';

export type PrivacyMemoryValidation =
  | { ok: true; value: string; graphemes: number }
  | { ok: false; code: MemoryValueErrorCode; message: string; graphemes: number };

export function validateMemoryValue(raw: string): PrivacyMemoryValidation {
  if (typeof raw !== 'string' || raw.length === 0) {
    return {
      ok: false,
      code: 'empty',
      message: 'Enter what Smriti should remember.',
      graphemes: 0,
    };
  }

  if (UNSUPPORTED_CHARS_RE.test(raw)) {
    return {
      ok: false,
      code: 'control-chars',
      message: 'Remove unsupported control characters from this memory note.',
      graphemes: countGraphemes(raw.trim()),
    };
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      code: 'whitespace',
      message: 'Memory note cannot be only spaces.',
      graphemes: 0,
    };
  }

  const graphemes = countGraphemes(trimmed);
  if (graphemes > MAX_MEMORY_VALUE_GRAPHEMES || trimmed.length > MAX_MEMORY_VALUE_CODE_UNITS) {
    return {
      ok: false,
      code: 'too-long',
      message: `Keep each memory note within ${MAX_MEMORY_VALUE_GRAPHEMES} characters.`,
      graphemes,
    };
  }

  return {
    ok: true,
    value: trimmed,
    graphemes,
  };
}

export type EffectivePrivacyCapabilities = {
  interfaceLanguage: boolean;
  explanationLanguage: boolean;
  level: boolean;
  goals: boolean;
  temporaryReading: boolean;
  clearOnSignOut: boolean;
  optInProgressSync: boolean;
  memory: boolean;
  memoryEdit: boolean;
  memoryPause: boolean;
  memoryForget: boolean;
  memoryClearAll: boolean;
  localExport: boolean;
  localErase: boolean;
  accountDeletion: boolean;
  hasPreferencesSection: boolean;
  hasDataSection: boolean;
  hasAnyControl: boolean;
};

export function getEffectivePrivacyCapabilities(args: {
  state: PrivacyState;
  capabilities: PrivacyCapabilities;
  hasOnChangePreferences: boolean;
  hasOnEditMemory: boolean;
  hasOnSetMemoryPaused: boolean;
  hasOnForgetMemory: boolean;
  hasOnClearAllMemory: boolean;
  hasOnExportLocal: boolean;
  hasOnEraseLocal: boolean;
  hasOnRequestAccountDeletion: boolean;
}): EffectivePrivacyCapabilities {
  const { state, capabilities } = args;
  if (state === 'pending') {
    return {
      interfaceLanguage: false,
      explanationLanguage: false,
      level: false,
      goals: false,
      temporaryReading: false,
      clearOnSignOut: false,
      optInProgressSync: false,
      memory: false,
      memoryEdit: false,
      memoryPause: false,
      memoryForget: false,
      memoryClearAll: false,
      localExport: false,
      localErase: false,
      accountDeletion: false,
      hasPreferencesSection: false,
      hasDataSection: false,
      hasAnyControl: false,
    };
  }

  const isSignedIn = state === 'signed-in';

  const interfaceLanguage = Boolean(capabilities.interfaceLanguage && args.hasOnChangePreferences);
  const explanationLanguage = Boolean(
    capabilities.explanationLanguage && args.hasOnChangePreferences,
  );
  const level = Boolean(capabilities.level && args.hasOnChangePreferences);
  const goals = Boolean(capabilities.goals && args.hasOnChangePreferences);
  const temporaryReading = Boolean(capabilities.temporaryReading && args.hasOnChangePreferences);
  const clearOnSignOut = Boolean(capabilities.clearOnSignOut && args.hasOnChangePreferences);
  const optInProgressSync = Boolean(
    isSignedIn && capabilities.optInProgressSync && args.hasOnChangePreferences,
  );

  const memory = Boolean(capabilities.memory);
  const memoryEdit = Boolean(memory && capabilities.memoryEdit && args.hasOnEditMemory);
  const memoryPause = Boolean(memory && capabilities.memoryPause && args.hasOnSetMemoryPaused);
  const memoryForget = Boolean(memory && capabilities.memoryForget && args.hasOnForgetMemory);
  const memoryClearAll = Boolean(memory && capabilities.memoryClearAll && args.hasOnClearAllMemory);

  const localExport = Boolean(capabilities.localExport && args.hasOnExportLocal);
  const localErase = Boolean(capabilities.localErase && args.hasOnEraseLocal);
  const accountDeletion = Boolean(
    isSignedIn && capabilities.accountDeletion && args.hasOnRequestAccountDeletion,
  );

  const hasPreferencesSection =
    interfaceLanguage ||
    explanationLanguage ||
    level ||
    goals ||
    temporaryReading ||
    clearOnSignOut ||
    optInProgressSync;

  const hasDataSection = localExport || localErase || accountDeletion;

  return {
    interfaceLanguage,
    explanationLanguage,
    level,
    goals,
    temporaryReading,
    clearOnSignOut,
    optInProgressSync,
    memory,
    memoryEdit,
    memoryPause,
    memoryForget,
    memoryClearAll,
    localExport,
    localErase,
    accountDeletion,
    hasPreferencesSection,
    hasDataSection,
    hasAnyControl: hasPreferencesSection || memory || hasDataSection,
  };
}

export function isOperationBusy(
  busy: PrivacyBusyState | undefined,
  operation: PrivacyOperationKey,
  itemId?: string,
): boolean {
  if (!busy) return false;
  if (itemId !== undefined) {
    return Boolean(busy[operation] && (!busy.memoryItemId || busy.memoryItemId === itemId));
  }
  return Boolean(busy[operation]);
}

export function isAnyOperationBusy(busy: PrivacyBusyState | undefined): boolean {
  if (!busy) return false;
  for (const [key, value] of Object.entries(busy)) {
    if (key === 'memoryItemId') continue;
    if (value === true) return true;
  }
  return false;
}

export function getOperationError(
  error: PrivacyErrorState | null | undefined,
  operation: PrivacyOperationKey,
  itemId?: string,
): PrivacyErrorState | undefined {
  if (!error || !error.message.trim()) return undefined;
  if (!error.operation) return undefined;
  if (error.operation !== operation) return undefined;
  if (itemId !== undefined && error.memoryItemId !== undefined && error.memoryItemId !== itemId) {
    return undefined;
  }
  return error;
}

export function getOperationResult(
  result: PrivacyResultState | null | undefined,
  operation: PrivacyOperationKey,
): PrivacyResultState | undefined {
  if (!result || result.operation !== operation) return undefined;
  return result;
}

export function hasAnyVisiblePrivacyControl(effective: EffectivePrivacyCapabilities): boolean {
  return effective.hasAnyControl;
}

export function formatPreferenceLanguageChange(
  preferences: PrivacyPreferences,
  key: 'interfaceLanguage' | 'explanationLanguage',
  value: ProfileLanguage,
): PrivacyPreferences {
  return {
    ...preferences,
    [key]: value,
  };
}

export function formatPreferenceLevelChange(
  preferences: PrivacyPreferences,
  level: ProfileLevel,
): PrivacyPreferences {
  return {
    ...preferences,
    level,
  };
}
