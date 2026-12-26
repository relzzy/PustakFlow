import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALLOWED_SHARE_PAYLOAD_KEYS,
  FORBIDDEN_SHARE_KEYS,
  MAX_SHARE_EXCERPT_CHARS,
  MAX_SHARE_QUESTION_CHARS,
  assertAllowlistedSharePayload,
  buildSharePayload,
  canIncludeQuote,
  canSubmitShare,
  findDisallowedShareKeys,
  hasForbiddenShareKeys,
  isDestinationWritable,
  isSelectionStale,
  type RoomShareDestination,
  type RoomShareSelectionSnapshot,
} from '../lib/room-share';

const joinedRoom: RoomShareDestination = {
  roomId: 'room-physics-1',
  label: 'Thermodynamics Study Circle',
  eligibilityLabel: 'Verified adult circle',
  eligible: true,
  joined: true,
  accessState: 'joined',
  allowQuotes: true,
};

const selectionA: RoomShareSelectionSnapshot = {
  docId: 'secret-doc-id-42',
  revision: 'rev-7',
  page: 14,
  start: 100,
  end: 165,
  text: 'Heat flows spontaneously from a warmer object to a cooler object.',
};

test('allowlist emits strictly question-only payload by default and strips every forbidden field', () => {
  const poisonedInput = {
    roomId: 'room-physics-1',
    question: 'Why does spontaneous heat flow only go one way?',
    clientSendId: 'cs-101',
    excerpt: 'Must not be sent when includeQuote is omitted',
    // Forbidden fields attempting to hitchhike on the input object:
    docId: 'secret-doc-id-42',
    documentId: 'secret-doc-id-42',
    fileName: 'private-textbook.pdf',
    fileSize: 999999,
    fileHash: 'sha256:deadbeef',
    title: 'My Secret Notes',
    score: 42,
    quizScore: 30,
    mastery: 0.4,
    feedback: 'Struggled with entropy sign',
    assistantHistory: [{ role: 'user', text: 'private chat' }],
    email: 'reader@example.com',
    legalName: 'Private Reader',
    alias: 'KaveriReader',
    revision: 'rev-7',
    page: 14,
  };

  const result = buildSharePayload(poisonedInput);
  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.deepEqual(Object.keys(result.payload).sort(), ['clientSendId', 'question', 'roomId']);
  assert.equal('approvedExcerpt' in result.payload, false);
  assert.equal(assertAllowlistedSharePayload(result.payload), true);
  assert.equal(hasForbiddenShareKeys(result.payload), false);

  // Also check explicit detector catches every single forbidden key.
  for (const key of FORBIDDEN_SHARE_KEYS) {
    const sample: Record<string, unknown> = { ...result.payload, [key]: 'leaked' };
    assert.equal(hasForbiddenShareKeys(sample), true, `Expected ${key} to be rejected`);
    assert.ok(findDisallowedShareKeys(sample).includes(key));
    assert.equal(assertAllowlistedSharePayload(sample), false);
  }
  assert.deepEqual([...ALLOWED_SHARE_PAYLOAD_KEYS], [
    'roomId',
    'parentId',
    'question',
    'approvedExcerpt',
    'clientSendId',
  ]);
});

test('approved short quote requires explicit opt-in, permission, and fresh selection preview', () => {
  // Missing explicit permission
  const noPerm = buildSharePayload({
    roomId: joinedRoom.roomId,
    question: 'Does this mean entropy always rises?',
    clientSendId: 'cs-102',
    includeQuote: true,
    quotePermissionGranted: false,
    currentSelection: selectionA,
    previewSelection: selectionA,
  });
  assert.equal(noPerm.ok, false);
  if (!noPerm.ok) assert.equal(noPerm.code, 'quote_permission_required');

  // Stale selection (e.g. revision or text changed after preview)
  const stale = buildSharePayload({
    roomId: joinedRoom.roomId,
    question: 'Does this mean entropy always rises?',
    clientSendId: 'cs-102',
    includeQuote: true,
    quotePermissionGranted: true,
    currentSelection: { ...selectionA, revision: 'rev-8' },
    previewSelection: selectionA,
  });
  assert.equal(stale.ok, false);
  if (!stale.ok) assert.equal(stale.code, 'stale_selection');

  // Oversized quote
  const tooLong = buildSharePayload({
    roomId: joinedRoom.roomId,
    question: 'What does this mean?',
    clientSendId: 'cs-103',
    includeQuote: true,
    quotePermissionGranted: true,
    excerpt: 'q'.repeat(MAX_SHARE_EXCERPT_CHARS + 1),
  });
  assert.equal(tooLong.ok, false);
  if (!tooLong.ok) assert.equal(tooLong.code, 'quote_too_long');

  // Valid fresh opted-in quote with optional parentId
  const ok = buildSharePayload({
    roomId: joinedRoom.roomId,
    parentId: 'msg-parent-7',
    question: 'Does this mean entropy always rises?',
    clientSendId: 'cs-104',
    includeQuote: true,
    quotePermissionGranted: true,
    previewConfirmed: true,
    currentSelection: selectionA,
    previewSelection: selectionA,
  });
  assert.equal(ok.ok, true);
  if (!ok.ok) return;
  assert.deepEqual(ok.payload, {
    roomId: 'room-physics-1',
    parentId: 'msg-parent-7',
    question: 'Does this mean entropy always rises?',
    approvedExcerpt: selectionA.text,
    clientSendId: 'cs-104',
  });
  assert.equal(assertAllowlistedSharePayload(ok.payload), true);
});

test('destination access, offline state, preview confirmation, and double-submit guards block sending', () => {
  const validPayload = buildSharePayload({
    roomId: joinedRoom.roomId,
    question: 'Can someone clarify this definition?',
    clientSendId: 'cs-200',
  });
  assert.equal(validPayload.ok, true);

  assert.equal(
    canSubmitShare({
      destination: joinedRoom,
      connectionState: 'online',
      submitState: 'idle',
      previewConfirmed: true,
      payloadResult: validPayload,
    }),
    true,
  );
  // Offline blocks send
  assert.equal(
    canSubmitShare({
      destination: joinedRoom,
      connectionState: 'offline',
      submitState: 'idle',
      previewConfirmed: true,
      payloadResult: validPayload,
    }),
    false,
  );
  // Double-submit blocks while submitting or already sent
  for (const state of ['submitting', 'sent'] as const) {
    assert.equal(
      canSubmitShare({
        destination: joinedRoom,
        connectionState: 'online',
        submitState: state,
        previewConfirmed: true,
        payloadResult: validPayload,
      }),
      false,
    );
  }
  // Retry allowed after failed state
  assert.equal(
    canSubmitShare({
      destination: joinedRoom,
      connectionState: 'online',
      submitState: 'failed',
      previewConfirmed: true,
      payloadResult: validPayload,
    }),
    true,
  );
  // Revoked / banned / inaccessible / unjoined destinations block send
  assert.equal(isDestinationWritable(joinedRoom, true), false);
  for (const accessState of ['revoked', 'banned', 'inaccessible', 'invite-required', 'available'] as const) {
    assert.equal(isDestinationWritable({ ...joinedRoom, accessState }), false);
  }
  assert.equal(canIncludeQuote({ ...joinedRoom, allowQuotes: false }), false);
  // Question bounds
  const tooLongQ = buildSharePayload({
    roomId: joinedRoom.roomId,
    question: 'x'.repeat(MAX_SHARE_QUESTION_CHARS + 1),
    clientSendId: 'cs-201',
  });
  assert.equal(tooLongQ.ok, false);
  if (!tooLongQ.ok) assert.equal(tooLongQ.code, 'question_too_long');
  // Unconfirmed preview blocks buildSharePayload
  const unconfirmed = buildSharePayload({
    roomId: joinedRoom.roomId,
    question: 'Valid question',
    clientSendId: 'cs-202',
    previewConfirmed: false,
  });
  assert.equal(unconfirmed.ok, false);
  if (!unconfirmed.ok) assert.equal(unconfirmed.code, 'preview_required');
  // Selection stale helper handles missing snapshot safely
  assert.equal(isSelectionStale({ includeQuote: true, currentSelection: selectionA, previewSelection: null }), true);
  assert.equal(isSelectionStale({ includeQuote: false, currentSelection: selectionA, previewSelection: null }), false);
});

test('static checks: zero network/storage/Supabase calls, zero unsafe DOM sinks, and Paper & Night CSS tokens', () => {
  const files = [
    path.join(process.cwd(), 'components/room-share/room-share.tsx'),
    path.join(process.cwd(), 'components/room-share/index.ts'),
    path.join(process.cwd(), 'lib/room-share/types.ts'),
    path.join(process.cwd(), 'lib/room-share/allowlist.ts'),
    path.join(process.cwd(), 'lib/room-share/index.ts'),
  ];
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(/\bfetch\s*\(/.test(src), false, `Unexpected fetch in ${file}`);
    assert.equal(/\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/.test(src), false, `Unexpected storage in ${file}`);
    assert.equal(src.includes('dangerouslySetInnerHTML'), false, `Unexpected HTML sink in ${file}`);
    assert.equal(/supabase/i.test(src), false, `Unexpected Supabase import in ${file}`);
  }

  const css = fs.readFileSync(path.join(process.cwd(), 'components/room-share/room-share.module.css'), 'utf8');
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
