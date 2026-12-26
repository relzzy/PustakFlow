import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  BAN_DURATION_PRESETS,
  DEFAULT_MODERATION_CAPABILITIES,
  MODERATOR_COVERAGE_CHECKLIST,
  MODERATION_REASON_OPTIONS,
  REPORTER_FEEDBACK_TEMPLATES,
  REQUIRES_CONFIRMATION_ACTIONS,
  SLOW_MODE_PRESETS,
  actionBusyKey,
  buildModerationActionIntent,
  canAccessModerationQueue,
  filterModerationCases,
  formatCaseMeta,
  formatDurationSeconds,
  formatModerationReason,
  getAvailableActions,
  getModerationQueueCounts,
  hasCapabilityForAction,
  isCaseActionBusy,
  isCaseStale,
  isVersionMismatch,
  normalizeSearchQuery,
  requiresConfirmation,
  resolveCapabilities,
  sanitizeAuthorAlias,
  sanitizeReporterRef,
  sanitizeSensitiveExcerpt,
  sortModerationCases,
  validateAuditNote,
  validateReporterFeedback,
  type ModerationCapabilities,
  type ModerationCase,
} from '../lib/room-moderation';
import type { ModerationProps } from '../components/room-moderation/types';
import { ROOM_MODERATION_STYLES } from '../components/room-moderation/styles';

const ALL_CAPS: ModerationCapabilities = {
  canViewQueue: true,
  canTriage: true,
  canRemoveContent: true,
  canSetSlowMode: true,
  canBanMember: true,
  canEscalate: true,
  canCloseCase: true,
  canSendReporterFeedback: true,
};

function makeCase(overrides: Partial<ModerationCase> = {}): ModerationCase {
  return {
    caseId: 'case-101',
    reportId: 'rep-9001',
    caseVersion: 3,
    roomId: 'room-thermo',
    roomTitle: 'Thermodynamics Study Circle',
    messageId: 'msg-42',
    authorId: 'author-88',
    authorAlias: 'KaveriReader',
    reporterRef: 'rpt_opaque_7f3a',
    reasonCode: 'harassment',
    severity: 'high',
    status: 'open',
    reportedAt: '2026-12-26T09:15:00.000Z',
    language: 'en',
    reporterNote: 'Repeated insults after someone asked about entropy.',
    excerpt: 'SUPER_SECRET_EXCERPT_NEVER_AUTO_EXPOSE email me at victim@example.org or +91 98765 43210',
    roomSlowModeSeconds: 0,
    auditTrail: [
      {
        entryId: 'aud-1',
        action: 'report_created',
        actorRef: 'rpt_opaque_7f3a',
        occurredAt: '2026-12-26T09:15:00.000Z',
        summary: 'Report logged from study room room-thermo.',
      },
    ],
    ...overrides,
  };
}

function baseProps(
  overrides: Partial<Omit<ModerationProps, 'onSelectCase' | 'onAction'>> = {},
): Omit<ModerationProps, 'onSelectCase' | 'onAction'> {
  return {
    scopeKey: 'mod-acct-a',
    access: 'authorized',
    capabilities: ALL_CAPS,
    cases: [makeCase()],
    selectedCaseId: 'case-101',
    locale: 'en',
    now: '2026-12-26T12:00:00.000Z',
    ...overrides,
  };
}

function renderModerationBatch(
  cases: Record<string, Omit<ModerationProps, 'onSelectCase' | 'onAction'>>,
): Record<string, string> {
  const entryUrl = pathToFileURL(
    path.join(process.cwd(), 'components/room-moderation/index.ts'),
  ).href;
  const script = `
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import fs from 'node:fs';
    const { ModerationView } = await import(${JSON.stringify(entryUrl)});
    const input = JSON.parse(fs.readFileSync(0, 'utf8'));
    const noop = () => {};
    const out = {};
    for (const [name, props] of Object.entries(input)) {
      out[name] = renderToStaticMarkup(React.createElement(ModerationView, {
        ...props,
        onSelectCase: noop,
        onAction: noop,
        onRefreshCase: noop,
        onRefreshQueue: noop,
      }));
    }
    process.stdout.write(JSON.stringify(out));
  `;
  const stdout = execFileSync(
    process.execPath,
    ['--import', 'tsx', '--input-type=module', '-e', script],
    {
      input: JSON.stringify(cases),
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    },
  );
  return JSON.parse(stdout) as Record<string, string>;
}

function assertNoNestedInteractiveElements(html: string, label: string) {
  const stack: string[] = [];
  const tagPattern = /<\/?(button|a)\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = tagPattern.exec(html)) !== null) {
    const raw = match[0];
    const tag = match[1].toLowerCase();
    const isClose = raw.startsWith('</');
    if (!isClose) {
      if (stack.length > 0) {
        assert.fail(
          `[${label}] Found nested interactive <${tag}> inside <${stack[stack.length - 1]}>`,
        );
      }
      stack.push(tag);
    } else {
      const top = stack.pop();
      assert.equal(top, tag, `[${label}] Mismatched closing </${tag}>`);
    }
  }
}

function readAllFilesRecursive(dir: string): { file: string; content: string }[] {
  const out: { file: string; content: string }[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...readAllFilesRecursive(full));
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      out.push({ file: full, content: fs.readFileSync(full, 'utf8') });
    }
  }
  return out;
}

test('capabilities are strictly fail-closed and never inferred in browser', () => {
  for (const value of Object.values(DEFAULT_MODERATION_CAPABILITIES)) {
    assert.equal(value, false);
  }

  assert.deepEqual(resolveCapabilities(undefined), DEFAULT_MODERATION_CAPABILITIES);
  assert.deepEqual(
    resolveCapabilities({
      canViewQueue: 'true' as unknown as boolean,
      canBanMember: 1 as unknown as boolean,
      canRemoveContent: {} as unknown as boolean,
      canTriage: true,
    }),
    {
      ...DEFAULT_MODERATION_CAPABILITIES,
      canTriage: true,
    },
  );

  assert.equal(canAccessModerationQueue('authorized', undefined), false);
  assert.equal(canAccessModerationQueue('authorized', { canTriage: true }), false);
  assert.equal(canAccessModerationQueue('revoked', ALL_CAPS), false);
  assert.equal(canAccessModerationQueue('unauthorized', ALL_CAPS), false);
  assert.equal(canAccessModerationQueue('pending', ALL_CAPS), false);
  assert.equal(canAccessModerationQueue('authorized', { canViewQueue: true }), true);
  assert.deepEqual(getAvailableActions({ canViewQueue: true, canTriage: true }), ['triage']);
  assert.equal(hasCapabilityForAction({ canViewQueue: true }, 'ban_member'), false);
});

test('reporter identity protection and excerpt redaction', () => {
  assert.equal(sanitizeReporterRef('rpt_opaque_7f3a'), 'rpt_opaque_7f3a');
  assert.equal(sanitizeReporterRef('alice.sharma@example.edu'), 'redacted-ref');
  assert.equal(sanitizeReporterRef('Alice Sharma'), 'redacted-ref');
  assert.equal(sanitizeReporterRef('+91 98765 43210'), 'redacted-ref');
  assert.equal(sanitizeReporterRef('https://example.org/profile'), 'redacted-ref');
  assert.equal(sanitizeReporterRef('   '), 'redacted-ref');

  assert.equal(sanitizeAuthorAlias('reader@example.com'), 'Participant');
  assert.equal(sanitizeAuthorAlias('+1 (415) 555-0199'), 'Participant');
  assert.equal(sanitizeAuthorAlias('KaveriReader'), 'KaveriReader');

  const leakyExcerpt =
    'Contact me at leaked@example.org or 98765-43210 or https://bad.example/x\u202e!';
  const redacted = sanitizeSensitiveExcerpt(leakyExcerpt, { showSensitiveContent: false });
  assert.ok(!redacted.includes('leaked@example.org'));
  assert.ok(!redacted.includes('98765-43210'));
  assert.ok(!redacted.includes('https://bad.example/x'));
  assert.ok(!redacted.includes('\u202e'));
  assert.ok(redacted.includes('[redacted email]'));
  assert.ok(redacted.includes('[redacted phone]'));
  assert.ok(redacted.includes('[redacted link]'));

  const unredacted = sanitizeSensitiveExcerpt(leakyExcerpt, { showSensitiveContent: true });
  assert.ok(unredacted.includes('leaked@example.org'));
  assert.ok(!unredacted.includes('\u202e'));

  const poisonedCase = {
    ...makeCase({ reporterRef: 'secret.person@example.org' }),
    reporterName: 'Priya Legal Name',
    reporterEmail: 'priya.legal@example.org',
    reporterUserId: 'usr-raw-uuid-1234',
  } as ModerationCase;

  const meta = formatCaseMeta(poisonedCase);
  assert.equal(meta.reporterLabel, 'redacted-ref');
  const serialized = JSON.stringify(meta);
  assert.ok(!serialized.includes('Priya Legal Name'));
  assert.ok(!serialized.includes('priya.legal@example.org'));
  assert.ok(!serialized.includes('usr-raw-uuid-1234'));
});

test('non-revealing reporter feedback templates and validation', () => {
  assert.ok(REPORTER_FEEDBACK_TEMPLATES.length >= 3);
  for (const tpl of REPORTER_FEEDBACK_TEMPLATES) {
    const result = validateReporterFeedback(tpl.text);
    assert.equal(result.ok, true, `Template ${tpl.id} must pass validation`);
  }

  const forbidden = [
    '',
    '   ',
    'Internal note: repeated offender.',
    'The user was banned for 7 days.',
    'We applied a 24 hour ban.',
    'Account was permanently banned.',
    'Slow mode set to 60 seconds in this room.',
    'We escalated to legal counsel.',
    'We warned the user privately.',
    'Your case version was updated to 4.',
    'Moderator alex_mod closed this ticket.',
    'Email help@example.org for updates.',
    'Call +91 98765 43210.',
    'See https://internal.example/mod/123',
    'Hello\u202eworld',
    'x'.repeat(401),
  ];

  for (const sample of forbidden) {
    const result = validateReporterFeedback(sample);
    assert.equal(result.ok, false, `Should reject leaking feedback: ${sample}`);
  }
});

test('audited action intents enforce capabilities, stale checks, busy guards, and bounds', () => {
  const c = makeCase({ caseVersion: 5 });

  // Valid remove_content intent
  const okRemove = buildModerationActionIntent({
    access: 'authorized',
    capabilities: ALL_CAPS,
    caseItem: c,
    action: 'remove_content',
    reasonCode: 'harassment',
    note: 'Violates room rule #2.',
    clientActionId: 'mod-test-1',
    requestedAt: '2026-12-26T12:00:00.000Z',
  });
  assert.equal(okRemove.ok, true);
  if (okRemove.ok) {
    assert.deepEqual(okRemove.intent, {
      caseId: 'case-101',
      caseVersion: 5,
      roomId: 'room-thermo',
      action: 'remove_content',
      reasonCode: 'harassment',
      note: 'Violates room rule #2.',
      clientActionId: 'mod-test-1',
      requestedAt: '2026-12-26T12:00:00.000Z',
    });
  }

  // Missing capability fails closed
  const noCap = buildModerationActionIntent({
    access: 'authorized',
    capabilities: { canViewQueue: true, canTriage: true },
    caseItem: c,
    action: 'ban_member',
    reasonCode: 'harassment',
    durationSeconds: 3600,
  });
  assert.equal(noCap.ok, false);

  // Revoked access fails closed
  const revoked = buildModerationActionIntent({
    access: 'revoked',
    capabilities: ALL_CAPS,
    caseItem: c,
    action: 'triage',
    reasonCode: 'harassment',
  });
  assert.equal(revoked.ok, false);

  // Stale report via flag or staleCaseIds blocks mutation
  assert.equal(isCaseStale(makeCase({ stale: true })), true);
  assert.equal(isCaseStale(c, ['case-101']), true);
  assert.equal(isVersionMismatch(3, 4), true);
  assert.equal(isVersionMismatch(4, 4), false);

  const staleAttempt = buildModerationActionIntent({
    access: 'authorized',
    capabilities: ALL_CAPS,
    caseItem: c,
    staleCaseIds: ['case-101'],
    action: 'remove_content',
    reasonCode: 'harassment',
  });
  assert.equal(staleAttempt.ok, false);
  if (!staleAttempt.ok) assert.match(staleAttempt.error, /out of date/i);

  // Busy guards block double submission
  const key = actionBusyKey('case-101', 'ban_member');
  assert.equal(key, 'case-101:ban_member');
  assert.equal(isCaseActionBusy({ global: true }, 'case-101', 'triage'), true);
  assert.equal(isCaseActionBusy({ caseIds: ['case-101'] }, 'case-101', 'triage'), true);
  assert.equal(isCaseActionBusy({ actionKeys: [key] }, 'case-101', 'ban_member'), true);
  assert.equal(isCaseActionBusy({ actionKeys: [key] }, 'case-101', 'triage'), false);
  assert.equal(
    isCaseActionBusy({ inFlightActionByCaseId: { 'case-101': 'remove_content' } }, 'case-101', 'triage'),
    true,
  );

  const doubleSubmit = buildModerationActionIntent({
    access: 'authorized',
    capabilities: ALL_CAPS,
    caseItem: c,
    busy: { actionKeys: [key] },
    action: 'ban_member',
    reasonCode: 'harassment',
    durationSeconds: 86400,
  });
  assert.equal(doubleSubmit.ok, false);
  if (!doubleSubmit.ok) assert.match(doubleSubmit.error, /already in flight/i);

  // Duration validation for slow mode & bans
  assert.equal(
    buildModerationActionIntent({
      access: 'authorized',
      capabilities: ALL_CAPS,
      caseItem: c,
      action: 'set_slow_mode',
      reasonCode: 'spam',
      durationSeconds: -5,
    }).ok,
    false,
  );
  assert.equal(
    buildModerationActionIntent({
      access: 'authorized',
      capabilities: ALL_CAPS,
      caseItem: c,
      action: 'ban_member',
      reasonCode: 'harassment',
      durationSeconds: 0,
    }).ok,
    false,
  );
  assert.equal(
    buildModerationActionIntent({
      access: 'authorized',
      capabilities: ALL_CAPS,
      caseItem: c,
      action: 'ban_member',
      reasonCode: 'harassment',
      durationSeconds: BAN_DURATION_PRESETS[1].seconds,
    }).ok,
    true,
  );
  assert.equal(
    buildModerationActionIntent({
      access: 'authorized',
      capabilities: ALL_CAPS,
      caseItem: c,
      action: 'set_slow_mode',
      reasonCode: 'spam',
      durationSeconds: SLOW_MODE_PRESETS[2].seconds,
    }).ok,
    true,
  );

  // Reporter feedback leak blocked by intent builder
  assert.equal(
    buildModerationActionIntent({
      access: 'authorized',
      capabilities: ALL_CAPS,
      caseItem: c,
      action: 'send_reporter_feedback',
      reasonCode: 'harassment',
      reporterFeedback: 'We banned the member for 24 hours.',
    }).ok,
    false,
  );

  // Audit note rejects bidi / overlong
  assert.equal(validateAuditNote('bad\u202enote').ok, false);
  assert.equal(validateAuditNote('a'.repeat(501)).ok, false);

  // Destructive confirmation list
  assert.deepEqual(
    [...REQUIRES_CONFIRMATION_ACTIONS],
    ['remove_content', 'ban_member', 'escalate', 'close_case'],
  );
  assert.equal(requiresConfirmation('remove_content'), true);
  assert.equal(requiresConfirmation('ban_member'), true);
  assert.equal(requiresConfirmation('escalate'), true);
  assert.equal(requiresConfirmation('close_case'), true);
  assert.equal(requiresConfirmation('triage'), false);

  assert.equal(formatDurationSeconds(0), 'Off');
  assert.equal(formatDurationSeconds(30), '30s');
  assert.equal(formatDurationSeconds(90), '1m 30s');
  assert.equal(formatDurationSeconds(86400), '1d');
});

test('multilingual Kannada/Hindi/English labels, NFC search, and excerpt non-leakage', () => {
  for (const option of MODERATION_REASON_OPTIONS) {
    assert.ok(option.localizedLabels.en.length > 0);
    assert.ok(option.localizedLabels.kn.length > 0);
    assert.ok(option.localizedLabels.hi.length > 0);
  }

  assert.equal(formatModerationReason('harassment', 'kn'), 'ಕಿರುಕುಳ ಅಥವಾ ಅಗೌರವ');
  assert.equal(formatModerationReason('harassment', 'hi'), 'उत्पीड़न या असम्मान');

  const knCase = makeCase({
    caseId: 'case-kn',
    language: 'kn',
    reasonCode: 'spam',
    reporterNote: 'ಈ ಸಂದೇಶವು ಪುನರಾವರ್ತಿತ ಸ್ಪ್ಯಾಮ್ ಆಗಿದೆ.',
    excerpt: 'HIDDEN_KN_TOKEN',
  });
  const hiCase = makeCase({
    caseId: 'case-hi',
    language: 'hi',
    reasonCode: 'privacy',
    reporterNote: 'सदस्य ने फ़ोन नंबर साझा किया।',
    excerpt: 'HIDDEN_HI_TOKEN',
  });
  const all = [makeCase(), knCase, hiCase];

  // NFC normalization: decomposed NFD query matches composed NFC note ("फ़ोन" vs "फ़" decomposed)
  const nfdQuery = 'फ़ोन'.normalize('NFD');
  const nfcMatches = filterModerationCases(all, { query: nfdQuery });
  assert.deepEqual(
    nfcMatches.map((c) => c.caseId),
    ['case-hi'],
  );

  // Search by localized Kannada reason label
  const knMatches = filterModerationCases(all, { query: 'ಸ್ಪ್ಯಾಮ್' });
  assert.deepEqual(
    knMatches.map((c) => c.caseId),
    ['case-kn'],
  );

  // Language filter
  assert.deepEqual(
    filterModerationCases(all, { language: 'kn' }).map((c) => c.caseId),
    ['case-kn'],
  );

  // Hidden excerpt must NEVER be searchable (no search oracle leak)
  assert.deepEqual(filterModerationCases(all, { query: 'HIDDEN_KN_TOKEN' }), []);
  assert.deepEqual(filterModerationCases(all, { query: 'HIDDEN_HI_TOKEN' }), []);
  assert.equal(normalizeSearchQuery('  \u202eCafe\u0301  '), 'café');
});

test('deterministic queue ordering and summary counts', () => {
  const cases = [
    makeCase({ caseId: 'c-low', severity: 'low', status: 'open', reportedAt: '2026-12-26T01:00:00Z' }),
    makeCase({ caseId: 'c-high-new', severity: 'high', status: 'open', reportedAt: '2026-12-26T05:00:00Z' }),
    makeCase({ caseId: 'c-high-old', severity: 'high', status: 'open', reportedAt: '2026-12-26T02:00:00Z' }),
    makeCase({ caseId: 'c-crit', severity: 'critical', status: 'escalated', reportedAt: '2026-12-26T10:00:00Z' }),
    makeCase({ caseId: 'c-closed', severity: 'critical', status: 'closed', reportedAt: '2026-12-26T00:00:00Z' }),
  ];

  const ordered = sortModerationCases(cases);
  assert.deepEqual(
    ordered.map((c) => c.caseId),
    ['c-crit', 'c-closed', 'c-high-old', 'c-high-new', 'c-low'],
  );

  const counts = getModerationQueueCounts(cases, ['c-high-old']);
  assert.deepEqual(counts, {
    total: 5,
    open: 3,
    escalated: 1,
    stale: 1,
    criticalOrHigh: 3,
  });
});

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasButtonWithLabel(html: string, label: string): boolean {
  const pattern = new RegExp(
    `<button\\b[^>]*>(?:(?!<\\/button>)[\\s\\S])*?${escapeRegExp(label)}<\\/button>`,
  );
  return pattern.test(html);
}

test('SSR rendering enforces access gating, capability hiding, stale warnings, and privacy', () => {
  const secretExcerpt = 'SUPER_SECRET_EXCERPT_NEVER_AUTO_EXPOSE';
  const rendered = renderModerationBatch({
    pending: baseProps({ access: 'pending' }),
    unauthorized: baseProps({ access: 'unauthorized' }),
    revoked: baseProps({ access: 'revoked' }),
    missingViewQueue: baseProps({
      access: 'authorized',
      capabilities: { ...ALL_CAPS, canViewQueue: false },
    }),
    readOnly: baseProps({
      access: 'authorized',
      capabilities: { canViewQueue: true },
    }),
    triageOnly: baseProps({
      access: 'authorized',
      capabilities: { canViewQueue: true, canTriage: true },
    }),
    fullAuth: baseProps({
      access: 'authorized',
      capabilities: ALL_CAPS,
      errorMessage: 'Server rejected stale version.',
    }),
    staleCase: baseProps({
      access: 'authorized',
      capabilities: ALL_CAPS,
      staleCaseIds: ['case-101'],
    }),
    kannadaLocale: baseProps({
      access: 'authorized',
      capabilities: ALL_CAPS,
      locale: 'kn',
      cases: [
        makeCase({
          caseId: 'case-kn',
          language: 'kn',
          reasonCode: 'unsafe-content',
          reporterNote: 'ಕನ್ನಡ ವರದಿ ಟಿಪ್ಪಣಿ',
        }),
      ],
      selectedCaseId: 'case-kn',
    }),
  });

  // Pending hides all cases, sensitive details, and action buttons
  assert.ok(rendered.pending.includes('Verifying moderator permissions'));
  assert.ok(!rendered.pending.includes('case-101'));
  assert.ok(!rendered.pending.includes(secretExcerpt));
  assert.ok(!rendered.pending.includes('Remove content'));
  assert.ok(!rendered.pending.includes('Ban member'));

  // Unauthorized / revoked / missing canViewQueue hide entire queue immediately
  for (const key of ['unauthorized', 'revoked', 'missingViewQueue'] as const) {
    const html = rendered[key];
    assert.ok(html.includes('role="alert"'), `${key} must render alert`);
    assert.ok(!html.includes('case-101'), `${key} must not leak case ID`);
    assert.ok(!html.includes(secretExcerpt), `${key} must not leak excerpt`);
    assert.ok(!html.includes('Remove content'), `${key} must not render Remove content`);
    assert.ok(!html.includes('Ban member'), `${key} must not render Ban member`);
  }
  assert.ok(rendered.revoked.includes('Moderator access was revoked'));

  // Read-only shows queue metadata, zero mutating buttons, and collapsed excerpt
  assert.ok(rendered.readOnly.includes('case-101'));
  assert.ok(rendered.readOnly.includes('Read-only access'));
  for (const label of [
    'Triage',
    'Remove content',
    'Ban member',
    'Slow mode',
    'Escalate / Appeal',
    'Close case',
    'Send reporter feedback',
  ]) {
    assert.equal(
      hasButtonWithLabel(rendered.readOnly, label),
      false,
      `readOnly must not render ${label} button`,
    );
  }
  assert.ok(!rendered.readOnly.includes(secretExcerpt));
  assert.ok(rendered.readOnly.includes('Reveal reported excerpt'));

  // Triage-only shows ONLY Triage button
  assert.equal(hasButtonWithLabel(rendered.triageOnly, 'Triage'), true);
  assert.equal(hasButtonWithLabel(rendered.triageOnly, 'Remove content'), false);
  assert.equal(hasButtonWithLabel(rendered.triageOnly, 'Ban member'), false);
  assert.equal(hasButtonWithLabel(rendered.triageOnly, 'Escalate / Appeal'), false);

  // Full auth shows all actions, alert error, opaque reporter ref, and STILL hides excerpt by default
  for (const label of [
    'Triage',
    'Slow mode',
    'Send reporter feedback',
    'Remove content',
    'Ban member',
    'Escalate / Appeal',
    'Close case',
  ]) {
    assert.equal(
      hasButtonWithLabel(rendered.fullAuth, label),
      true,
      `Missing action button: ${label}`,
    );
  }
  assert.ok(rendered.fullAuth.includes('role="alert"'));
  assert.ok(rendered.fullAuth.includes('Server rejected stale version.'));
  assert.ok(rendered.fullAuth.includes('rpt_opaque_7f3a'));
  assert.ok(!rendered.fullAuth.includes(secretExcerpt));
  assert.ok(!rendered.fullAuth.includes('victim@example.org'));

  // Stale case warns with role="alert", offers Refresh case, and disables mutating buttons
  assert.ok(rendered.staleCase.includes('role="alert"'));
  assert.ok(rendered.staleCase.includes('Stale · Refresh required'));
  assert.ok(rendered.staleCase.includes('Refresh case'));
  assert.match(
    rendered.staleCase,
    /<button[^>]*disabled=""[^>]*>(?:(?!<\/button>)[\s\S])*?Remove content<\/button>/,
  );
  assert.match(
    rendered.staleCase,
    /<button[^>]*disabled=""[^>]*>(?:(?!<\/button>)[\s\S])*?Ban member<\/button>/,
  );

  // Multilingual Kannada markup
  assert.ok(rendered.kannadaLocale.includes('lang="kn"'));
  assert.ok(rendered.kannadaLocale.includes('dir="auto"'));
  assert.ok(rendered.kannadaLocale.includes('ಕನ್ನಡ ವರದಿ ಟಿಪ್ಪಣಿ'));

  // Zero nested interactive elements across every rendered variant
  for (const [name, html] of Object.entries(rendered)) {
    assertNoNestedInteractiveElements(html, name);
  }
});

test('MODERATOR_COVERAGE_CHECKLIST covers operational requirements', () => {
  const ids = MODERATOR_COVERAGE_CHECKLIST.map((item) => item.id);
  for (const required of [
    'shift-coverage',
    'triage-sla',
    'escalation-path',
    'reporter-privacy',
    'ban-review-appeal',
    'incident-closure',
  ]) {
    assert.ok(ids.includes(required), `Missing checklist item: ${required}`);
  }
  for (const item of MODERATOR_COVERAGE_CHECKLIST) {
    assert.ok(item.title.length > 0);
    assert.ok(item.targetSla.length > 0);
    assert.ok(item.ownerRole.length > 0);
    assert.ok(item.steps.length >= 2);
  }
});

test('security, accessibility, and styling invariants', () => {
  const files = [
    ...readAllFilesRecursive(path.join(process.cwd(), 'lib/room-moderation')),
    ...readAllFilesRecursive(path.join(process.cwd(), 'components/room-moderation')),
  ];
  assert.ok(files.length >= 6);

  for (const { file, content } of files) {
    assert.ok(
      !content.includes('@supabase'),
      `No Supabase imports allowed in ${file}`,
    );
    assert.ok(
      !content.includes('supabase'),
      `No supabase references allowed in ${file}`,
    );
    assert.ok(
      !content.includes('dangerouslySetInnerHTML'),
      `No dangerouslySetInnerHTML allowed in ${file}`,
    );
    assert.ok(
      !/localStorage|sessionStorage/.test(content),
      `No browser storage privilege caching allowed in ${file}`,
    );
    assert.ok(
      !/isAdmin\s*=\s*true|role\s*===\s*['"]admin['"]|canBanMember\s*=\s*true/.test(content),
      `No browser privilege assignment/inference allowed in ${file}`,
    );
  }

  // Escape handler exists in case detail confirmation panel
  const detailSource = fs.readFileSync(
    path.join(process.cwd(), 'components/room-moderation/case-detail.tsx'),
    'utf8',
  );
  assert.ok(detailSource.includes("event.key === 'Escape'"));

  // Styles obey theme tokens, focus-visible, reduced motion, 16px inputs, and 44px+ touch targets
  assert.ok(ROOM_MODERATION_STYLES.includes('var(--canvas)'));
  assert.ok(ROOM_MODERATION_STYLES.includes('var(--sheet)'));
  assert.ok(ROOM_MODERATION_STYLES.includes('var(--primary)'));
  assert.ok(ROOM_MODERATION_STYLES.includes('var(--clay)'));
  assert.ok(ROOM_MODERATION_STYLES.includes(':focus-visible'));
  assert.ok(ROOM_MODERATION_STYLES.includes('prefers-reduced-motion: reduce'));
  assert.ok(ROOM_MODERATION_STYLES.includes('overflow-wrap: anywhere'));
  assert.ok(ROOM_MODERATION_STYLES.includes('font-size: 1rem'));
  assert.ok(ROOM_MODERATION_STYLES.includes('min-height: 44px'));
  assert.ok(ROOM_MODERATION_STYLES.includes('min-height: 46px'));
});
