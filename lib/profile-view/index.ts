export type ProfileLanguage = 'en' | 'kn' | 'hi';

export type ProfileState = 'pending' | 'guest' | 'signed-in';

export type ProfileDraft = {
  displayName: string;
  language: ProfileLanguage;
};

export type ProfileLanguageOption = {
  code: ProfileLanguage;
  label: string;
  nativeLabel: string;
  langTag: ProfileLanguage;
};

export const PROFILE_LANGUAGES: readonly ProfileLanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', langTag: 'en' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', langTag: 'kn' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', langTag: 'hi' },
] as const;

export const MAX_DISPLAY_NAME_GRAPHEMES = 64;
export const MAX_DISPLAY_NAME_CODE_UNITS = 256;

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

export function isProfileLanguage(value: unknown): value is ProfileLanguage {
  return value === 'en' || value === 'kn' || value === 'hi';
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
      message: 'Enter a private display name.',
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
      message: `Keep your private display name within ${MAX_DISPLAY_NAME_GRAPHEMES} characters.`,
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
    languageMessage: languageOk ? undefined : 'Choose English, Kannada, or Hindi.',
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

  let saveLabel = 'Save preferences';
  if (args.saving) {
    saveLabel = 'Saving…';
  } else if (hasError) {
    saveLabel = 'Retry save';
  }

  let statusText = 'All preferences saved';
  if (isPending) {
    statusText = 'Checking session…';
  } else if (args.saving) {
    statusText = 'Saving preferences…';
  } else if (hasError) {
    statusText = 'Save failed — review and retry';
  } else if (args.dirty) {
    statusText = 'Unsaved changes';
  } else if (isGuest) {
    statusText = 'Browsing as guest';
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
    title: 'Books and notes stay on this device',
    body: 'Your books, PDFs, notes, and reading progress stay device-local in your browser. Clearing site data removes them.',
  },
  {
    id: 'cloud-preferences',
    title: 'Limited cloud preferences',
    body: 'When you sign in, only limited account preferences (your private display name and explanation language) are stored in the cloud. Books and notes are not synced to the cloud.',
  },
  {
    id: 'ai-confirmation',
    title: 'Explicit confirmation for AI',
    body: 'Sending text for AI explanations, lessons, quizzes, translation, or voice requires your explicit confirmation each time.',
  },
  {
    id: 'private-name',
    title: 'Private display name',
    body: 'Your display name is private to your account and preferences. It is never shown as a public room identity.',
  },
] as const;
