export type ProfileLanguage =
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

export type ProfileLevel = 'simple' | 'standard' | 'deep';

export type ProfileState = 'pending' | 'guest' | 'signed-in';

export type ProfileDraft = {
  displayName: string;
  language: ProfileLanguage;
};

export type ProfilePreferences = {
  interfaceLanguage?: ProfileLanguage;
  explanationLanguage?: ProfileLanguage;
  level?: ProfileLevel;
  goals?: string[];
  temporaryReading?: boolean;
  clearOnSignOut?: boolean;
  optInProgressSync?: boolean;
};

export type ProfileLevelOption = {
  code: ProfileLevel;
  label: string;
  description: string;
};

export type ProfileLanguageOption = {
  code: ProfileLanguage;
  label: string;
  nativeLabel: string;
  langTag: ProfileLanguage;
};

export const PROFILE_LANGUAGES: readonly ProfileLanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', langTag: 'en' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', langTag: 'hi' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', langTag: 'bn' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', langTag: 'ta' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', langTag: 'te' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', langTag: 'kn' },
  { code: 'ml', label: 'Malayalam', nativeLabel: 'മലയാളം', langTag: 'ml' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी', langTag: 'mr' },
  { code: 'gu', label: 'Gujarati', nativeLabel: 'ગુજરાતી', langTag: 'gu' },
  { code: 'pa', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ', langTag: 'pa' },
  { code: 'od', label: 'Odia', nativeLabel: 'ଓଡ଼ିଆ', langTag: 'od' },
] as const;

export const PROFILE_LEVELS: readonly ProfileLevelOption[] = [
  {
    code: 'simple',
    label: 'Simple',
    description: 'Plain everyday phrasing with shorter steps.',
  },
  {
    code: 'standard',
    label: 'Standard',
    description: 'Balanced explanations with key terms.',
  },
  {
    code: 'deep',
    label: 'Deep',
    description: 'Detailed context, nuance, and connections.',
  },
] as const;

export const MAX_DISPLAY_NAME_GRAPHEMES = 64;
export const MAX_DISPLAY_NAME_CODE_UNITS = 256;
export const MAX_PROFILE_GOALS = 6;
export const MAX_GOAL_GRAPHEMES = 80;
export const MAX_GOAL_CODE_UNITS = 320;

// Disallow ASCII/C1 control characters and Unicode bidi override/isolate controls.
// Deliberately allows ZWNJ (U+200C) and ZWJ (U+200D) used in Kannada and Devanagari text.
const UNSUPPORTED_CHARS_RE = /[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/;

export type DisplayNameErrorCode =
  | 'empty'
  | 'whitespace'
  | 'control-chars'
  | 'too-long';

export type DisplayNameValidation =
  | { ok: true; value: string; graphemes: number }
  | { ok: false; code: DisplayNameErrorCode; message: string; graphemes: number };

export type ProfileDraftValidation =
  | {
      ok: true;
      value: ProfileDraft;
      displayName: Extract<DisplayNameValidation, { ok: true }>;
      languageOk: true;
    }
  | {
      ok: false;
      displayName: DisplayNameValidation;
      languageOk: boolean;
      languageMessage?: string;
    };

export type ProfileControls = {
  isPending: boolean;
  isGuest: boolean;
  isSignedIn: boolean;
  hasError: boolean;
  validation: ProfileDraftValidation;
  showDisplayNameError: boolean;
  canEdit: boolean;
  canSave: boolean;
  canSignIn: boolean;
  canSignOut: boolean;
  canContinue: boolean;
  canReplay: boolean;
  showIdentity: boolean;
  showSignInButton: boolean;
  showSignOutButton: boolean;
  showContinueButton: boolean;
  saveLabel: string;
  statusText: string;
};

const PROFILE_LANGUAGE_CODES = new Set<string>(PROFILE_LANGUAGES.map((o) => o.code));

export function isProfileLanguage(value: unknown): value is ProfileLanguage {
  return typeof value === 'string' && PROFILE_LANGUAGE_CODES.has(value);
}

export function isProfileLevel(value: unknown): value is ProfileLevel {
  return value === 'simple' || value === 'standard' || value === 'deep';
}

export function getLevelLabel(code: ProfileLevel): string {
  const found = PROFILE_LEVELS.find((option) => option.code === code);
  return found ? found.label : code;
}

export type GoalTextValidation =
  | { ok: true; value: string; graphemes: number }
  | { ok: false; code: DisplayNameErrorCode; message: string; graphemes: number };

export type ProfileGoalsValidation =
  | { ok: true; value: string[] }
  | {
      ok: false;
      code: 'too-many' | 'invalid-item' | 'duplicate';
      message: string;
      index?: number;
    };

export type ProfilePreferencesValidation =
  | { ok: true; value: ProfilePreferences }
  | { ok: false; errors: Partial<Record<keyof ProfilePreferences, string>> };

export function validateGoalText(raw: string): GoalTextValidation {
  if (typeof raw !== 'string' || raw.length === 0) {
    return {
      ok: false,
      code: 'empty',
      message: 'Enter a study goal.',
      graphemes: 0,
    };
  }

  if (UNSUPPORTED_CHARS_RE.test(raw)) {
    return {
      ok: false,
      code: 'control-chars',
      message: 'Remove unsupported control characters from your goal.',
      graphemes: countGraphemes(raw.trim()),
    };
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      code: 'whitespace',
      message: 'Study goal cannot be only spaces.',
      graphemes: 0,
    };
  }

  const graphemes = countGraphemes(trimmed);
  if (graphemes > MAX_GOAL_GRAPHEMES || trimmed.length > MAX_GOAL_CODE_UNITS) {
    return {
      ok: false,
      code: 'too-long',
      message: `Keep each study goal within ${MAX_GOAL_GRAPHEMES} characters.`,
      graphemes,
    };
  }

  return {
    ok: true,
    value: trimmed,
    graphemes,
  };
}

export function validateProfileGoals(goals: readonly string[]): ProfileGoalsValidation {
  if (goals.length > MAX_PROFILE_GOALS) {
    return {
      ok: false,
      code: 'too-many',
      message: `Add up to ${MAX_PROFILE_GOALS} study goals.`,
    };
  }

  const seen = new Set<string>();
  const normalized: string[] = [];

  for (let i = 0; i < goals.length; i += 1) {
    const check = validateGoalText(goals[i]);
    if (!check.ok) {
      return {
        ok: false,
        code: 'invalid-item',
        message: check.message,
        index: i,
      };
    }

    const key = check.value.toLocaleLowerCase();
    if (seen.has(key)) {
      return {
        ok: false,
        code: 'duplicate',
        message: 'That study goal is already in your list.',
        index: i,
      };
    }
    seen.add(key);
    normalized.push(check.value);
  }

  return { ok: true, value: normalized };
}

export function validateProfilePreferences(
  prefs: ProfilePreferences,
): ProfilePreferencesValidation {
  const errors: Partial<Record<keyof ProfilePreferences, string>> = {};
  const value: ProfilePreferences = {};

  if (prefs.interfaceLanguage !== undefined) {
    if (!isProfileLanguage(prefs.interfaceLanguage)) {
      errors.interfaceLanguage = 'Choose a supported language.';
    } else {
      value.interfaceLanguage = prefs.interfaceLanguage;
    }
  }

  if (prefs.explanationLanguage !== undefined) {
    if (!isProfileLanguage(prefs.explanationLanguage)) {
      errors.explanationLanguage = 'Choose a supported language.';
    } else {
      value.explanationLanguage = prefs.explanationLanguage;
    }
  }

  if (prefs.level !== undefined) {
    if (!isProfileLevel(prefs.level)) {
      errors.level = 'Choose Simple, Standard, or Deep.';
    } else {
      value.level = prefs.level;
    }
  }

  if (prefs.goals !== undefined) {
    const goalsCheck = validateProfileGoals(prefs.goals);
    if (!goalsCheck.ok) {
      errors.goals = goalsCheck.message;
    } else {
      value.goals = goalsCheck.value;
    }
  }

  if (prefs.temporaryReading !== undefined) {
    if (typeof prefs.temporaryReading !== 'boolean') {
      errors.temporaryReading = 'Temporary reading must be on or off.';
    } else {
      value.temporaryReading = prefs.temporaryReading;
    }
  }

  if (prefs.clearOnSignOut !== undefined) {
    if (typeof prefs.clearOnSignOut !== 'boolean') {
      errors.clearOnSignOut = 'Clear on sign-out must be on or off.';
    } else {
      value.clearOnSignOut = prefs.clearOnSignOut;
    }
  }

  if (prefs.optInProgressSync !== undefined) {
    if (typeof prefs.optInProgressSync !== 'boolean') {
      errors.optInProgressSync = 'Progress sync must be on or off.';
    } else {
      value.optInProgressSync = prefs.optInProgressSync;
    }
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, value };
}

export function countGraphemes(text: string): number {
  if (!text) return 0;
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text))
      .length;
  }
  return Array.from(text).length;
}

export function validateDisplayName(raw: string): DisplayNameValidation {
  if (typeof raw !== 'string' || raw.length === 0) {
    return {
      ok: false,
      code: 'empty',
      message: 'Enter a display name.',
      graphemes: 0,
    };
  }

  if (UNSUPPORTED_CHARS_RE.test(raw)) {
    return {
      ok: false,
      code: 'control-chars',
      message: 'Remove unsupported control characters from your display name.',
      graphemes: countGraphemes(raw.trim()),
    };
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      code: 'whitespace',
      message: 'Display name cannot be only spaces.',
      graphemes: 0,
    };
  }

  const graphemes = countGraphemes(trimmed);
  if (graphemes > MAX_DISPLAY_NAME_GRAPHEMES || trimmed.length > MAX_DISPLAY_NAME_CODE_UNITS) {
    return {
      ok: false,
      code: 'too-long',
      message: `Keep your display name within ${MAX_DISPLAY_NAME_GRAPHEMES} characters.`,
      graphemes,
    };
  }

  return {
    ok: true,
    value: trimmed,
    graphemes,
  };
}

export function validateProfileDraft(draft: ProfileDraft): ProfileDraftValidation {
  const displayName = validateDisplayName(draft.displayName);
  const languageOk = isProfileLanguage(draft.language);

  if (displayName.ok && languageOk) {
    return {
      ok: true,
      value: {
        displayName: displayName.value,
        language: draft.language,
      },
      displayName,
      languageOk: true,
    };
  }

  return {
    ok: false,
    displayName,
    languageOk,
    languageMessage: languageOk ? undefined : 'Choose a supported language.',
  };
}

export function getLanguageLabel(code: ProfileLanguage): string {
  const found = PROFILE_LANGUAGES.find((option) => option.code === code);
  return found ? `${found.nativeLabel} (${found.label})` : code;
}

export function getProfileControls(args: {
  state: ProfileState;
  value: ProfileDraft;
  saving: boolean;
  dirty: boolean;
  error?: string;
}): ProfileControls {
  const validation = validateProfileDraft(args.value);
  const isPending = args.state === 'pending';
  const isGuest = args.state === 'guest';
  const isSignedIn = args.state === 'signed-in';
  const hasError = typeof args.error === 'string' && args.error.trim().length > 0;

  const showDisplayNameError =
    !isPending &&
    !validation.displayName.ok &&
    (args.dirty || validation.displayName.code !== 'empty');

  const canEdit = !isPending && !args.saving;
  const canSave = !isPending && !args.saving && validation.ok && (args.dirty || hasError);
  const canSignIn = isGuest && !args.saving;
  const canSignOut = isSignedIn && !args.saving;
  const canContinue = isGuest && !args.saving;
  const canReplay = !isPending && !args.saving;

  let saveLabel = 'Save changes';
  if (args.saving) {
    saveLabel = 'Saving…';
  } else if (hasError) {
    saveLabel = 'Retry save';
  }

  let statusText = 'Saved';
  if (isPending) {
    statusText = 'Checking session…';
  } else if (args.saving) {
    statusText = 'Saving…';
  } else if (hasError) {
    statusText = 'Could not save — try again';
  } else if (args.dirty) {
    statusText = 'Unsaved changes';
  } else if (isGuest) {
    statusText = 'Guest';
  } else if (isSignedIn) {
    statusText = 'Signed in';
  }

  return {
    isPending,
    isGuest,
    isSignedIn,
    hasError,
    validation,
    showDisplayNameError,
    canEdit,
    canSave,
    canSignIn,
    canSignOut,
    canContinue,
    canReplay,
    showIdentity: !isPending,
    showSignInButton: isGuest,
    showSignOutButton: isPending || isSignedIn,
    showContinueButton: isGuest,
    saveLabel,
    statusText,
  };
}

export const PRIVACY_ITEMS = [
  {
    id: 'local-library',
    title: 'Your library stays with you',
    body: 'Readings, notes, and progress stay available on this device and clear when you remove site data.',
  },
  {
    id: 'cloud-preferences',
    title: 'Account preferences',
    body: 'When you sign in, your display name, language, and learning track are saved to your account.',
  },
  {
    id: 'ai-processing',
    title: 'AI study features',
    body: 'Only the text you choose to study is processed when you request explanations, diagrams, quizzes, or voice.',
  },
  {
    id: 'policies',
    title: 'Policies',
    body: 'Read our Privacy Policy, Terms of Service, and Cookie Policy for full details.',
  },
] as const;
