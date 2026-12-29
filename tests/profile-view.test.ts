import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  countGraphemes,
  getLanguageLabel,
  getLevelLabel,
  getProfileControls,
  isProfileLanguage,
  isProfileLevel,
  MAX_DISPLAY_NAME_CODE_UNITS,
  MAX_DISPLAY_NAME_GRAPHEMES,
  MAX_GOAL_CODE_UNITS,
  MAX_GOAL_GRAPHEMES,
  MAX_PROFILE_GOALS,
  PRIVACY_ITEMS,
  PROFILE_LANGUAGES,
  PROFILE_LEVELS,
  validateDisplayName,
  validateGoalText,
  validateProfileDraft,
  validateProfileGoals,
  validateProfilePreferences,
} from '../lib/profile-view';
import {
  ENGLISH_PROFILE,
  HINDI_PROFILE,
  INDIC_ZWJ_PROFILE,
  KANNADA_PROFILE,
  LONG_DEVANAGARI_CONJUNCT,
  LONG_KANNADA_64_GRAPHEMES,
  LONG_KANNADA_65_GRAPHEMES,
  LONG_MULTILINGUAL_VALID,
} from './fixtures/profile-view/fixtures';

const repoRoot = process.cwd();

test('display name validation rejects empty, whitespace, control, bidi, and overlong names', () => {
  const empty = validateDisplayName('');
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.code, 'empty');

  const spaces = validateDisplayName('   \u00A0  ');
  assert.equal(spaces.ok, false);
  if (!spaces.ok) assert.equal(spaces.code, 'whitespace');

  const newline = validateDisplayName('Asha\nRao');
  assert.equal(newline.ok, false);
  if (!newline.ok) assert.equal(newline.code, 'control-chars');

  const nullChar = validateDisplayName('Asha\u0000Rao');
  assert.equal(nullChar.ok, false);
  if (!nullChar.ok) assert.equal(nullChar.code, 'control-chars');

  const bidiOverride = validateDisplayName('\u202EAsha');
  assert.equal(bidiOverride.ok, false);
  if (!bidiOverride.ok) assert.equal(bidiOverride.code, 'control-chars');

  const overlongLatin = validateDisplayName('a'.repeat(MAX_DISPLAY_NAME_GRAPHEMES + 1));
  assert.equal(overlongLatin.ok, false);
  if (!overlongLatin.ok) assert.equal(overlongLatin.code, 'too-long');

  const overlongKannada = validateDisplayName(LONG_KANNADA_65_GRAPHEMES);
  assert.equal(overlongKannada.ok, false);
  if (!overlongKannada.ok) assert.equal(overlongKannada.code, 'too-long');

  // Extreme code-unit string made of combining marks inside few graphemes must still fail code-unit cap
  const combiningFlood = 'a' + '\u0301'.repeat(MAX_DISPLAY_NAME_CODE_UNITS + 10);
  const floodResult = validateDisplayName(combiningFlood);
  assert.equal(floodResult.ok, false);
  if (!floodResult.ok) assert.equal(floodResult.code, 'too-long');
});

test('display name validation accepts trimmed English, Kannada, Hindi, ZWNJ, and grapheme boundary names', () => {
  const english = validateDisplayName(`  ${ENGLISH_PROFILE.displayName}  `);
  assert.equal(english.ok, true);
  if (english.ok) assert.equal(english.value, ENGLISH_PROFILE.displayName);

  const kannada = validateDisplayName(KANNADA_PROFILE.displayName);
  assert.equal(kannada.ok, true);

  const hindi = validateDisplayName(HINDI_PROFILE.displayName);
  assert.equal(hindi.ok, true);

  const zwj = validateDisplayName(INDIC_ZWJ_PROFILE.displayName);
  assert.equal(zwj.ok, true);

  const mixed = validateDisplayName(LONG_MULTILINGUAL_VALID.displayName);
  assert.equal(mixed.ok, true);

  const exactly64 = validateDisplayName(LONG_KANNADA_64_GRAPHEMES);
  assert.equal(exactly64.ok, true);
  if (exactly64.ok) assert.equal(exactly64.graphemes, 64);

  const conjuncts = validateDisplayName(LONG_DEVANAGARI_CONJUNCT);
  assert.equal(conjuncts.ok, true);
  assert.ok(countGraphemes(LONG_DEVANAGARI_CONJUNCT) <= MAX_DISPLAY_NAME_GRAPHEMES);
});

test('profile language helpers and draft validation cover all 11 supported languages strictly', () => {
  assert.deepEqual(
    PROFILE_LANGUAGES.map((l) => l.code),
    ['en', 'hi', 'bn', 'ta', 'te', 'kn', 'ml', 'mr', 'gu', 'pa', 'od'],
  );
  for (const code of ['en', 'hi', 'bn', 'ta', 'te', 'kn', 'ml', 'mr', 'gu', 'pa', 'od']) {
    assert.equal(isProfileLanguage(code), true, `Expected ${code} to be supported`);
  }
  assert.equal(isProfileLanguage('fr'), false);
  assert.equal(getLanguageLabel('kn'), 'ಕನ್ನಡ (Kannada)');
  assert.equal(getLanguageLabel('hi'), 'हिन्दी (Hindi)');
  assert.equal(getLanguageLabel('ta'), 'தமிழ் (Tamil)');

  const valid = validateProfileDraft(KANNADA_PROFILE);
  assert.equal(valid.ok, true);

  const validTamil = validateProfileDraft({
    displayName: 'Asha',
    language: 'ta',
  });
  assert.equal(validTamil.ok, true);

  const badLang = validateProfileDraft({
    displayName: 'Asha',
    language: 'fr' as 'en',
  });
  assert.equal(badLang.ok, false);
  if (!badLang.ok) assert.equal(badLang.languageOk, false);
});

test('getProfileControls enforces pending, guest, signed-in, saving, dirty, and error guards', () => {
  // Pending hides identity and disables sign-out, editing, saving, replay
  const pending = getProfileControls({
    state: 'pending',
    value: KANNADA_PROFILE,
    saving: false,
    dirty: true,
    error: 'Old error',
  });
  assert.equal(pending.showIdentity, false);
  assert.equal(pending.showSignOutButton, true);
  assert.equal(pending.canSignOut, false);
  assert.equal(pending.canEdit, false);
  assert.equal(pending.canSave, false);
  assert.equal(pending.canReplay, false);
  assert.equal(pending.showDisplayNameError, false);

  // Guest offers Sign in and Continue as guest
  const guest = getProfileControls({
    state: 'guest',
    value: { displayName: '', language: 'en' },
    saving: false,
    dirty: false,
  });
  assert.equal(guest.showIdentity, true);
  assert.equal(guest.showSignInButton, true);
  assert.equal(guest.showContinueButton, true);
  assert.equal(guest.showSignOutButton, false);
  assert.equal(guest.canSignIn, true);
  assert.equal(guest.canContinue, true);
  assert.equal(guest.canSave, false);
  assert.equal(guest.showDisplayNameError, false);

  // Guest with dirty empty name shows inline validation
  const guestDirtyEmpty = getProfileControls({
    state: 'guest',
    value: { displayName: '', language: 'en' },
    saving: false,
    dirty: true,
  });
  assert.equal(guestDirtyEmpty.showDisplayNameError, true);
  assert.equal(guestDirtyEmpty.canSave, false);

  // Signed-in dirty valid enables Save and Sign out
  const signedInDirty = getProfileControls({
    state: 'signed-in',
    value: HINDI_PROFILE,
    saving: false,
    dirty: true,
  });
  assert.equal(signedInDirty.canSave, true);
  assert.equal(signedInDirty.canSignOut, true);
  assert.equal(signedInDirty.showSignInButton, false);
  assert.equal(signedInDirty.statusText, 'Unsaved changes');

  // Saving disables all conflicting actions
  const saving = getProfileControls({
    state: 'signed-in',
    value: ENGLISH_PROFILE,
    saving: true,
    dirty: true,
  });
  assert.equal(saving.canEdit, false);
  assert.equal(saving.canSave, false);
  assert.equal(saving.canSignOut, false);
  assert.equal(saving.canReplay, false);
  assert.equal(saving.saveLabel, 'Saving…');

  // Error offers retry via Save even when dirty is false
  const retry = getProfileControls({
    state: 'signed-in',
    value: ENGLISH_PROFILE,
    saving: false,
    dirty: false,
    error: 'Request failed',
  });
  assert.equal(retry.hasError, true);
  assert.equal(retry.canSave, true);
  assert.equal(retry.saveLabel, 'Retry save');

  // Error with invalid name keeps Save disabled until fixed
  const invalidRetry = getProfileControls({
    state: 'signed-in',
    value: { displayName: '   ', language: 'en' },
    saving: false,
    dirty: true,
    error: 'Request failed',
  });
  assert.equal(invalidRetry.canSave, false);
  assert.equal(invalidRetry.showDisplayNameError, true);
});

test('privacy copy states local storage, account preferences, AI features, and policy links cleanly', () => {
  const combined = PRIVACY_ITEMS.map((item) => `${item.title} ${item.body}`).join(' ');
  assert.match(combined, /device/i);
  assert.match(combined, /account preferences/i);
  assert.match(combined, /only the text you choose to study/i);
  assert.match(combined, /Privacy Policy/i);
  assert.match(combined, /Terms of Service/i);
  assert.doesNotMatch(combined, /explicit confirmation/i);
  assert.doesNotMatch(combined, /automatically deleted/i);
});

test('profile-view files stay strictly controlled, Supabase-free, and theme-token compliant', () => {
  const libSource = readFileSync(path.join(repoRoot, 'lib/profile-view/index.ts'), 'utf8');
  const componentSource = readFileSync(
    path.join(repoRoot, 'components/profile-view/profile-view.tsx'),
    'utf8',
  );
  const indexSource = readFileSync(
    path.join(repoRoot, 'components/profile-view/index.ts'),
    'utf8',
  );
  const cssSource = readFileSync(
    path.join(repoRoot, 'components/profile-view/profile-view.module.css'),
    'utf8',
  );

  assert.match(componentSource, /^'use client';/);
  assert.match(indexSource, /export \{ ProfileView \} from '\.\/profile-view';/);
  assert.match(indexSource, /export type \{ ProfileDraft, ProfileProps \} from '\.\/profile-view';/);

  for (const [name, source] of [
    ['lib/profile-view/index.ts', libSource],
    ['components/profile-view/profile-view.tsx', componentSource],
    ['components/profile-view/index.ts', indexSource],
  ] as const) {
    assert.doesNotMatch(source, /supabase/i, `${name} must not import or reference Supabase`);
    assert.doesNotMatch(source, /\buseState\b|\buseEffect\b|\buseReducer\b/, `${name} must stay purely controlled`);
  }

  // CSS Module uses Paper/Night theme vars, >=16px input font, reduced motion, Indic wrapping
  assert.match(cssSource, /var\(--sheet\)/);
  assert.match(cssSource, /var\(--primary\)/);
  assert.match(cssSource, /var\(--clay\)/);
  assert.match(cssSource, /var\(--ink\)/);
  assert.match(cssSource, /var\(--muted\)/);
  assert.match(cssSource, /font-size:\s*1rem/);
  assert.match(cssSource, /overflow-wrap:\s*anywhere/);
  assert.match(cssSource, /prefers-reduced-motion:\s*reduce/);
});

test('ProfileView renders accessible markup across all states via react-dom/server', () => {
  const loaderUrl = path.join(repoRoot, 'tests/fixtures/profile-view/css-module-loader.mjs');
  const scriptPath = path.join(repoRoot, 'tests/fixtures/profile-view/render-check.tsx');
  const output = execFileSync(
    process.execPath,
    ['--import', 'tsx', '--import', loaderUrl, scriptPath],
    {
      cwd: repoRoot,
      encoding: 'utf8',
    },
  );
  assert.match(output, /all 11 SSR & accessibility suites passed/);
});

test('ProfilePreferences helpers validate level, Indic goals, and toggles strictly', () => {
  assert.deepEqual(
    PROFILE_LEVELS.map((l) => l.code),
    ['simple', 'standard', 'deep'],
  );
  assert.equal(isProfileLevel('simple'), true);
  assert.equal(isProfileLevel('standard'), true);
  assert.equal(isProfileLevel('deep'), true);
  assert.equal(isProfileLevel('expert'), false);
  assert.equal(getLevelLabel('deep'), 'Deep');

  const okGoal = validateGoalText('  ಕನ್ನಡ\u200cಕಥೆಗಳನ್ನು ಓದು  ');
  assert.equal(okGoal.ok, true);
  if (okGoal.ok) assert.equal(okGoal.value, 'ಕನ್ನಡ\u200cಕಥೆಗಳನ್ನು ಓದು');

  const emptyGoal = validateGoalText('');
  assert.equal(emptyGoal.ok, false);
  if (!emptyGoal.ok) assert.equal(emptyGoal.code, 'empty');

  const ctrlGoal = validateGoalText('Read\u202Efast');
  assert.equal(ctrlGoal.ok, false);
  if (!ctrlGoal.ok) assert.equal(ctrlGoal.code, 'control-chars');

  const longGoal = validateGoalText('क'.repeat(MAX_GOAL_GRAPHEMES + 1));
  assert.equal(longGoal.ok, false);
  if (!longGoal.ok) assert.equal(longGoal.code, 'too-long');

  const floodGoal = validateGoalText('a' + '\u0301'.repeat(MAX_GOAL_CODE_UNITS + 5));
  assert.equal(floodGoal.ok, false);
  if (!floodGoal.ok) assert.equal(floodGoal.code, 'too-long');

  const tooMany = validateProfileGoals(
    Array.from({ length: MAX_PROFILE_GOALS + 1 }, (_, i) => `Goal ${i + 1}`),
  );
  assert.equal(tooMany.ok, false);
  if (!tooMany.ok) assert.equal(tooMany.code, 'too-many');

  const dup = validateProfileGoals(['Daily chapter', 'daily chapter']);
  assert.equal(dup.ok, false);
  if (!dup.ok) assert.equal(dup.code, 'duplicate');

  const validPrefs = validateProfilePreferences({
    interfaceLanguage: 'kn',
    explanationLanguage: 'hi',
    level: 'standard',
    goals: ['Finish chapter 3', 'ಅಧ್ಯಾಯ 4'],
    temporaryReading: true,
    clearOnSignOut: false,
    optInProgressSync: true,
  });
  assert.equal(validPrefs.ok, true);

  const badPrefs = validateProfilePreferences({
    interfaceLanguage: 'fr' as 'en',
    level: 'ultra' as 'simple',
    goals: ['   '],
  });
  assert.equal(badPrefs.ok, false);
  if (!badPrefs.ok) {
    assert.ok(badPrefs.errors.interfaceLanguage);
    assert.ok(badPrefs.errors.level);
    assert.ok(badPrefs.errors.goals);
  }
});

test('ProfileView optional privacy slot renders when signed-in/guest and stays hidden while pending', () => {
  const loaderUrl = path.join(repoRoot, 'tests/fixtures/profile-view/css-module-loader.mjs');
  const script = `
    import assert from 'node:assert/strict';
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import { ProfileView } from './components/profile-view/index.ts';
    import { PrivacyView } from './components/privacy-view/index.ts';

    const noop = () => {};
    const base = {
      value: { displayName: 'Ananya', language: 'kn' },
      onChange: noop,
      paths: React.createElement('div', null, 'Exam path'),
      saving: false,
      dirty: false,
      onSave: noop,
      onSignIn: noop,
      onSignOut: noop,
      onReplay: noop,
      onContinue: noop,
    };

    const withoutPrivacy = renderToStaticMarkup(
      React.createElement(ProfileView, { ...base, state: 'signed-in' }),
    );
    assert.equal(withoutPrivacy.includes('privacySlot'), false);
    assert.equal(withoutPrivacy.includes('What Smriti remembers'), false);

    const privacyNode = React.createElement(PrivacyView, {
      state: 'signed-in',
      scopeKey: 'user-a',
      capabilities: { memory: true, localExport: true },
      memoryItems: [{ id: 'm1', label: 'Focus', value: 'Kannada poetry' }],
      onExportLocal: noop,
    });

    const withPrivacy = renderToStaticMarkup(
      React.createElement(ProfileView, { ...base, state: 'signed-in', privacy: privacyNode }),
    );
    assert.equal(withPrivacy.includes('privacySlot'), true);
    assert.equal(withPrivacy.includes('What Smriti remembers'), true);
    assert.equal(withPrivacy.includes('Kannada poetry'), true);

    const pendingWithPrivacy = renderToStaticMarkup(
      React.createElement(ProfileView, { ...base, state: 'pending', privacy: privacyNode }),
    );
    assert.equal(pendingWithPrivacy.includes('privacySlot'), false);
    assert.equal(pendingWithPrivacy.includes('Kannada poetry'), false);
    assert.equal(pendingWithPrivacy.includes('What Smriti remembers'), false);

    console.log('profile-privacy-slot: passed');
  `;

  const output = execFileSync(
    process.execPath,
    ['--import', 'tsx', '--import', loaderUrl, '--input-type=module', '-e', script],
    {
      cwd: repoRoot,
      encoding: 'utf8',
    },
  );
  assert.match(output, /profile-privacy-slot: passed/);
});
