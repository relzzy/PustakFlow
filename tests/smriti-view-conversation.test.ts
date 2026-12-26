import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SMRITI_ERROR_CODES,
  SMRITI_MAX_QUESTION_CHARS,
  SMRITI_MAX_TOTAL_TURN_CHARS,
  SMRITI_MAX_TURNS,
} from '../lib/smriti-contract/index';
import {
  buildIncludedTurns,
  canAcceptTranscript,
  canRunComparison,
  canSelectTurn,
  canSubmitFollowUp,
  isComparisonStale,
  isScopeContextStale,
  resolveCapabilities,
  resolveConversationError,
  scopesMatch,
  truncateSnippet,
  validVerifiedCitations,
  validateDraftQuestion,
  verifiedCitationToView,
} from '../lib/smriti-view/conversation-guards';
import {
  SMRITI_CONVERSATION_COPY,
  getSmritiConversationCopy,
} from '../lib/smriti-view/conversation-copy';
import {
  DEFAULT_SMRITI_CAPABILITIES,
  type SmritiComparisonPreview,
  type SmritiConversationTurn,
} from '../lib/smriti-view/conversation-types';
import type { SmritiScope } from '../lib/smriti-view/types';

const scopeA: SmritiScope = {
  docId: 'doc-1',
  label: 'Chapter 3 · Heat',
  excerpt: 'Heat flows spontaneously from a warmer object to a cooler object.',
  revision: 'rev-2',
  page: 12,
  start: 0,
  end: 65,
};

const scopeB: SmritiScope = {
  docId: 'doc-2',
  label: 'Chapter 4 · Entropy',
  excerpt: 'In an isolated system, total entropy never decreases over time.',
  revision: 'rev-1',
  page: 34,
  start: 10,
  end: 73,
};

function makeTurn(overrides: Partial<SmritiConversationTurn> = {}): SmritiConversationTurn {
  return {
    id: 'turn-1',
    role: 'user',
    text: 'Why does heat flow that direction?',
    language: 'en',
    docId: 'doc-1',
    revision: 'rev-2',
    ...overrides,
  };
}

test('capabilities default to false until host enables corresponding actions', () => {
  const defaults = resolveCapabilities();
  assert.deepEqual(defaults, DEFAULT_SMRITI_CAPABILITIES);
  assert.equal(defaults.followUp, false);
  assert.equal(defaults.voiceInput, false);
  assert.equal(defaults.voicePlayback, false);
  assert.equal(defaults.bilingualTerms, false);
  assert.equal(defaults.comparison, false);

  const partial = resolveCapabilities({ followUp: true, bilingualTerms: true });
  assert.equal(partial.followUp, true);
  assert.equal(partial.bilingualTerms, true);
  assert.equal(partial.voiceInput, false);
  assert.equal(partial.comparison, false);
});

test('all UI languages supply complete copy and CHE-26 error strings', () => {
  const baseKeys = Object.keys(SMRITI_CONVERSATION_COPY.en).sort();
  for (const lang of ['en', 'kn', 'hi'] as const) {
    const copy = getSmritiConversationCopy(lang);
    assert.deepEqual(Object.keys(copy).sort(), baseKeys);
    for (const code of SMRITI_ERROR_CODES) {
      assert.ok(copy.errors[code] && copy.errors[code].trim().length > 0, `Missing ${lang} copy for ${code}`);
    }
    assert.ok(copy.privateNote.includes('Ask my room'));
  }
});

test('turn inclusion enforces CHE-26 turn count and total character bounds', () => {
  const turns: SmritiConversationTurn[] = Array.from({ length: SMRITI_MAX_TURNS + 2 }, (_, idx) =>
    makeTurn({
      id: `t-${idx}`,
      role: idx % 2 === 0 ? 'user' : 'assistant',
      text: `Turn ${idx}: ` + 'x'.repeat(590),
    }),
  );

  const allIds = turns.map((t) => t.id);
  const bounded = buildIncludedTurns(turns, allIds);
  assert.equal(bounded.includedTurns.length, SMRITI_MAX_TURNS);
  assert.ok(bounded.totalChars <= SMRITI_MAX_TOTAL_TURN_CHARS);
  assert.equal(canSelectTurn(turns, bounded.includedTurnIds, turns[SMRITI_MAX_TURNS].id), false);
  // Already-checked turn remains toggleable so the reader can uncheck it.
  assert.equal(canSelectTurn(turns, bounded.includedTurnIds, bounded.includedTurnIds[0]), true);
});

test('canSubmitFollowUp enforces capability flag, cloud opt-out, confirmation, pending, and bounds', () => {
  const enabled = resolveCapabilities({ followUp: true });
  assert.equal(
    canSubmitFollowUp({
      question: 'What causes heat flow?',
      activeScope: scopeA,
      pending: false,
      capabilities: enabled,
      cloudDeclined: false,
    }),
    true,
  );
  // Disabled capability
  assert.equal(
    canSubmitFollowUp({
      question: 'What causes heat flow?',
      activeScope: scopeA,
      pending: false,
      capabilities: resolveCapabilities(),
      cloudDeclined: false,
    }),
    false,
  );
  // Cloud declined
  assert.equal(
    canSubmitFollowUp({
      question: 'What causes heat flow?',
      activeScope: scopeA,
      pending: false,
      capabilities: enabled,
      cloudDeclined: true,
    }),
    false,
  );
  // No confirmed context
  assert.equal(
    canSubmitFollowUp({
      question: 'What causes heat flow?',
      activeScope: null,
      pending: false,
      capabilities: enabled,
      cloudDeclined: false,
    }),
    false,
  );
  // Pending request
  assert.equal(
    canSubmitFollowUp({
      question: 'What causes heat flow?',
      activeScope: scopeA,
      pending: true,
      capabilities: enabled,
      cloudDeclined: false,
    }),
    false,
  );
  // Blank or oversized draft
  assert.equal(validateDraftQuestion('   ').ok, false);
  assert.equal(validateDraftQuestion('a'.repeat(SMRITI_MAX_QUESTION_CHARS + 1)).tooLong, true);
});

test('stale context detection flags changed docId or revision across prior turns', () => {
  const turns = [makeTurn({ docId: 'doc-1', revision: 'rev-1' })];
  assert.equal(isScopeContextStale(scopeA, turns), true);
  assert.equal(isScopeContextStale({ ...scopeA, revision: 'rev-1' }, turns), false);
  assert.equal(isScopeContextStale({ ...scopeA, docId: 'doc-9', revision: 'rev-1' }, turns), true);
  assert.equal(isScopeContextStale(null, turns), false);
});

test('two-passage comparison detects stale state when either passage changes', () => {
  const caps = resolveCapabilities({ comparison: true });
  const fresh: SmritiComparisonPreview = {
    primary: scopeA,
    secondary: scopeB,
    confirmed: true,
    resultPrimary: scopeA,
    resultSecondary: scopeB,
  };
  assert.equal(isComparisonStale(fresh), false);
  assert.equal(canRunComparison({ comparison: fresh, capabilities: caps, cloudDeclined: false }), true);

  const unconfirmed: SmritiComparisonPreview = { ...fresh, confirmed: false };
  assert.equal(isComparisonStale(unconfirmed), true);
  assert.equal(canRunComparison({ comparison: unconfirmed, capabilities: caps, cloudDeclined: false }), false);

  const changedA: SmritiComparisonPreview = {
    ...fresh,
    primary: { ...scopeA, revision: 'rev-3' },
  };
  assert.equal(isComparisonStale(changedA), true);
  assert.equal(canRunComparison({ comparison: changedA, capabilities: caps, cloudDeclined: false }), false);

  const changedB: SmritiComparisonPreview = {
    ...fresh,
    secondary: { ...scopeB, excerpt: 'Updated entropy definition.' },
  };
  assert.equal(isComparisonStale(changedB), true);
  assert.equal(canRunComparison({ comparison: changedB, capabilities: caps, cloudDeclined: false }), false);

  assert.equal(scopesMatch(scopeA, { ...scopeA }), true);
  assert.equal(scopesMatch(scopeA, scopeB), false);
});

test('transcript review prevents accepting empty or non-review voice states', () => {
  assert.equal(canAcceptTranscript({ status: 'idle', transcript: 'Hello' }), false);
  assert.equal(canAcceptTranscript({ status: 'recording', transcript: 'Hello' }), false);
  assert.equal(canAcceptTranscript({ status: 'denied', errorMessage: 'Denied' }), false);
  assert.equal(canAcceptTranscript({ status: 'review', transcript: '   ' }), false);
  assert.equal(canAcceptTranscript({ status: 'review', transcript: 'Why does entropy rise?' }), true);
});

test('resolveConversationError respects CHE-26 retryability for quota, abort, timeout, and disabled states', () => {
  const quota = resolveConversationError({ code: 'quota_exceeded', message: 'raw', retryable: true }, 'en');
  assert.equal(quota?.retryable, false);

  const aborted = resolveConversationError({ code: 'aborted', message: 'raw' }, 'en');
  assert.equal(aborted?.retryable, false);

  const disabled = resolveConversationError({ code: 'feature_disabled', message: 'raw' }, 'kn');
  assert.equal(disabled?.retryable, false);
  assert.equal(disabled?.message, SMRITI_CONVERSATION_COPY.kn.errors.feature_disabled);

  const timeout = resolveConversationError({ code: 'upstream_timeout', message: 'raw' }, 'hi');
  assert.equal(timeout?.retryable, true);
  assert.equal(timeout?.message, SMRITI_CONVERSATION_COPY.hi.errors.upstream_timeout);
});

test('verified citations filter malformed offsets and map to view citations cleanly', () => {
  const valid = validVerifiedCitations([
    { quote: 'Heat flows', partIndex: 0, start: 0, end: 10, revision: 'rev-2', page: 12 },
    { quote: 'Bad len', partIndex: 0, start: 0, end: 3, revision: 'rev-2' },
    { quote: 'No rev', partIndex: 0, start: 0, end: 6, revision: '   ' },
  ]);
  assert.equal(valid.length, 1);
  assert.deepEqual(verifiedCitationToView(valid[0]), {
    blockId: 'part-0',
    quote: 'Heat flows',
    start: 0,
    end: 10,
    page: 12,
  });
  assert.equal(truncateSnippet('one   two   three   four', 10).endsWith('…'), true);
});

test('static checks: zero network/storage calls, zero unsafe DOM APIs, Paper & Night tokens, and CHE-20 exports intact', () => {
  const files = [
    path.join(process.cwd(), 'components/smriti/smriti-conversation.tsx'),
    path.join(process.cwd(), 'components/smriti/index.ts'),
    path.join(process.cwd(), 'lib/smriti-view/conversation-types.ts'),
    path.join(process.cwd(), 'lib/smriti-view/conversation-copy.ts'),
    path.join(process.cwd(), 'lib/smriti-view/conversation-guards.ts'),
  ];
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(/\bfetch\s*\(/.test(src), false, `Unexpected fetch in ${file}`);
    assert.equal(/\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/.test(src), false, `Unexpected storage in ${file}`);
    assert.equal(src.includes('dangerouslySetInnerHTML'), false, `Unexpected HTML sink in ${file}`);
    assert.equal(/supabase/i.test(src), false, `Unexpected Supabase import in ${file}`);
  }

  const indexSrc = fs.readFileSync(path.join(process.cwd(), 'components/smriti/index.ts'), 'utf8');
  for (const expected of ['GuidedSmriti', 'SmritiConversation', 'canSaveReview', 'isResultFresh', 'needsExpansionPreview']) {
    assert.ok(indexSrc.includes(expected), `Missing export ${expected} from components/smriti/index.ts`);
  }

  const css = fs.readFileSync(path.join(process.cwd(), 'components/smriti/smriti-conversation.module.css'), 'utf8');
  assert.match(css, /var\(--sheet\)/);
  assert.match(css, /var\(--canvas\)/);
  assert.match(css, /var\(--primary\)/);
  assert.match(css, /var\(--clay\)/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /min-height:\s*2\.75rem/);
  assert.match(css, /font-size:\s*1rem/);
  assert.match(css, /focus-visible/);
});
