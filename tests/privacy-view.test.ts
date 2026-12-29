import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  getEffectivePrivacyCapabilities,
  getOperationError,
  getOperationResult,
  isAnyOperationBusy,
  isOperationBusy,
  MAX_MEMORY_VALUE_CODE_UNITS,
  MAX_MEMORY_VALUE_GRAPHEMES,
  validateMemoryValue,
} from '../components/privacy-view/privacy-model';

const repoRoot = process.cwd();
const loaderUrl = path.join(repoRoot, 'tests/fixtures/profile-view/css-module-loader.mjs');

function runSsr(script: string): string {
  return execFileSync(
    process.execPath,
    ['--import', 'tsx', '--import', loaderUrl, '--input-type=module', '-e', script],
    {
      cwd: repoRoot,
      encoding: 'utf8',
    },
  );
}

test('validateMemoryValue accepts English/Indic/ZWNJ and rejects invalid inputs', () => {
  const okEn = validateMemoryValue('  Prefers step-by-step physics examples.  ');
  assert.equal(okEn.ok, true);
  if (okEn.ok) assert.equal(okEn.value, 'Prefers step-by-step physics examples.');

  const okIndic = validateMemoryValue('ಕನ್ನಡ\u200cಸಾಹಿತ್ಯ ಮತ್ತು हिन्दी कविता');
  assert.equal(okIndic.ok, true);

  const empty = validateMemoryValue('');
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.code, 'empty');

  const spaces = validateMemoryValue('   \u00A0  ');
  assert.equal(spaces.ok, false);
  if (!spaces.ok) assert.equal(spaces.code, 'whitespace');

  const bidi = validateMemoryValue('Safe\u202EText');
  assert.equal(bidi.ok, false);
  if (!bidi.ok) assert.equal(bidi.code, 'control-chars');

  const overlong = validateMemoryValue('ಕ'.repeat(MAX_MEMORY_VALUE_GRAPHEMES + 1));
  assert.equal(overlong.ok, false);
  if (!overlong.ok) assert.equal(overlong.code, 'too-long');

  const flood = validateMemoryValue('a' + '\u0301'.repeat(MAX_MEMORY_VALUE_CODE_UNITS + 5));
  assert.equal(flood.ok, false);
  if (!flood.ok) assert.equal(flood.code, 'too-long');
});

test('getEffectivePrivacyCapabilities hides unsupported, missing-callback, pending, and guest-cloud actions', () => {
  const allFalse = {
    hasOnChangePreferences: true,
    hasOnEditMemory: true,
    hasOnSetMemoryPaused: true,
    hasOnForgetMemory: true,
    hasOnClearAllMemory: true,
    hasOnExportLocal: true,
    hasOnEraseLocal: true,
    hasOnRequestAccountDeletion: true,
  };

  const pending = getEffectivePrivacyCapabilities({
    state: 'pending',
    capabilities: {
      interfaceLanguage: true,
      memory: true,
      localExport: true,
      localErase: true,
      accountDeletion: true,
    },
    ...allFalse,
  });
  assert.equal(pending.hasAnyControl, false);
  assert.equal(pending.memory, false);
  assert.equal(pending.accountDeletion, false);

  const guestCloud = getEffectivePrivacyCapabilities({
    state: 'guest',
    capabilities: {
      optInProgressSync: true,
      accountDeletion: true,
      localExport: true,
      localErase: true,
    },
    ...allFalse,
  });
  assert.equal(guestCloud.optInProgressSync, false);
  assert.equal(guestCloud.accountDeletion, false);
  assert.equal(guestCloud.localExport, true);
  assert.equal(guestCloud.localErase, true);

  const missingCallbacks = getEffectivePrivacyCapabilities({
    state: 'signed-in',
    capabilities: {
      interfaceLanguage: true,
      memory: true,
      memoryEdit: true,
      memoryForget: true,
      localExport: true,
      accountDeletion: true,
    },
    hasOnChangePreferences: false,
    hasOnEditMemory: false,
    hasOnSetMemoryPaused: false,
    hasOnForgetMemory: false,
    hasOnClearAllMemory: false,
    hasOnExportLocal: false,
    hasOnEraseLocal: false,
    hasOnRequestAccountDeletion: false,
  });
  assert.equal(missingCallbacks.interfaceLanguage, false);
  assert.equal(missingCallbacks.memory, true);
  assert.equal(missingCallbacks.memoryEdit, false);
  assert.equal(missingCallbacks.memoryForget, false);
  assert.equal(missingCallbacks.localExport, false);
  assert.equal(missingCallbacks.accountDeletion, false);
  assert.equal(missingCallbacks.hasDataSection, false);
});

test('busy, error, and result helpers isolate per-operation and per-item states', () => {
  const busy = { memoryEdit: true, memoryItemId: 'm1', localErase: false };
  assert.equal(isOperationBusy(busy, 'memoryEdit', 'm1'), true);
  assert.equal(isOperationBusy(busy, 'memoryEdit', 'm2'), false);
  assert.equal(isOperationBusy(busy, 'localErase'), false);
  assert.equal(isAnyOperationBusy(busy), true);
  assert.equal(isAnyOperationBusy({}), false);

  const err = {
    message: 'Could not delete item',
    operation: 'memoryForget' as const,
    memoryItemId: 'm1',
    partial: true,
  };
  assert.equal(getOperationError(err, 'memoryForget', 'm1')?.message, 'Could not delete item');
  assert.equal(getOperationError(err, 'memoryForget', 'm2'), undefined);
  assert.equal(getOperationError(err, 'localErase'), undefined);

  const result = {
    operation: 'accountDeletion' as const,
    status: 'pending-host' as const,
    message: 'Waiting for server confirmation.',
  };
  assert.equal(getOperationResult(result, 'accountDeletion')?.status, 'pending-host');
  assert.equal(getOperationResult(result, 'localErase'), undefined);
});

test('privacy-view files stay Supabase-free, storage-free, and theme-token compliant', () => {
  const files = [
    'components/privacy-view/index.ts',
    'components/privacy-view/privacy-model.ts',
    'components/privacy-view/privacy-view.tsx',
  ];

  for (const rel of files) {
    const source = readFileSync(path.join(repoRoot, rel), 'utf8');
    assert.doesNotMatch(source, /supabase/i, `${rel} must not reference Supabase`);
    assert.doesNotMatch(
      source,
      /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/i,
      `${rel} must not access browser storage directly`,
    );
  }

  const componentSource = readFileSync(
    path.join(repoRoot, 'components/privacy-view/privacy-view.tsx'),
    'utf8',
  );
  assert.match(componentSource, /^'use client';/);
  assert.match(componentSource, /<PrivacyViewInner key=\{props\.scopeKey\}/);

  const cssSource = readFileSync(
    path.join(repoRoot, 'components/privacy-view/privacy-view.module.css'),
    'utf8',
  );
  assert.match(cssSource, /var\(--sheet\)/);
  assert.match(cssSource, /var\(--primary\)/);
  assert.match(cssSource, /var\(--clay\)/);
  assert.match(cssSource, /var\(--ink\)/);
  assert.match(cssSource, /var\(--muted\)/);
  assert.match(cssSource, /font-size:\s*1rem/);
  assert.match(cssSource, /overflow-wrap:\s*anywhere/);
  assert.match(cssSource, /prefers-reduced-motion:\s*reduce/);
});

test('PrivacyView SSR covers capability hiding, pending, guest/signed-in, offline, reauth, busy, errors, confirmations, scopeKey, and zero nested interactives', () => {
  const output = runSsr(`
    import assert from 'node:assert/strict';
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import { PrivacyView } from './components/privacy-view/index.ts';

    const noop = () => {};

    function getButtonTag(html, labelText) {
      const buttons = html.match(/<button\\b[^>]*>[\\s\\S]*?<\\/button>/g) ?? [];
      const found = buttons.find((b) => b.includes(labelText));
      assert.ok(found, 'Expected button containing "' + labelText + '"');
      return found;
    }

    function isDisabled(html, labelText) {
      const openTag = getButtonTag(html, labelText).match(/^<button\\b[^>]*>/)?.[0] ?? '';
      return /\\sdisabled(?:=|\\s|>)/.test(openTag);
    }

    function assertNoNestedInteractive(html, label) {
      // No button inside button, button inside label, or anchor inside button
      assert.equal(/<button\\b[^>]*>(?:(?!<\\/button>)[\\s\\S])*<button\\b/.test(html), false, label + ': nested button');
      assert.equal(/<label\\b[^>]*>(?:(?!<\\/label>)[\\s\\S])*<button\\b/.test(html), false, label + ': button inside label');
      assert.equal(/<button\\b[^>]*>(?:(?!<\\/button>)[\\s\\S])*<a\\b/.test(html), false, label + ': link inside button');
    }

    // 1. Pending hides all memory items, preferences, errors, confirmations, and results
    const pendingHtml = renderToStaticMarkup(React.createElement(PrivacyView, {
      state: 'pending',
      scopeKey: 'pending',
      capabilities: {
        interfaceLanguage: true,
        memory: true,
        memoryEdit: true,
        memoryForget: true,
        localExport: true,
        localErase: true,
        accountDeletion: true,
      },
      memoryItems: [{ id: 'secret-1', label: 'SECRET LABEL', value: 'SECRET MEMORY' }],
      error: { message: 'SECRET ERROR', operation: 'accountDeletion' },
      lastResult: { operation: 'localErase', status: 'confirmed', message: 'SECRET RESULT' },
      confirmation: { kind: 'account-deletion', stage: 2, acknowledged: true },
      onChangePreferences: noop,
      onEditMemory: noop,
      onForgetMemory: noop,
      onExportLocal: noop,
      onEraseLocal: noop,
      onRequestAccountDeletion: noop,
    }));
    assert.equal(pendingHtml.includes('data-privacy-state="pending"'), true);
    assert.equal(pendingHtml.includes('SECRET MEMORY'), false);
    assert.equal(pendingHtml.includes('SECRET LABEL'), false);
    assert.equal(pendingHtml.includes('SECRET ERROR'), false);
    assert.equal(pendingHtml.includes('SECRET RESULT'), false);
    assert.equal(pendingHtml.includes('Delete my account'), false);
    assert.equal(pendingHtml.includes('Remove from this device'), false);
    assertNoNestedInteractive(pendingHtml, 'pending');

    // 2. Capability hiding: unavailable operations are completely absent from output
    const minimalHtml = renderToStaticMarkup(React.createElement(PrivacyView, {
      state: 'signed-in',
      scopeKey: 'user-min',
      capabilities: {
        localExport: true,
      },
      onExportLocal: noop,
    }));
    assert.equal(minimalHtml.includes('Export local data'), true);
    assert.equal(minimalHtml.includes('Interface language'), false);
    assert.equal(minimalHtml.includes('Explanation language'), false);
    assert.equal(minimalHtml.includes('Explanation depth'), false);
    assert.equal(minimalHtml.includes('Study goals'), false);
    assert.equal(minimalHtml.includes('Temporary reading'), false);
    assert.equal(minimalHtml.includes('Clear on sign-out'), false);
    assert.equal(minimalHtml.includes('Opt-in progress sync'), false);
    assert.equal(minimalHtml.includes('What Smriti remembers'), false);
    assert.equal(minimalHtml.includes('Remove from this device'), false);
    assert.equal(minimalHtml.includes('Delete my account'), false);
    assertNoNestedInteractive(minimalHtml, 'minimal');

    // 3. Guest hides cloud-only actions (accountDeletion, optInProgressSync) even if capability flag is true
    const guestHtml = renderToStaticMarkup(React.createElement(PrivacyView, {
      state: 'guest',
      scopeKey: 'guest',
      capabilities: {
        optInProgressSync: true,
        accountDeletion: true,
        localExport: true,
        localErase: true,
        temporaryReading: true,
      },
      onChangePreferences: noop,
      onExportLocal: noop,
      onEraseLocal: noop,
      onRequestAccountDeletion: noop,
    }));
    assert.equal(guestHtml.includes('Temporary reading'), true);
    assert.equal(guestHtml.includes('Export local data'), true);
    assert.equal(guestHtml.includes('Remove from this device'), true);
    assert.equal(guestHtml.includes('Delete my account'), false);
    assert.equal(guestHtml.includes('Opt-in progress sync'), false);
    assertNoNestedInteractive(guestHtml, 'guest');

    // 4. Full signed-in view renders all capabilities, Indic labels, sync boundaries, and memory actions
    const fullHtml = renderToStaticMarkup(React.createElement(PrivacyView, {
      state: 'signed-in',
      scopeKey: 'user-a',
      capabilities: {
        interfaceLanguage: true,
        explanationLanguage: true,
        level: true,
        goals: true,
        temporaryReading: true,
        clearOnSignOut: true,
        optInProgressSync: true,
        memory: true,
        memoryEdit: true,
        memoryPause: true,
        memoryForget: true,
        memoryClearAll: true,
        localExport: true,
        localErase: true,
        accountDeletion: true,
      },
      preferences: {
        interfaceLanguage: 'kn',
        explanationLanguage: 'hi',
        level: 'standard',
        goals: ['Read 2 chapters', 'ಕನ್ನಡ ಕಾವ್ಯ'],
        temporaryReading: true,
        clearOnSignOut: false,
        optInProgressSync: false,
      },
      memoryItems: [
        { id: 'm1', label: 'Preferred analogy', value: 'ಪರಮಾಣುಗಳ ಉದಾಹರಣೆ', updatedAt: 'Dec 20', editable: true },
        { id: 'm2', label: 'Fixed note', value: 'Read-only context', editable: false },
      ],
      memoryPaused: false,
      onChangePreferences: noop,
      onEditMemory: noop,
      onSetMemoryPaused: noop,
      onForgetMemory: noop,
      onClearAllMemory: noop,
      onExportLocal: noop,
      onEraseLocal: noop,
      onRequestAccountDeletion: noop,
    }));
    assert.equal(fullHtml.includes('Interface language'), false);
    assert.equal(fullHtml.includes('Explanation language'), true);
    assert.equal(fullHtml.includes('Explanation depth'), true);
    assert.equal(fullHtml.includes('Study goals'), true);
    assert.equal(fullHtml.includes('ಕನ್ನಡ ಕಾವ್ಯ'), true);
    assert.equal(fullHtml.includes('Syncs when on:'), true);
    assert.equal(fullHtml.includes('Stays device-local:'), true);
    assert.equal(fullHtml.includes('What Smriti remembers'), true);
    assert.equal(fullHtml.includes('ಪರಮಾಣುಗಳ ಉದಾಹರಣೆ'), true);
    assert.equal(fullHtml.includes('Pause memory'), true);
    assert.equal(fullHtml.includes('Clear all memory'), true);
    assert.equal(fullHtml.includes('This device only'), true);
    assert.equal(fullHtml.includes('Cloud account'), true);
    assert.equal(fullHtml.includes('not deleted until the server confirms'), true);
    assert.equal(fullHtml.includes('lang="kn"'), true);
    assert.equal(fullHtml.includes('lang="hi"'), true);
    // m2 has editable: false, so only one Edit button should exist
    const editButtons = (fullHtml.match(/<button\\b[^>]*>[\\s\\S]*?Edit[\\s\\S]*?<\\/button>/g) ?? []);
    assert.equal(editButtons.length, 1, 'Non-editable memory item must not render Edit button');
    assertNoNestedInteractive(fullHtml, 'full');

    // 5. Offline disables cloud actions while keeping local actions available
    const offlineHtml = renderToStaticMarkup(React.createElement(PrivacyView, {
      state: 'signed-in',
      scopeKey: 'user-a',
      offline: true,
      memoryScope: 'local',
      capabilities: {
        optInProgressSync: true,
        localExport: true,
        localErase: true,
        accountDeletion: true,
        memory: true,
        memoryPause: true,
      },
      onChangePreferences: noop,
      onExportLocal: noop,
      onEraseLocal: noop,
      onRequestAccountDeletion: noop,
      onSetMemoryPaused: noop,
    }));
    assert.equal(offlineHtml.includes('You are offline'), true);
    assert.equal(isDisabled(offlineHtml, 'Export local data'), false);
    assert.equal(isDisabled(offlineHtml, 'Remove from this device'), false);
    assert.equal(isDisabled(offlineHtml, 'Pause memory'), false);
    assert.equal(isDisabled(offlineHtml, 'Delete my account'), true);
    // Progress sync switch must be disabled while offline
    const syncSwitch = offlineHtml.match(/<button\\b[^>]*role="switch"[^>]*>/)?.[0] ?? '';
    assert.ok(/\\sdisabled(?:=|\\s|>)/.test(syncSwitch), 'Progress sync switch must be disabled offline');
    assertNoNestedInteractive(offlineHtml, 'offline');

    // 6. Re-authentication required prompts re-auth and disables account deletion
    const reauthHtml = renderToStaticMarkup(React.createElement(PrivacyView, {
      state: 'signed-in',
      scopeKey: 'user-a',
      reauthRequired: true,
      capabilities: { accountDeletion: true },
      onRequestAccountDeletion: noop,
      onReauthenticate: noop,
    }));
    assert.equal(reauthHtml.includes('Re-authentication required'), true);
    assert.equal(isDisabled(reauthHtml, 'Re-authenticate'), false);
    assert.equal(isDisabled(reauthHtml, 'Delete my account'), true);
    assertNoNestedInteractive(reauthHtml, 'reauth');

    // 7. Destructive two-step confirmations & inline forget confirmation
    const forgetHtml = renderToStaticMarkup(React.createElement(PrivacyView, {
      state: 'signed-in',
      scopeKey: 'user-a',
      capabilities: { memory: true, memoryForget: true },
      memoryItems: [{ id: 'm1', label: 'Optics note', value: 'Lens formula' }],
      confirmation: { kind: 'forget-memory', itemId: 'm1', stage: 1 },
      onForgetMemory: noop,
    }));
    assert.equal(forgetHtml.includes('Confirm forget'), true);
    assert.equal(forgetHtml.includes('Cancel'), true);
    assertNoNestedInteractive(forgetHtml, 'forget-confirm');

    const localEraseUnackedHtml = renderToStaticMarkup(React.createElement(PrivacyView, {
      state: 'signed-in',
      scopeKey: 'user-a',
      capabilities: { localErase: true, localExport: true },
      confirmation: { kind: 'local-erase', stage: 2, acknowledged: false },
      onEraseLocal: noop,
      onExportLocal: noop,
    }));
    assert.equal(localEraseUnackedHtml.includes('Step 2 of 2'), true);
    assert.equal(localEraseUnackedHtml.includes('does not delete my cloud account'), true);
    assert.equal(isDisabled(localEraseUnackedHtml, 'Confirm remove from this device'), true);
    assertNoNestedInteractive(localEraseUnackedHtml, 'local-erase-unacked');

    const acctUnackedHtml = renderToStaticMarkup(React.createElement(PrivacyView, {
      state: 'signed-in',
      scopeKey: 'user-a',
      capabilities: { accountDeletion: true },
      confirmation: { kind: 'account-deletion', stage: 2, acknowledged: false },
      onRequestAccountDeletion: noop,
    }));
    assert.equal(acctUnackedHtml.includes('Step 2 of 2'), true);
    assert.equal(isDisabled(acctUnackedHtml, 'Request account deletion'), true);

    const acctBusyHtml = renderToStaticMarkup(React.createElement(PrivacyView, {
      state: 'signed-in',
      scopeKey: 'user-a',
      busy: { accountDeletion: true },
      capabilities: { accountDeletion: true },
      confirmation: { kind: 'account-deletion', stage: 2, acknowledged: true },
      onRequestAccountDeletion: noop,
    }));
    assert.equal(isDisabled(acctBusyHtml, 'Requesting deletion…'), true);
    assert.equal(isDisabled(acctBusyHtml, 'Cancel'), true);
    assert.equal(acctBusyHtml.includes('aria-busy="true"'), true);

    // 8. Truthful lastResult: pending-host MUST NOT claim deletion succeeded
    const pendingDeleteResult = renderToStaticMarkup(React.createElement(PrivacyView, {
      state: 'signed-in',
      scopeKey: 'user-a',
      capabilities: { accountDeletion: true },
      lastResult: {
        operation: 'accountDeletion',
        status: 'pending-host',
        message: 'Deletion requested — not deleted yet until confirmed.',
      },
      onRequestAccountDeletion: noop,
    }));
    assert.equal(pendingDeleteResult.includes('Waiting for confirmation'), true);
    assert.equal(pendingDeleteResult.includes('not deleted yet'), true);
    assert.equal(pendingDeleteResult.includes('resultTitle">Confirmed'), false);

    // 9. Partial failure alert with retry button
    const partialErrorHtml = renderToStaticMarkup(React.createElement(PrivacyView, {
      state: 'signed-in',
      scopeKey: 'user-a',
      capabilities: { memory: true, memoryClearAll: true },
      memoryItems: [{ id: 'm1', label: 'Remaining item', value: 'Still here' }],
      error: {
        operation: 'memoryClearAll',
        partial: true,
        message: '2 of 3 items were forgotten; 1 item remains.',
        details: 'Network interrupted before the final item could be cleared.',
      },
      onClearAllMemory: noop,
      onRetry: noop,
      onDismissError: noop,
    }));
    assert.equal(partialErrorHtml.includes('role="alert"'), true);
    assert.equal(partialErrorHtml.includes('Partial failure'), true);
    assert.equal(partialErrorHtml.includes('Remaining item'), true);
    assert.equal(partialErrorHtml.includes('Retry'), true);
    assert.equal(partialErrorHtml.includes('Dismiss'), true);
    assertNoNestedInteractive(partialErrorHtml, 'partial-error');

    // 10. Switching scopeKey (A -> pending -> B) leaks zero data
    const userA = renderToStaticMarkup(React.createElement(PrivacyView, {
      state: 'signed-in',
      scopeKey: 'user-a',
      capabilities: { memory: true },
      memoryItems: [{ id: 'a1', label: 'Alpha', value: 'User A secret' }],
    }));
    const midPending = renderToStaticMarkup(React.createElement(PrivacyView, {
      state: 'pending',
      scopeKey: 'pending',
      capabilities: { memory: true },
      memoryItems: [{ id: 'a1', label: 'Alpha', value: 'User A secret' }],
    }));
    const userB = renderToStaticMarkup(React.createElement(PrivacyView, {
      state: 'signed-in',
      scopeKey: 'user-b',
      capabilities: { memory: true },
      memoryItems: [{ id: 'b1', label: 'Beta', value: 'User B context' }],
    }));
    assert.equal(userA.includes('data-privacy-scope="user-a"'), true);
    assert.equal(userA.includes('User A secret'), true);
    assert.equal(midPending.includes('User A secret'), false);
    assert.equal(userB.includes('data-privacy-scope="user-b"'), true);
    assert.equal(userB.includes('User B context'), true);
    assert.equal(userB.includes('User A secret'), false);

    console.log('privacy-view-ssr: all 10 suites passed');
  `);

  assert.match(output, /privacy-view-ssr: all 10 suites passed/);
});
