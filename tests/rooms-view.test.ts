import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  calculateUnreadCount,
  canPostInRoom,
  computeSlowModeRemainingSeconds,
  detectContactSharingWarning,
  formatReplyPreviewText,
  formatSlowModeDuration,
  getLatestReadableCursor,
  lookupReplyTarget,
  normalizeInviteCode,
  sanitizeDisplayAlias,
  sortAndDeduplicateMessages,
  validateAlias,
  validateMessageBody,
} from '../lib/rooms-view';
import type {
  RoomMemberState,
  RoomMessage,
  RoomSummary,
  RoomsProps,
} from '../components/rooms-view/types';
import { ROOMS_VIEW_STYLES } from '../components/rooms-view/styles';

function noop() {}

function baseProps(overrides: Partial<RoomsProps> = {}): RoomsProps {
  return {
    scopeKey: 'acct-a',
    accountAlias: 'KaveriReader',
    rooms: [],
    messages: [],
    connectionState: 'online',
    now: '2026-12-26T12:00:00.000Z',
    onSelectRoom: noop,
    onJoin: noop,
    onSend: noop,
    onRetry: noop,
    onFetchOlder: noop,
    onAcknowledge: noop,
    onFollow: noop,
    onMute: noop,
    onLeave: noop,
    onBlock: noop,
    onReport: noop,
    ...overrides,
  };
}

function makeRoom(overrides: Partial<RoomSummary> = {}): RoomSummary {
  return {
    roomId: 'room-1',
    title: 'Thermodynamics Study Circle',
    subject: 'Physics',
    topicSummary: 'Discussing entropy, heat flow, and worked textbook examples together.',
    rules: ['Cite the section or passage you are asking about.', 'Keep discussion respectful.'],
    eligibilityLabel: 'Open to verified readers',
    eligible: true,
    joined: false,
    accessState: 'available',
    ...overrides,
  };
}

function makeMessage(overrides: Partial<RoomMessage> = {}): RoomMessage {
  return {
    roomId: 'room-1',
    messageId: 'msg-1',
    clientSendId: 'cmsg-1',
    authorId: 'author-1',
    alias: 'ReaderOne',
    body: 'First note on spontaneous heat flow.',
    serverTimestamp: '2026-12-26T11:00:00.000Z',
    status: 'sent',
    ...overrides,
  };
}

function renderRoomsBatch(cases: Record<string, RoomsProps>): Record<string, string> {
  const entryUrl = pathToFileURL(
    path.join(process.cwd(), 'components/rooms-view/index.ts'),
  ).href;
  const script = `
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import fs from 'node:fs';
    const { RoomsView } = await import(${JSON.stringify(entryUrl)});
    const input = JSON.parse(fs.readFileSync(0, 'utf8'));
    const noop = () => {};
    const out = {};
    for (const [name, props] of Object.entries(input)) {
      out[name] = renderToStaticMarkup(React.createElement(RoomsView, {
        ...props,
        onSelectRoom: noop,
        onJoin: noop,
        onSend: noop,
        onRetry: noop,
        onFetchOlder: noop,
        onAcknowledge: noop,
        onFollow: noop,
        onMute: noop,
        onLeave: noop,
        onBlock: noop,
        onReport: noop,
      }));
    }
    process.stdout.write(JSON.stringify(out));
  `;
  const payload = JSON.stringify(cases);
  const stdout = execFileSync(
    process.execPath,
    ['--import', 'tsx', '--input-type=module', '-e', script],
    {
      input: payload,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    },
  );
  return JSON.parse(stdout) as Record<string, string>;
}

const SSR_HTML = renderRoomsBatch({
  empty: baseProps({ rooms: [], localLibraryHref: '/library' }),
  preview: baseProps({
    accountAlias: 'leaky@example.com',
    rooms: [
      makeRoom({
        inviteRequired: true,
        accessState: 'invite-required',
        slowModeSeconds: 15,
      }),
    ],
    activeRoomId: 'room-1',
  }),
  joinedThread: baseProps({
    rooms: [
      makeRoom({
        joined: true,
        accessState: 'joined',
        unreadCount: 3,
        hasOlder: true,
        slowModeSeconds: 20,
      }),
      makeRoom({
        roomId: 'room-2',
        title: 'Kannada Literature Circle',
        joined: true,
        accessState: 'joined',
        muted: true,
        unreadCount: 142,
      }),
    ],
    activeRoomId: 'room-1',
    messages: [
      makeMessage({
        messageId: 'm-kan',
        clientSendId: 'c-kan',
        authorId: 'a-kan',
        alias: 'ಕನ್ನಡ ಓದುಗ',
        body: 'ಉಷ್ಣಗತಿಶಾಸ್ತ್ರದ ಎರಡನೇ ನಿಯಮವು ಶಕ್ತಿಯ ದಿಕ್ಕನ್ನು ವಿವರಿಸುತ್ತದೆ. ऊष्मागतिकी और entropy https://evil.example <script>alert(1)</script>',
        serverTimestamp: '2026-12-26T11:10:00.000Z',
      }),
      makeMessage({
        messageId: 'm-reply',
        clientSendId: 'c-reply',
        authorId: 'a-hin',
        alias: 'पाठक',
        replyToId: 'm-kan',
        body: 'This matches the textbook example.',
        serverTimestamp: '2026-12-26T11:11:00.000Z',
      }),
      makeMessage({
        messageId: 'm-del',
        clientSendId: 'c-del',
        authorId: 'a-del',
        deleted: true,
        body: 'MUST_NOT_LEAK_DELETED_BODY',
        serverTimestamp: '2026-12-26T11:12:00.000Z',
      }),
      makeMessage({
        messageId: 'm-reply-del',
        clientSendId: 'c-reply-del',
        authorId: 'a-hin',
        alias: 'पाठक',
        replyToId: 'm-del',
        body: 'Following up safely.',
        serverTimestamp: '2026-12-26T11:12:30.000Z',
      }),
      makeMessage({
        messageId: 'm-blocked',
        clientSendId: 'c-blocked',
        authorId: 'a-blocked',
        alias: 'BlockedReader',
        body: 'MUST_NOT_LEAK_BLOCKED_BODY',
        serverTimestamp: '2026-12-26T11:13:00.000Z',
      }),
      makeMessage({
        messageId: 'm-muted',
        clientSendId: 'c-muted',
        authorId: 'a-muted',
        alias: 'MutedReader',
        body: 'MUST_NOT_SHOW_MUTED_BY_DEFAULT',
        serverTimestamp: '2026-12-26T11:14:00.000Z',
      }),
      makeMessage({
        messageId: 'm-pending',
        clientSendId: 'c-pending',
        authorId: 'self',
        isSelf: true,
        alias: 'self@example.com',
        body: 'Queued study note',
        status: 'pending',
        serverTimestamp: '2026-12-26T11:15:00.000Z',
      }),
      makeMessage({
        messageId: 'm-failed',
        clientSendId: 'c-failed-retain',
        authorId: 'self',
        isSelf: true,
        alias: 'KaveriReader',
        body: 'Retryable study note',
        status: 'failed',
        errorMessage: 'Network dropped before acknowledgement.',
        serverTimestamp: '2026-12-26T11:16:00.000Z',
      }),
    ],
    memberState: {
      roomId: 'room-1',
      alias: 'KaveriReader',
      joined: true,
      following: true,
      muted: false,
      blockedAuthorIds: ['a-blocked'],
      mutedAuthorIds: ['a-muted'],
      slowModeRemainingSeconds: 12,
    },
    connectionState: 'online',
  }),
  banned: baseProps({
    rooms: [makeRoom({ joined: true, accessState: 'banned' })],
    activeRoomId: 'room-1',
    messages: [makeMessage({ body: 'Existing thread message.' })],
  }),
  revoked: baseProps({
    rooms: [makeRoom({ joined: true, accessState: 'revoked' })],
    activeRoomId: 'room-1',
    messages: [makeMessage({ body: 'Existing thread message.' })],
  }),
  inaccessible: baseProps({
    rooms: [makeRoom({ joined: true, accessState: 'inaccessible' })],
    activeRoomId: 'room-1',
    messages: [makeMessage({ body: 'Existing thread message.' })],
  }),
  reconnecting: baseProps({
    rooms: [makeRoom({ joined: true, accessState: 'joined' })],
    activeRoomId: 'room-1',
    connectionState: 'reconnecting',
  }),
  offline: baseProps({
    rooms: [makeRoom({ joined: true, accessState: 'joined' })],
    activeRoomId: 'room-1',
    connectionState: 'offline',
  }),
  ineligibleOnly: baseProps({
    rooms: [makeRoom({ eligible: false, joined: false, eligibilityLabel: 'Cohort B only' })],
    activeRoomId: 'room-1',
  }),
});

function assertNoNestedInteractiveElements(html: string) {
  const interactiveTags = new Set(['button', 'a']);
  const stack: string[] = [];
  const tagRegex = /<\/?([a-zA-Z0-9-]+)(?:\s[^>]*)?>/g;
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(html)) !== null) {
    const raw = match[0];
    const tag = match[1].toLowerCase();
    if (raw.startsWith('</')) {
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        if (stack[i] === tag) {
          stack.splice(i, 1);
          break;
        }
      }
      continue;
    }
    if (raw.endsWith('/>')) continue;
    if (interactiveTags.has(tag)) {
      const parent = stack.find((t) => interactiveTags.has(t));
      assert.equal(
        parent,
        undefined,
        `Found nested interactive <${tag}> inside <${parent}>`,
      );
    }
    if (interactiveTags.has(tag)) {
      stack.push(tag);
    }
  }
}

test('validateAlias accepts multilingual pseudonymous aliases and rejects unsafe values', () => {
  assert.deepEqual(validateAlias('  Kaveri   Reader  '), { ok: true, value: 'Kaveri Reader' });
  assert.deepEqual(validateAlias('ಕನ್ನಡ_ಓದುಗ'), { ok: true, value: 'ಕನ್ನಡ_ಓದುಗ' });
  assert.deepEqual(validateAlias('पाठक 42'), { ok: true, value: 'पाठक 42' });

  assert.equal(validateAlias('').ok, false);
  assert.equal(validateAlias('A').ok, false);
  assert.equal(validateAlias('x'.repeat(33)).ok, false);
  assert.equal(validateAlias('reader@example.com').ok, false);
  assert.equal(validateAlias('@handle').ok, false);
  assert.equal(validateAlias('+91 98765 43210').ok, false);
  assert.equal(validateAlias('9876543210').ok, false);
  assert.equal(validateAlias('080-23456789').ok, false);
  assert.equal(validateAlias('https://example.com').ok, false);
  assert.equal(validateAlias('bad\u0000alias').ok, false);
  assert.equal(validateAlias('bad\u202ealias').ok, false);
});

test('validateMessageBody and detectContactSharingWarning handle drafts safely', () => {
  assert.deepEqual(validateMessageBody('Line 1\r\nLine 2\n'), {
    ok: true,
    value: 'Line 1\nLine 2',
  });
  assert.equal(validateMessageBody('   \n\t ').ok, false);
  assert.equal(validateMessageBody('a'.repeat(2001)).ok, false);
  assert.equal(validateMessageBody('bad\u0007text').ok, false);
  assert.equal(validateMessageBody('bad\u2066text').ok, false);

  assert.match(detectContactSharingWarning('Reach me at test@example.com') ?? '', /email/i);
  assert.match(detectContactSharingWarning('Call 98765 43210 later') ?? '', /phone/i);
  assert.match(detectContactSharingWarning('Read https://example.org/book') ?? '', /plain text/i);
  assert.equal(detectContactSharingWarning('What does section 3.2 mean?'), undefined);
});

test('normalizeInviteCode and sanitizeDisplayAlias strip unsafe values', () => {
  assert.equal(normalizeInviteCode('  STUDY-2026  '), 'STUDY-2026');
  assert.equal(normalizeInviteCode('   '), undefined);
  assert.equal(normalizeInviteCode('bad\u0000code'), undefined);
  assert.equal(sanitizeDisplayAlias('student@example.edu'), 'Participant');
  assert.equal(sanitizeDisplayAlias('   '), 'Participant');
  assert.equal(sanitizeDisplayAlias('Ananya'), 'Ananya');
});

test('sortAndDeduplicateMessages orders deterministically and deduplicates messageId/clientSendId', () => {
  const input: RoomMessage[] = [
    makeMessage({
      messageId: 'msg-b',
      clientSendId: 'c-b',
      serverTimestamp: '2026-12-26T11:00:05.000Z',
      body: 'Second at same ts',
    }),
    makeMessage({
      messageId: 'tmp-1',
      clientSendId: 'c-a',
      serverTimestamp: '2026-12-26T11:00:05.000Z',
      body: 'Optimistic copy',
      status: 'pending',
    }),
    makeMessage({
      messageId: 'msg-a',
      clientSendId: 'c-a',
      serverTimestamp: '2026-12-26T11:00:05.000Z',
      body: 'Authoritative server copy',
      status: 'sent',
    }),
    makeMessage({
      messageId: 'msg-0',
      clientSendId: 'c-0',
      serverTimestamp: '2026-12-26T10:59:59.000Z',
      body: 'Stale non-deleted body that must disappear',
      status: 'sent',
    }),
    makeMessage({
      messageId: 'msg-0',
      clientSendId: 'c-0',
      serverTimestamp: '2026-12-26T10:59:59.000Z',
      body: 'Secret deleted text',
      deleted: true,
      status: 'sent',
    }),
    makeMessage({
      roomId: 'other-room',
      messageId: 'msg-other',
      clientSendId: 'c-other',
      serverTimestamp: '2026-12-26T10:00:00.000Z',
      body: 'Wrong room',
    }),
  ];

  const ordered = sortAndDeduplicateMessages(input, 'room-1');
  assert.deepEqual(
    ordered.map((m) => m.messageId),
    ['msg-0', 'msg-a', 'msg-b'],
  );
  assert.equal(ordered[0].deleted, true);
  assert.equal(ordered[0].body, '');
  assert.equal(ordered[1].body, 'Authoritative server copy');
  assert.equal(ordered[1].clientSendId, 'c-a');
});

test('unread calculation, cursor lookup, reply preview, slow mode, and posting rules work cleanly', () => {
  const messages: RoomMessage[] = [
    makeMessage({
      messageId: 'm1',
      clientSendId: 'c1',
      serverTimestamp: '2026-12-26T11:00:00.000Z',
    }),
    makeMessage({
      messageId: 'm2',
      clientSendId: 'c2',
      authorId: 'blocked-user',
      serverTimestamp: '2026-12-26T11:01:00.000Z',
    }),
    makeMessage({
      messageId: 'm3',
      clientSendId: 'c3',
      authorId: 'self-user',
      isSelf: true,
      serverTimestamp: '2026-12-26T11:02:00.000Z',
    }),
    makeMessage({
      messageId: 'm4',
      clientSendId: 'c4',
      deleted: true,
      body: 'hidden',
      serverTimestamp: '2026-12-26T11:03:00.000Z',
    }),
    makeMessage({
      messageId: 'm5',
      clientSendId: 'c5',
      authorId: 'muted-user',
      body: 'muted secret body',
      serverTimestamp: '2026-12-26T11:04:00.000Z',
    }),
    makeMessage({
      messageId: 'tmp-m6',
      clientSendId: 'c6',
      status: 'pending',
      serverTimestamp: '2026-12-26T11:05:00.000Z',
    }),
  ];

  assert.equal(
    calculateUnreadCount(
      messages,
      { serverTimestamp: '2026-12-26T11:00:00.000Z', messageId: 'm1' },
      { blockedAuthorIds: ['blocked-user'] },
    ),
    1,
  );
  assert.deepEqual(getLatestReadableCursor(messages), {
    serverTimestamp: '2026-12-26T11:04:00.000Z',
    messageId: 'm5',
  });

  const deletedTarget = lookupReplyTarget(messages, 'm4');
  assert.equal(
    formatReplyPreviewText(deletedTarget, new Set(), new Set()),
    'This message was deleted.',
  );
  assert.equal(
    formatReplyPreviewText(lookupReplyTarget(messages, 'm2'), new Set(['blocked-user']), new Set()),
    'Message from a blocked participant.',
  );
  assert.equal(
    formatReplyPreviewText(lookupReplyTarget(messages, 'm5'), new Set(), new Set(['muted-user'])),
    'Message from a muted participant.',
  );

  const member: RoomMemberState = {
    roomId: 'room-1',
    joined: true,
    following: false,
    muted: false,
    blockedAuthorIds: [],
    slowModeUntil: '2026-12-26T12:01:25.000Z',
  };
  const remaining = computeSlowModeRemainingSeconds(member, '2026-12-26T12:00:00.000Z');
  assert.equal(remaining, 85);
  assert.equal(formatSlowModeDuration(remaining), '1m 25s');
  assert.equal(formatSlowModeDuration(60), '1m');

  const joinedRoom = makeRoom({ joined: true, accessState: 'joined' });
  assert.equal(
    canPostInRoom({ room: joinedRoom, connectionState: 'online', slowModeSeconds: 0 }),
    true,
  );
  assert.equal(
    canPostInRoom({ room: joinedRoom, connectionState: 'reconnecting', slowModeSeconds: 0 }),
    false,
  );
  assert.equal(
    canPostInRoom({ room: joinedRoom, connectionState: 'offline', slowModeSeconds: 0 }),
    false,
  );
  assert.equal(
    canPostInRoom({ room: joinedRoom, connectionState: 'online', slowModeSeconds: 10 }),
    false,
  );
  assert.equal(
    canPostInRoom({
      room: makeRoom({ joined: true, accessState: 'banned' }),
      connectionState: 'online',
      slowModeSeconds: 0,
    }),
    false,
  );
  assert.equal(
    canPostInRoom({
      room: makeRoom({ joined: true, accessState: 'revoked' }),
      connectionState: 'online',
      slowModeSeconds: 0,
    }),
    false,
  );
});

test('SSR: no-eligible-room empty state shows truthful guidance and safe Library fallback', () => {
  const html = SSR_HTML.empty;
  assert.match(html, /No study rooms available yet/);
  assert.match(html, /href="\/library"/);
  assert.match(html, /Back to Library/);
  assert.match(html, /aria-live="polite"/);
  assertNoNestedInteractiveElements(html);

  const ineligible = SSR_HTML.ineligibleOnly;
  assert.match(ineligible, /None of the listed rooms are currently eligible/);
  assert.match(ineligible, /Cohort B only/);
  assert.match(ineligible, /Read privately in Library/);
  assert.equal(ineligible.includes('>Join room<'), false);
  assertNoNestedInteractiveElements(ineligible);
});

test('SSR: first-room guidance, preview rules, invite field, alias input, and explicit Join room', () => {
  const html = SSR_HTML.preview;

  assert.match(html, /Join your first study room/);
  assert.match(html, /Thermodynamics Study Circle/);
  assert.match(html, /Cite the section or passage/);
  assert.match(html, /Invite code/);
  assert.match(html, /Room alias/);
  assert.match(html, /Join room/);
  assert.match(html, /Slow mode · 15s/);
  assert.equal(html.includes('leaky@example.com'), false);
  assertNoNestedInteractiveElements(html);
});

test('SSR: joined room thread covers states, plain-text escaping, multilingual text, aria-live restraint', () => {
  const html = SSR_HTML.joinedThread;

  // Stream must NOT announce incoming chat messages.
  assert.match(html, /role="log"[^>]*aria-live="off"/);
  assert.match(html, /role="status"[^>]*aria-live="polite"/);
  assert.equal((html.match(/aria-live=/g) ?? []).length, 2);

  // Scoped stylesheet must render raw valid CSS without HTML-escaped quotes or combinators.
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'Expected inline scoped <style> block');
  assert.equal(styleMatch[1].includes('&gt;'), false);
  assert.equal(styleMatch[1].includes('&#x27;'), false);

  // Directory unread cap & muted room indicator.
  assert.match(html, /Kannada Literature Circle/);
  assert.match(html, /99\+/);
  assert.match(html, /Muted/);

  // Multilingual plain text preserved & HTML/URL not injected as markup/links.
  assert.match(html, /ಉಷ್ಣಗತಿಶಾಸ್ತ್ರದ ಎರಡನೇ ನಿಯಮವು/);
  assert.match(html, /ऊष्मागतिकी/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.equal(html.includes('<script>alert(1)</script>'), false);
  assert.equal(html.includes('href="https://evil.example"'), false);

  // Safety redactions & optimistic states.
  assert.equal(html.includes('MUST_NOT_LEAK_DELETED_BODY'), false);
  assert.equal(html.includes('MUST_NOT_LEAK_BLOCKED_BODY'), false);
  assert.equal(html.includes('MUST_NOT_SHOW_MUTED_BY_DEFAULT'), false);
  assert.equal(html.includes('self@example.com'), false);
  assert.match(html, /This message was deleted\./);
  assert.match(html, /Replying to[\s\S]*earlier message/);
  assert.match(html, /blocked this participant/);
  assert.match(html, /Show message/);
  assert.match(html, /Sending…/);
  assert.match(html, /Not sent/);
  assert.match(html, /Retry/);
  assert.match(html, /Load older messages/);
  assert.match(html, /Mark read/);
  assert.match(html, /Following/);
  assert.match(html, /Leave room/);
  assert.match(html, /Slow mode active — you can post again in 12s\./);
  assert.match(html, /enterKeyHint="send"/i);
  assertNoNestedInteractiveElements(html);
});

test('SSR: banned, revoked, inaccessible, reconnecting, and offline states disable composer and hide restricted actions', () => {
  for (const state of ['banned', 'revoked', 'inaccessible'] as const) {
    const html = SSR_HTML[state];
    assert.match(html, /Messaging is disabled in this room\./);
    assert.equal(html.includes('>Follow<'), false);
    assert.equal(html.includes('>Mute<'), false);
    assert.equal(html.includes('>Reply<'), false);
    assert.equal(html.includes('>Report<'), false);
    assert.equal(html.includes('>Block<'), false);
    assertNoNestedInteractiveElements(html);
  }

  assert.match(SSR_HTML.reconnecting, /Reconnecting to the room/);
  assert.match(SSR_HTML.reconnecting, /Waiting to reconnect/);
  assert.match(SSR_HTML.offline, /You are offline/);
});

test('static checks: zero Supabase imports, zero unsafe APIs, zero legal identity fields, Paper & Night CSS tokens', () => {
  const dirs = [
    path.join(process.cwd(), 'components/rooms-view'),
    path.join(process.cwd(), 'lib/rooms-view'),
  ];
  const files: string[] = [];
  for (const dir of dirs) {
    for (const entry of fs.readdirSync(dir)) {
      if (entry.endsWith('.ts') || entry.endsWith('.tsx')) {
        files.push(path.join(dir, entry));
      }
    }
  }

  assert.ok(files.length >= 6);
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(/supabase/i.test(src), false, `Unexpected Supabase reference in ${file}`);
    assert.equal(
      src.includes('dangerouslySetInnerHTML'),
      false,
      `Unexpected dangerouslySetInnerHTML in ${file}`,
    );
    assert.equal(
      /\b(legalName|fullName|realName|userEmail)\b/.test(src),
      false,
      `Unexpected legal identity field in ${file}`,
    );
    if (file.endsWith('thread-panel.tsx') || file.endsWith('casual-chat.tsx')) {
      const fileInputs = src.match(/<input[^>]*type\s*=\s*["']file["'][^>]*>/gs) ?? [];
      assert.ok(fileInputs.length <= 1, `Expected at most one file input in ${file}`);
      for (const input of fileInputs) {
        assert.match(
          input,
          /accept="image\/png,image\/jpeg,image\/webp,application\/pdf"/,
          `File input in ${file} must restrict accept to PNG/JPEG/WebP/PDF`,
        );
      }
    } else {
      assert.equal(
        /type\s*=\s*["']file["']/.test(src),
        false,
        `Unexpected file upload input in ${file}`,
      );
    }
  }

  // Verify theme tokens, reduced motion, safe-area padding, and mobile-safe input sizing.
  assert.match(ROOMS_VIEW_STYLES, /var\(--sheet\)/);
  assert.match(ROOMS_VIEW_STYLES, /var\(--canvas\)/);
  assert.match(ROOMS_VIEW_STYLES, /var\(--primary\)/);
  assert.match(ROOMS_VIEW_STYLES, /var\(--clay\)/);
  assert.match(ROOMS_VIEW_STYLES, /overflow-wrap:\s*anywhere/);
  assert.match(ROOMS_VIEW_STYLES, /env\(safe-area-inset-bottom\)/);
  assert.match(ROOMS_VIEW_STYLES, /prefers-reduced-motion:\s*reduce/);
  assert.match(ROOMS_VIEW_STYLES, /font-size:\s*1rem/);
  assert.match(ROOMS_VIEW_STYLES, /min-height:\s*44px/);
  assert.match(ROOMS_VIEW_STYLES, /focus-visible/);
});
