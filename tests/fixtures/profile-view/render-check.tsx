import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ProfileView } from '../../../components/profile-view';
import {
  ENGLISH_PROFILE,
  HINDI_PROFILE,
  INDIC_ZWJ_PROFILE,
  KANNADA_PROFILE,
  LONG_KANNADA_65_GRAPHEMES,
  makeProfileProps,
} from './fixtures';

function render(element: React.ReactElement): string {
  return renderToStaticMarkup(element);
}

function getButtonTag(html: string, labelText: string): string {
  const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
  const found = buttons.find((button) => button.includes(labelText));
  assert.ok(found, `Expected button containing "${labelText}" in rendered HTML`);
  return found;
}

function isButtonDisabled(html: string, labelText: string): boolean {
  const openTag = getButtonTag(html, labelText).match(/^<button\b[^>]*>/)?.[0] ?? '';
  return /\sdisabled(?:=|(?:\s|>))/.test(openTag);
}

function isRadioChecked(html: string, value: string): boolean {
  const match = html.match(new RegExp(`<input[^>]*type="radio"[^>]*value="${value}"[^>]*>`));
  assert.ok(match, `Expected radio input with value="${value}"`);
  return /\schecked(?:=|(?:\s|>))/.test(match[0]);
}

// 1. Pending state: zero stale identity, disabled sign-out, no error alert, no stale paths
{
  const { props } = makeProfileProps({
    state: 'pending',
    value: { displayName: 'SECRET STALE IDENTITY', language: 'kn' },
    error: 'Stale error should stay hidden',
    dirty: true,
  });

  const html = render(
    React.createElement(ProfileView, {
      ...props,
      paths: React.createElement('div', null, 'STALE LEARNING PATH'),
    }),
  );

  assert.equal(html.includes('SECRET STALE IDENTITY'), false, 'Pending state must hide display name');
  assert.equal(html.includes('STALE LEARNING PATH'), false, 'Pending state must hide stale paths');
  assert.equal(html.includes('Stale error should stay hidden'), false, 'Pending state must hide stale errors');
  assert.equal(html.includes('data-profile-state="pending"'), true);
  assert.equal(html.includes('aria-busy="true"'), true);
  assert.equal(html.includes('role="status"'), true);
  assert.equal(html.includes('Checking session'), true);
  assert.equal(isButtonDisabled(html, 'Sign out'), true, 'Sign out must be disabled while pending');
  assert.equal(isButtonDisabled(html, 'Replay tutorial'), true, 'Replay must be disabled while pending');
  assert.equal(html.includes('Sign in'), false);
  assert.equal(html.includes('Continue as guest'), false);
}

// 2. Guest state: Sign in + Continue as guest available, no Sign out, paths slot rendered
{
  const { props } = makeProfileProps({
    state: 'guest',
    value: { displayName: '', language: 'en' },
    dirty: false,
  });

  const html = render(
    React.createElement(ProfileView, {
      ...props,
      paths: React.createElement('div', { 'data-testid': 'path-slot' }, 'Custom Exam Path'),
    }),
  );

  assert.equal(html.includes('data-profile-state="guest"'), true);
  assert.equal(html.includes('Custom Exam Path'), true, 'Paths slot must render as-is');
  assert.equal(isButtonDisabled(html, 'Sign in'), false);
  assert.equal(isButtonDisabled(html, 'Continue as guest'), false);
  assert.equal(html.includes('Sign out'), false);
  assert.equal(isButtonDisabled(html, 'Save preferences'), true, 'Save disabled when not dirty');
  assert.equal(html.includes('Guest reader'), true);
  assert.equal(html.includes('aria-invalid="true"'), false, 'Clean empty guest draft should not mark invalid');
  assert.equal(isRadioChecked(html, 'en'), true);
  assert.equal(isRadioChecked(html, 'kn'), false);
  assert.equal(isRadioChecked(html, 'hi'), false);
}

// 3. Guest state while saving: all interactive actions disabled
{
  const { props } = makeProfileProps({
    state: 'guest',
    value: ENGLISH_PROFILE,
    dirty: true,
    saving: true,
  });

  const html = render(
    React.createElement(ProfileView, {
      ...props,
      paths: React.createElement('div', null, 'Exam Path'),
    }),
  );

  assert.equal(isButtonDisabled(html, 'Saving…'), true);
  assert.equal(isButtonDisabled(html, 'Sign in'), true);
  assert.equal(isButtonDisabled(html, 'Continue as guest'), true);
  assert.equal(isButtonDisabled(html, 'Replay tutorial'), true);
}

// 4. Signed-in state: private label, Sign out enabled, language radio association, privacy copy
{
  const { props } = makeProfileProps({
    state: 'signed-in',
    value: KANNADA_PROFILE,
    dirty: false,
  });

  const html = render(
    React.createElement(ProfileView, {
      ...props,
      paths: React.createElement('div', null, 'Kannada Literature Path'),
    }),
  );

  assert.equal(html.includes('data-profile-state="signed-in"'), true);
  assert.equal(html.includes(KANNADA_PROFILE.displayName), true);
  assert.equal(html.includes('Kannada Literature Path'), true);
  assert.equal(html.includes('Private display name'), true);
  assert.equal(html.includes('not a public room'), true);
  assert.equal(html.includes('device-local'), true);
  assert.equal(html.includes('limited account preferences'), true);
  assert.equal(html.includes('explicit confirmation'), true);
  assert.equal(isButtonDisabled(html, 'Sign out'), false);
  assert.equal(isButtonDisabled(html, 'Replay tutorial'), false);
  assert.equal(html.includes('Sign in'), false);
  assert.equal(html.includes('Continue as guest'), false);
  assert.equal(isRadioChecked(html, 'kn'), true);
  assert.equal(isRadioChecked(html, 'en'), false);
  assert.equal(isRadioChecked(html, 'hi'), false);

  // Accessibility: label htmlFor matches input id, aria-describedby present, mobile input attributes
  const labelFor = html.match(/<label[^>]*for="([^"]+)"[^>]*>Private display name<\/label>/);
  assert.ok(labelFor, 'Display name label must use htmlFor');
  assert.ok(html.includes(`id="${labelFor[1]}"`), 'Input id must match label htmlFor');
  assert.ok(html.includes('aria-describedby='), 'Input must declare aria-describedby');
  assert.ok(html.includes('autoComplete="name"') || html.includes('autocomplete="name"'));
  assert.ok(html.includes('enterKeyHint="done"') || html.includes('enterkeyhint="done"'));
  assert.ok(html.includes('dir="auto"'));
  assert.ok(html.includes('lang="kn"'));
  assert.ok(html.includes('lang="hi"'));

  // Never promise cloud book sync, automatic deletion, or public room names
  assert.equal(/sync your books to the cloud/i.test(html), false);
  assert.equal(/automatically deleted/i.test(html), false);
}

// 5. Dirty state: unsaved indicator and Save enabled
{
  const { props } = makeProfileProps({
    state: 'signed-in',
    value: HINDI_PROFILE,
    dirty: true,
  });

  const html = render(
    React.createElement(ProfileView, {
      ...props,
      paths: React.createElement('div', null, 'Hindi Path'),
    }),
  );

  assert.equal(html.includes('Unsaved changes'), true);
  assert.equal(isButtonDisabled(html, 'Save preferences'), false);
  assert.equal(html.includes(HINDI_PROFILE.displayName), true);
  assert.equal(isRadioChecked(html, 'hi'), true);
}

// 6. Saving state: disables conflicting submissions & sign-out, indicates saving
{
  const { props } = makeProfileProps({
    state: 'signed-in',
    value: ENGLISH_PROFILE,
    saving: true,
    dirty: true,
  });

  const html = render(
    React.createElement(ProfileView, {
      ...props,
      paths: React.createElement('div', null, 'Exam Path'),
    }),
  );

  assert.equal(html.includes('Saving…'), true);
  assert.equal(html.includes('aria-busy="true"'), true);
  assert.equal(isButtonDisabled(html, 'Saving…'), true);
  assert.equal(isButtonDisabled(html, 'Sign out'), true);
  assert.equal(isButtonDisabled(html, 'Replay tutorial'), true);
  const inputTag = html.match(/<input\b[^>]*name="displayName"[^>]*>/)?.[0] ?? '';
  assert.ok(/\sdisabled(?:=|(?:\s|>|\/))/.test(inputTag), 'Input must be disabled while saving');
}

// 7. Error state & retry path via Save (even when dirty is false)
{
  const { props } = makeProfileProps({
    state: 'signed-in',
    value: ENGLISH_PROFILE,
    dirty: false,
    error: 'Network timeout while saving preferences.',
  });

  const html = render(
    React.createElement(ProfileView, {
      ...props,
      paths: React.createElement('div', null, 'Exam Path'),
    }),
  );

  assert.equal(html.includes('role="alert"'), true);
  assert.equal(html.includes('aria-live="assertive"'), true);
  assert.equal(html.includes('Network timeout while saving preferences.'), true);
  assert.equal(isButtonDisabled(html, 'Retry save'), false, 'Retry save must be enabled when error occurs and draft is valid');
}

// 8. Guest with active save/dirty keeps Sign in as outline (single active evergreen primary button)
{
  const { props } = makeProfileProps({
    state: 'guest',
    value: ENGLISH_PROFILE,
    dirty: true,
  });

  const html = render(
    React.createElement(ProfileView, {
      ...props,
      paths: React.createElement('div', null, 'Exam Path'),
    }),
  );

  assert.equal(getButtonTag(html, 'Save preferences').includes('buttonPrimary'), true);
  assert.equal(getButtonTag(html, 'Sign in').includes('buttonOutline'), true);
}

// 9. Invalid display names: overlong, whitespace-only, control chars; ZWNJ allowed
{
  const overlong = makeProfileProps({
    state: 'signed-in',
    value: { displayName: LONG_KANNADA_65_GRAPHEMES, language: 'kn' },
    dirty: true,
  });
  const overlongHtml = render(
    React.createElement(ProfileView, {
      ...overlong.props,
      paths: React.createElement('div', null, 'Exam Path'),
    }),
  );
  assert.equal(overlongHtml.includes('aria-invalid="true"'), true);
  assert.equal(overlongHtml.includes('Keep your private display name within 64 characters.'), true);
  assert.equal(isButtonDisabled(overlongHtml, 'Save preferences'), true);

  const spaces = makeProfileProps({
    state: 'signed-in',
    value: { displayName: '   ', language: 'en' },
    dirty: false,
  });
  const spacesHtml = render(
    React.createElement(ProfileView, {
      ...spaces.props,
      paths: React.createElement('div', null, 'Exam Path'),
    }),
  );
  assert.equal(spacesHtml.includes('aria-invalid="true"'), true);
  assert.equal(spacesHtml.includes('Display name cannot be only spaces.'), true);
  assert.equal(isButtonDisabled(spacesHtml, 'Save preferences'), true);

  const ctrl = makeProfileProps({
    state: 'signed-in',
    value: { displayName: 'Asha\u0007Rao', language: 'en' },
    dirty: true,
  });
  const ctrlHtml = render(
    React.createElement(ProfileView, {
      ...ctrl.props,
      paths: React.createElement('div', null, 'Exam Path'),
    }),
  );
  assert.equal(ctrlHtml.includes('aria-invalid="true"'), true);
  assert.equal(ctrlHtml.includes('Remove unsupported control characters'), true);

  const zwnj = makeProfileProps({
    state: 'signed-in',
    value: INDIC_ZWJ_PROFILE,
    dirty: true,
  });
  const zwnjHtml = render(
    React.createElement(ProfileView, {
      ...zwnj.props,
      paths: React.createElement('div', null, 'Exam Path'),
    }),
  );
  assert.equal(zwnjHtml.includes('aria-invalid="true"'), false);
  assert.equal(isButtonDisabled(zwnjHtml, 'Save preferences'), false);
}

// 10. Switching between two supplied profiles leaks zero stale name, language, path, or error
{
  const first = makeProfileProps({
    state: 'signed-in',
    value: KANNADA_PROFILE,
    dirty: true,
    error: 'First profile error',
  });
  const second = makeProfileProps({
    state: 'guest',
    value: ENGLISH_PROFILE,
    dirty: false,
    error: undefined,
  });
  const backToPending = makeProfileProps({
    state: 'pending',
    value: HINDI_PROFILE,
    dirty: true,
    error: 'Second error',
  });

  const firstHtml = render(
    React.createElement(ProfileView, {
      ...first.props,
      paths: React.createElement('div', null, 'First path'),
    }),
  );
  const secondHtml = render(
    React.createElement(ProfileView, {
      ...second.props,
      paths: React.createElement('div', null, 'Second path'),
    }),
  );
  const pendingHtml = render(
    React.createElement(ProfileView, {
      ...backToPending.props,
      paths: React.createElement('div', null, 'Third path'),
    }),
  );

  assert.equal(firstHtml.includes(KANNADA_PROFILE.displayName), true);
  assert.equal(firstHtml.includes('First profile error'), true);
  assert.equal(secondHtml.includes(ENGLISH_PROFILE.displayName), true);
  assert.equal(secondHtml.includes(KANNADA_PROFILE.displayName), false);
  assert.equal(secondHtml.includes('First profile error'), false);
  assert.equal(secondHtml.includes('First path'), false);
  assert.equal(secondHtml.includes('Second path'), true);
  assert.equal(secondHtml.includes('role="alert"'), false);
  assert.equal(pendingHtml.includes(HINDI_PROFILE.displayName), false);
  assert.equal(pendingHtml.includes('Second error'), false);
  assert.equal(pendingHtml.includes('Third path'), false);
  assert.equal(isButtonDisabled(pendingHtml, 'Sign out'), true);
}

// 11. Callback isolation sanity: props are untouched & distinct
{
  const first = makeProfileProps({ state: 'signed-in', value: ENGLISH_PROFILE, dirty: true });
  const second = makeProfileProps({ state: 'guest', value: KANNADA_PROFILE, dirty: false });

  render(
    React.createElement(ProfileView, {
      ...first.props,
      paths: React.createElement('div', null, 'Path A'),
    }),
  );
  render(
    React.createElement(ProfileView, {
      ...second.props,
      paths: React.createElement('div', null, 'Path B'),
    }),
  );

  assert.equal(first.mock.changes.length, 0);
  assert.equal(first.mock.counts.save, 0);
  assert.equal(first.mock.counts.signOut, 0);
  assert.equal(second.mock.changes.length, 0);
  assert.equal(second.mock.counts.signIn, 0);
  assert.equal(second.mock.counts.continue, 0);
}

console.log('render-check: all 11 SSR & accessibility suites passed');
