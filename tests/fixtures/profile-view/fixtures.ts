import type { ProfileDraft, ProfileState } from '../../../lib/profile-view';

export const ENGLISH_PROFILE: ProfileDraft = {
  displayName: 'Ananya Rao',
  language: 'en',
};

export const KANNADA_PROFILE: ProfileDraft = {
  displayName: 'ಅನನ್ಯಾ ರಾವ್ — ವಿಜ್ಞಾನ ವಿದ್ಯಾರ್ಥಿ',
  language: 'kn',
};

export const HINDI_PROFILE: ProfileDraft = {
  displayName: 'अनन्या राव — विज्ञान पाठक',
  language: 'hi',
};

export const INDIC_ZWJ_PROFILE: ProfileDraft = {
  displayName: 'ಕನ್ನಡ\u200cಸಾಹಿತ್ಯ',
  language: 'kn',
};

export const LONG_MULTILINGUAL_VALID: ProfileDraft = {
  displayName: 'Ananya ಕನ್ನಡ हिन्दी Study Reader 123',
  language: 'kn',
};

export const LONG_KANNADA_64_GRAPHEMES = 'ಕ'.repeat(64);
export const LONG_KANNADA_65_GRAPHEMES = 'ಕ'.repeat(65);
export const LONG_DEVANAGARI_CONJUNCT = 'क्ष'.repeat(30); // >60 UTF-16 code units, 30 graphemes

export type MockCallbacks = {
  changes: ProfileDraft[];
  counts: {
    save: number;
    signIn: number;
    signOut: number;
    replay: number;
    continue: number;
  };
  handlers: {
    onChange: (next: ProfileDraft) => void;
    onSave: () => void;
    onSignIn: () => void;
    onSignOut: () => void;
    onReplay: () => void;
    onContinue: () => void;
  };
};

export function createMockCallbacks(): MockCallbacks {
  const changes: ProfileDraft[] = [];
  const counts = {
    save: 0,
    signIn: 0,
    signOut: 0,
    replay: 0,
    continue: 0,
  };

  return {
    changes,
    counts,
    handlers: {
      onChange: (next) => {
        changes.push(next);
      },
      onSave: () => {
        counts.save += 1;
      },
      onSignIn: () => {
        counts.signIn += 1;
      },
      onSignOut: () => {
        counts.signOut += 1;
      },
      onReplay: () => {
        counts.replay += 1;
      },
      onContinue: () => {
        counts.continue += 1;
      },
    },
  };
}

export function makeProfileProps(overrides: {
  state?: ProfileState;
  value?: ProfileDraft;
  saving?: boolean;
  dirty?: boolean;
  error?: string;
} = {}) {
  const mock = createMockCallbacks();
  return {
    mock,
    props: {
      state: overrides.state ?? 'signed-in',
      value: overrides.value ?? ENGLISH_PROFILE,
      saving: overrides.saving ?? false,
      dirty: overrides.dirty ?? false,
      error: overrides.error,
      ...mock.handlers,
    },
  };
}
