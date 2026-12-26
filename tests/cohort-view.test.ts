import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  buildCohortScopeKey,
  COHORT_COPY,
  COHORT_ENROLLMENT_STATES,
  COHORT_REPORT_REASONS,
  formatCohortRoleLabel,
  getCohortCopy,
  isAllowedCohortRole,
  MAX_COHORT_ALIAS_GRAPHEMES,
  MAX_COHORT_REPORT_NOTE_GRAPHEMES,
  normalizeDigitsForSafety,
  resolveCohortAccess,
  resolveCohortCapabilities,
  validateCohortAlias,
  validateCohortReportDraft,
  type CohortCapabilities,
  type CohortEnrollmentState,
  type CohortLanguage,
} from '../lib/cohort-view';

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

function renderCohortHtml(propsLiteral: string): string {
  return runSsr(`
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import { CohortView } from './components/cohort-view/index.ts';
    const noop = () => {};
    const html = renderToStaticMarkup(
      React.createElement(CohortView, {
        cohortId: 'cohort-synth-1',
        cohortLabel: 'Grade 6 Reading Circle (Synthetic)',
        reporterRef: 'anon-ref-01',
        onRequestEnrollment: noop,
        onEnterCohort: noop,
        onUpdateAlias: noop,
        onCancelEnrollment: noop,
        onWithdrawConsent: noop,
        onSubmitReport: noop,
        onEscalateToModerator: noop,
        onExitToLocalReading: noop,
        ...(${propsLiteral}),
      }),
    );
    process.stdout.write(html);
  `);
}

function allCapsEnabled(): Required<CohortCapabilities> {
  return {
    canViewEnrollment: true,
    canRequestEnrollment: true,
    canUpdateAlias: true,
    canWithdrawConsent: true,
    canEnterCohort: true,
    canFileReport: true,
    canEscalateToModerator: true,
    canExitToLocalReading: true,
  };
}

function assertNoNestedInteractiveElements(html: string): void {
  // Scan opening/closing tags for button, a, input, select, textarea nesting.
  const interactive = new Set(['button', 'a', 'select', 'textarea']);
  const stack: string[] = [];
  const tagRe = /<\/?([a-zA-Z0-9-]+)(?:\s[^>]*)?(\/?)>/g;
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(html)) !== null) {
    const isClose = match[0].startsWith('</');
    const tag = match[1].toLowerCase();
    const selfClose = match[2] === '/' || tag === 'input' || tag === 'img' || tag === 'br';
    if (isClose) {
      if (interactive.has(tag)) {
        const popped = stack.pop();
        assert.equal(popped, tag, `Unbalanced interactive tag closing </${tag}>`);
      }
      continue;
    }
    if (tag === 'input' && stack.length > 0) {
      assert.fail(`Found <input> nested inside <${stack[stack.length - 1]}>`);
    }
    if (interactive.has(tag)) {
      if (stack.length > 0) {
        assert.fail(`Found <${tag}> nested inside <${stack[stack.length - 1]}>`);
      }
      if (!selfClose) {
        stack.push(tag);
      }
    }
  }
  assert.equal(stack.length, 0, `Unclosed interactive tags: ${stack.join(', ')}`);
}

test('resolveCohortCapabilities fails closed except canExitToLocalReading which is always true', () => {
  const empty = resolveCohortCapabilities(undefined);
  assert.deepEqual(empty, {
    canViewEnrollment: false,
    canRequestEnrollment: false,
    canUpdateAlias: false,
    canWithdrawConsent: false,
    canEnterCohort: false,
    canFileReport: false,
    canEscalateToModerator: false,
    canExitToLocalReading: true,
  });

  // Truthy non-boolean values must fail closed.
  const forged = resolveCohortCapabilities({
    canEnterCohort: 'true' as unknown as boolean,
    canUpdateAlias: 1 as unknown as boolean,
    canExitToLocalReading: false,
  });
  assert.equal(forged.canEnterCohort, false);
  assert.equal(forged.canUpdateAlias, false);
  assert.equal(forged.canExitToLocalReading, true);
});

test('resolveCohortAccess handles all 6 states and enforces schoolPilotEnabled + serverAttested gates', () => {
  const caps = allCapsEnabled();

  // schoolPilotEnabled defaults to false — blocks entry even when authorized & serverAttested
  const pilotOff = resolveCohortAccess({
    enrollmentState: 'authorized',
    role: 'minor_learner',
    serverAttested: true,
    capabilities: caps,
  });
  assert.equal(pilotOff.effectiveState, 'authorized');
  assert.equal(pilotOff.pilotDisabled, true);
  assert.equal(pilotOff.canEnterCohort, false);
  assert.equal(pilotOff.canUpdateAlias, false);
  assert.equal(pilotOff.canWithdrawConsent, true);
  assert.equal(pilotOff.canFileReport, true);
  assert.equal(pilotOff.canEscalateToModerator, true);
  assert.equal(pilotOff.canExitToLocalReading, true);

  // Authorized with pilot ON and serverAttested=false still blocks entry & alias edits
  const unattested = resolveCohortAccess({
    enrollmentState: 'authorized',
    role: 'minor_learner',
    serverAttested: false,
    schoolPilotEnabled: true,
    capabilities: caps,
  });
  assert.equal(unattested.canEnterCohort, false);
  assert.equal(unattested.canUpdateAlias, false);

  // Authorized with pilot ON + serverAttested=true + caps allows entry & alias
  const authorized = resolveCohortAccess({
    enrollmentState: 'authorized',
    role: 'minor_learner',
    serverAttested: true,
    schoolPilotEnabled: true,
    capabilities: caps,
  });
  assert.equal(authorized.canEnterCohort, true);
  assert.equal(authorized.canUpdateAlias, true);
  assert.equal(authorized.canWithdrawConsent, true);
  assert.equal(authorized.canCancelEnrollment, false);
  assert.equal(authorized.canRequestEnrollment, false);
  assert.deepEqual(authorized.boundaries, {
    rostersExposed: false,
    directChatAllowed: false,
    adultRoomsAllowed: false,
    minorPersonalizationAllowed: false,
  });

  // Pending allows alias update (when attested + pilot on) and cancel enrollment, NOT enter
  const pending = resolveCohortAccess({
    enrollmentState: 'pending',
    role: 'minor_learner',
    serverAttested: true,
    schoolPilotEnabled: true,
    capabilities: caps,
  });
  assert.equal(pending.canEnterCohort, false);
  assert.equal(pending.canCancelEnrollment, true);
  assert.equal(pending.canWithdrawConsent, false);
  assert.equal(pending.canUpdateAlias, true);

  // Denied blocks enter, alias, cancel, withdraw; allows request + report + safe exit
  const denied = resolveCohortAccess({
    enrollmentState: 'denied',
    role: 'minor_learner',
    serverAttested: true,
    schoolPilotEnabled: true,
    capabilities: caps,
  });
  assert.equal(denied.isDenied, true);
  assert.equal(denied.canEnterCohort, false);
  assert.equal(denied.canUpdateAlias, false);
  assert.equal(denied.canRequestEnrollment, true);
  assert.equal(denied.canExitToLocalReading, true);

  // Expired blocks enter & alias; allows re-request + safe exit
  const expired = resolveCohortAccess({
    enrollmentState: 'expired',
    role: 'guardian',
    serverAttested: true,
    schoolPilotEnabled: true,
    capabilities: caps,
  });
  assert.equal(expired.isExpired, true);
  assert.equal(expired.canEnterCohort, false);
  assert.equal(expired.canUpdateAlias, false);
  assert.equal(expired.canRequestEnrollment, true);
  assert.equal(expired.canExitToLocalReading, true);

  // Consent withdrawn stops access immediately
  const withdrawn = resolveCohortAccess({
    enrollmentState: 'consent_withdrawn',
    role: 'minor_learner',
    serverAttested: true,
    schoolPilotEnabled: true,
    capabilities: caps,
  });
  assert.equal(withdrawn.isRevoked, true);
  assert.equal(withdrawn.canEnterCohort, false);
  assert.equal(withdrawn.canUpdateAlias, false);
  assert.equal(withdrawn.canWithdrawConsent, false);
  assert.equal(withdrawn.canFileReport, true);
  assert.equal(withdrawn.canEscalateToModerator, true);
  assert.equal(withdrawn.canExitToLocalReading, true);

  // Suspended keeps reporting, escalation, consent withdrawal, and safe exit available
  const suspended = resolveCohortAccess({
    enrollmentState: 'suspended',
    role: 'minor_learner',
    serverAttested: true,
    schoolPilotEnabled: true,
    capabilities: caps,
  });
  assert.equal(suspended.isSuspended, true);
  assert.equal(suspended.canEnterCohort, false);
  assert.equal(suspended.canUpdateAlias, false);
  assert.equal(suspended.canRequestEnrollment, false);
  assert.equal(suspended.canWithdrawConsent, true);
  assert.equal(suspended.canFileReport, true);
  assert.equal(suspended.canEscalateToModerator, true);
  assert.equal(suspended.canExitToLocalReading, true);

  // Unknown enrollment state fails closed to 'denied'
  const invalidState = resolveCohortAccess({
    enrollmentState: 'super_admin_override' as CohortEnrollmentState,
    role: 'minor_learner',
    serverAttested: true,
    schoolPilotEnabled: true,
    capabilities: caps,
  });
  assert.equal(invalidState.effectiveState, 'denied');
  assert.equal(invalidState.canEnterCohort, false);
});

test('wrong roles and self-claimed class/email/role grant zero privileges', () => {
  const caps = allCapsEnabled();

  assert.equal(isAllowedCohortRole('minor_learner'), true);
  assert.equal(isAllowedCohortRole('guardian'), true);
  assert.equal(isAllowedCohortRole('school_moderator'), true);
  assert.equal(isAllowedCohortRole('adult'), false);
  assert.equal(isAllowedCohortRole('unknown_age'), false);
  assert.equal(isAllowedCohortRole('teacher'), false);
  assert.equal(isAllowedCohortRole(undefined), false);

  for (const badRole of ['adult', 'unknown_age', 'teacher', 'admin', '']) {
    const evalResult = resolveCohortAccess({
      enrollmentState: 'authorized',
      role: badRole,
      serverAttested: true,
      schoolPilotEnabled: true,
      capabilities: caps,
      selfClaimed: {
        role: 'school_moderator',
        className: 'Grade 8A',
        email: 'synthetic.student@school.example',
      },
    });
    assert.equal(evalResult.roleDenied, true, `role=${badRole} must be denied`);
    assert.equal(evalResult.ignoredSelfClaims, true);
    assert.equal(evalResult.canViewEnrollment, false);
    assert.equal(evalResult.canRequestEnrollment, false);
    assert.equal(evalResult.canUpdateAlias, false);
    assert.equal(evalResult.canCancelEnrollment, false);
    assert.equal(evalResult.canWithdrawConsent, false);
    assert.equal(evalResult.canEnterCohort, false);
    // Safe exit and safety reporting remain available
    assert.equal(evalResult.canExitToLocalReading, true);
    assert.equal(evalResult.canFileReport, true);
    assert.equal(evalResult.canEscalateToModerator, true);
  }
});

test('validateCohortAlias allows safe English/Indic/ZWNJ names and rejects contact leaks', () => {
  // Allowed aliases
  for (const okAlias of [
    'BanyanReader',
    '  Leaf26  ',
    'ಕನ್ನಡ\u200cಓದುಗ',
    'पुस्तकसाथी',
    'River-Owl',
  ]) {
    const res = validateCohortAlias(okAlias);
    assert.equal(res.ok, true, `Expected alias "${okAlias}" to be valid`);
  }

  // Empty, whitespace, short, long, control/bidi chars
  assert.equal(validateCohortAlias('').ok, false);
  assert.equal(validateCohortAlias('   ').ok, false);
  const shortRes = validateCohortAlias('A');
  assert.equal(shortRes.ok, false);
  if (!shortRes.ok) assert.equal(shortRes.code, 'too-short');

  const longRes = validateCohortAlias('ಕ'.repeat(MAX_COHORT_ALIAS_GRAPHEMES + 1));
  assert.equal(longRes.ok, false);
  if (!longRes.ok) assert.equal(longRes.code, 'too-long');

  for (const badChar of ['Hi\u0000There', 'Safe\u202EText', 'Test\u200BName', 'Line\nBreak']) {
    const res = validateCohortAlias(badChar);
    assert.equal(res.ok, false, `Expected control char alias to fail`);
    if (!res.ok) assert.equal(res.code, 'control-chars');
  }

  // Emails
  for (const emailAlias of [
    'kid@school.example',
    'reader [at] mail [dot] com',
    'mailto:fake@example.org',
  ]) {
    const res = validateCohortAlias(emailAlias);
    assert.equal(res.ok, false, `Expected email alias "${emailAlias}" to fail`);
    if (!res.ok) assert.equal(res.code, 'email');
  }

  // Handles
  for (const handleAlias of ['@coolreader', 'find @my_handle']) {
    const res = validateCohortAlias(handleAlias);
    assert.equal(res.ok, false, `Expected handle alias "${handleAlias}" to fail`);
    if (!res.ok) assert.equal(res.code, 'handle');
  }

  // URLs
  for (const urlAlias of ['https://chat.example', 'www.example.com', 't.me/mygroup', 'wa.me/123']) {
    const res = validateCohortAlias(urlAlias);
    assert.equal(res.ok, false, `Expected URL alias "${urlAlias}" to fail`);
    if (!res.ok) assert.equal(res.code, 'url');
  }

  // Phone numbers (ASCII, Kannada, Devanagari, fullwidth)
  assert.equal(normalizeDigitsForSafety('೯೮೪೫೦ ೧೨೩೪೫'), '98450 12345');
  assert.equal(normalizeDigitsForSafety('९८४५०-१२३४५'), '98450-12345');
  for (const phoneAlias of [
    '9845012345',
    '+91 98450-12345',
    'Call 984 501 2',
    '೯೮೪೫೦ ೧೨೩೪೫', // Kannada digits
    '९८४५० १२३४५', // Devanagari digits
    '９８４５０１２３４５', // Fullwidth digits
  ]) {
    const res = validateCohortAlias(phoneAlias);
    assert.equal(res.ok, false, `Expected phone alias "${phoneAlias}" to fail`);
    if (!res.ok) assert.equal(res.code, 'phone');
  }

  // Localized error messages
  const knErr = validateCohortAlias('9845012345', 'kn');
  assert.equal(knErr.ok, false);
  if (!knErr.ok) assert.equal(knErr.message, COHORT_COPY.kn.alias.errors.phone);

  const hiErr = validateCohortAlias('kid@school.example', 'hi');
  assert.equal(hiErr.ok, false);
  if (!hiErr.ok) assert.equal(hiErr.message, COHORT_COPY.hi.alias.errors.email);
});

test('validateCohortReportDraft validates reason and note length/control chars', () => {
  for (const reason of COHORT_REPORT_REASONS) {
    const ok = validateCohortReportDraft({ reason, note: '   ' });
    assert.equal(ok.ok, true);
  }

  const badReason = validateCohortReportDraft({ reason: 'not_a_reason' });
  assert.equal(badReason.ok, false);
  if (!badReason.ok) assert.equal(badReason.field, 'reason');

  const tooLong = validateCohortReportDraft({
    reason: 'other',
    note: 'अ'.repeat(MAX_COHORT_REPORT_NOTE_GRAPHEMES + 1),
  });
  assert.equal(tooLong.ok, false);
  if (!tooLong.ok) assert.equal(tooLong.field, 'note');

  const ctrl = validateCohortReportDraft({
    reason: 'harassment',
    note: 'Bad\u202Enote',
  });
  assert.equal(ctrl.ok, false);
  if (!ctrl.ok) assert.equal(ctrl.field, 'note');
});

test('buildCohortScopeKey changes on account, cohort, revocation, or pilot toggle', () => {
  const base = buildCohortScopeKey({
    scopeKey: 'acct-a',
    cohortId: 'c1',
    enrollmentState: 'authorized',
    schoolPilotEnabled: true,
  });
  assert.equal(base, 'acct-a\0c1\0authorized\0true');

  assert.notEqual(
    base,
    buildCohortScopeKey({
      scopeKey: 'acct-b',
      cohortId: 'c1',
      enrollmentState: 'authorized',
      schoolPilotEnabled: true,
    }),
  );
  assert.notEqual(
    base,
    buildCohortScopeKey({
      scopeKey: 'acct-a',
      cohortId: 'c2',
      enrollmentState: 'authorized',
      schoolPilotEnabled: true,
    }),
  );
  assert.notEqual(
    base,
    buildCohortScopeKey({
      scopeKey: 'acct-a',
      cohortId: 'c1',
      enrollmentState: 'consent_withdrawn',
      schoolPilotEnabled: true,
    }),
  );
  assert.notEqual(
    base,
    buildCohortScopeKey({
      scopeKey: 'acct-a',
      cohortId: 'c1',
      enrollmentState: 'authorized',
      schoolPilotEnabled: false,
    }),
  );
});

test('SSR renders all 6 enrollment states accurately with safe exit always enabled', () => {
  for (const state of COHORT_ENROLLMENT_STATES) {
    const html = renderCohortHtml(`{
      enrollmentState: ${JSON.stringify(state)},
      role: 'minor_learner',
      serverAttested: true,
      schoolPilotEnabled: true,
      capabilities: ${JSON.stringify(allCapsEnabled())},
      expiresLabel: '2027-03-31',
    }`);

    assert.match(html, new RegExp(`data-enrollment-state="${state}"`));
    assert.match(html, new RegExp(COHORT_COPY.en.states[state].badge));
    assert.match(html, /data-safe-exit="true"/);
    assert.match(html, /Return to local reading/);
    assertNoNestedInteractiveElements(html);

    if (state === 'authorized') {
      assert.match(html, />Enter cohort</);
      assert.match(html, />Private study alias</);
      assert.match(html, />Withdraw consent</);
    } else {
      assert.doesNotMatch(html, />Enter cohort</);
    }

    if (state === 'pending') {
      assert.match(html, />Cancel enrollment</);
      assert.match(html, />Private study alias</);
    }

    if (state === 'consent_withdrawn' || state === 'suspended' || state === 'denied') {
      assert.match(html, /role="alert"/);
    }

    if (state === 'suspended' || state === 'consent_withdrawn') {
      assert.match(html, /Report \/ Get help/);
      assert.match(html, /Escalate to moderator/);
    }
  }
});

test('SSR blocks cohort entry when schoolPilotEnabled is false even when authorized', () => {
  const html = renderCohortHtml(`{
    enrollmentState: 'authorized',
    role: 'minor_learner',
    serverAttested: true,
    schoolPilotEnabled: false,
    capabilities: ${JSON.stringify(allCapsEnabled())},
  }`);

  assert.match(html, /data-pilot-disabled="true"/);
  assert.match(html, /School pilot access is currently turned off/);
  assert.doesNotMatch(html, />Enter cohort</);
  assert.doesNotMatch(html, />Private study alias</);
  assert.match(html, />Withdraw consent</);
  assert.match(html, /data-safe-exit="true"/);
  assertNoNestedInteractiveElements(html);
});

test('SSR renders wrong-role denial and never leaks self-claimed email/class/role', () => {
  const html = renderCohortHtml(`{
    enrollmentState: 'authorized',
    role: 'unknown_age',
    serverAttested: true,
    schoolPilotEnabled: true,
    capabilities: ${JSON.stringify(allCapsEnabled())},
    selfClaimed: {
      role: 'school_moderator',
      className: 'SecretClass-9Z',
      email: 'fake.child@school.example',
    },
  }`);

  assert.match(html, /data-role-denied="true"/);
  assert.match(html, /role="alert"/);
  assert.doesNotMatch(html, /SecretClass-9Z/);
  assert.doesNotMatch(html, /fake\.child@school\.example/);
  assert.doesNotMatch(html, />Enter cohort</);
  assert.doesNotMatch(html, />Private study alias</);
  assert.match(html, /data-safe-exit="true"/);
  assertNoNestedInteractiveElements(html);
});

test('SSR renders multilingual copy in en, kn, and hi with zero legal certification claims', () => {
  const languages: CohortLanguage[] = ['en', 'kn', 'hi'];
  for (const lang of languages) {
    const copy = getCohortCopy(lang);
    const html = renderCohortHtml(`{
      language: ${JSON.stringify(lang)},
      enrollmentState: 'suspended',
      role: 'guardian',
      serverAttested: true,
      schoolPilotEnabled: true,
      capabilities: ${JSON.stringify(allCapsEnabled())},
    }`);

    assert.match(html, new RegExp(`lang="${lang}"`));
    assert.ok(html.includes(copy.title), `Missing title for ${lang}`);
    assert.ok(html.includes(copy.states.suspended.badge), `Missing suspended badge for ${lang}`);
    assert.ok(html.includes(copy.actions.safeExitButton), `Missing safe exit for ${lang}`);
    assert.ok(html.includes(copy.safety.openReportButton), `Missing report button for ${lang}`);
    assert.ok(html.includes(copy.safety.openEscalateButton), `Missing escalate button for ${lang}`);
    assert.ok(html.includes(copy.noSelfClaimNotice.title), `Missing no-self-claim notice for ${lang}`);
    assert.equal(formatCohortRoleLabel('guardian', lang), copy.enrollmentMeta.roleNames.guardian);
    assertNoNestedInteractiveElements(html);
  }
});

test('SSR respects busy guards and shows honest retry/error states without implying success', () => {
  const htmlBusy = renderCohortHtml(`{
    enrollmentState: 'authorized',
    role: 'minor_learner',
    serverAttested: true,
    schoolPilotEnabled: true,
    capabilities: ${JSON.stringify(allCapsEnabled())},
    busy: {
      entering: true,
      updatingAlias: true,
      withdrawing: true,
      reporting: true,
      escalating: true,
      exiting: true,
    },
  }`);

  assert.match(htmlBusy, /Opening cohort…/);
  assert.match(htmlBusy, /Saving…/);
  assert.match(htmlBusy, /Returning…/);
  assert.match(htmlBusy, /disabled=""/);
  assertNoNestedInteractiveElements(htmlBusy);

  const htmlError = renderCohortHtml(`{
    enrollmentState: 'expired',
    role: 'minor_learner',
    serverAttested: true,
    schoolPilotEnabled: true,
    capabilities: ${JSON.stringify(allCapsEnabled())},
    actionStatus: {
      kind: 'enrollment',
      status: 'failed',
      message: 'Network timeout while submitting request.',
    },
  }`);

  assert.match(htmlError, /Network timeout while submitting request\./);
  assert.match(htmlError, />Retry</);
  assert.match(htmlError, /role="alert"/);
  assertNoNestedInteractiveElements(htmlError);

  const htmlWithdrawPending = renderCohortHtml(`{
    enrollmentState: 'authorized',
    role: 'minor_learner',
    serverAttested: true,
    schoolPilotEnabled: true,
    capabilities: ${JSON.stringify(allCapsEnabled())},
    actionStatus: {
      kind: 'withdrawal',
      status: 'pending',
    },
  }`);
  assert.match(htmlWithdrawPending, /waiting for server confirmation/i);
  assert.match(htmlWithdrawPending, /data-enrollment-state="authorized"/);
  assertNoNestedInteractiveElements(htmlWithdrawPending);

  const htmlAliasFailed = renderCohortHtml(`{
    enrollmentState: 'pending',
    role: 'minor_learner',
    serverAttested: true,
    schoolPilotEnabled: true,
    currentAlias: 'Leaf26',
    capabilities: ${JSON.stringify(allCapsEnabled())},
    actionStatus: {
      kind: 'alias',
      status: 'failed',
      message: 'Alias could not be saved right now.',
    },
  }`);
  assert.match(htmlAliasFailed, /Alias could not be saved right now\./);
  assert.match(htmlAliasFailed, />Retry</);
  assert.match(htmlAliasFailed, /role="alert"/);
  assertNoNestedInteractiveElements(htmlAliasFailed);
});

test('component contract enforces two-step confirmation, Escape handling, opaque reporterRef sanitization, and scopeKey remounting', () => {
  const tsx = readFileSync(
    path.join(repoRoot, 'components/cohort-view/cohort-view.tsx'),
    'utf8',
  );
  assert.match(tsx, /role="alertdialog"/);
  assert.match(tsx, /event\.key === 'Escape'/);
  assert.match(tsx, /buildCohortScopeKey\(/);
  assert.match(tsx, /<CohortWorkspace key=\{resetKey\}/);
  assert.match(tsx, /sanitizeOpaqueRef\(reporterRef\)/);
  assert.match(tsx, /cancel_enrollment/);
  assert.match(tsx, /withdraw_consent/);
  assert.match(tsx, /onExitToLocalReading/);
});

test('static safety checks: zero Supabase imports, zero cross-branch imports, zero legal certification claims, zero rosters/DMs', () => {
  const files = [
    'lib/cohort-view/index.ts',
    'lib/cohort-view/i18n.ts',
    'components/cohort-view/index.ts',
    'components/cohort-view/cohort-view.tsx',
    'components/cohort-view/cohort-view.module.css',
  ];

  const forbiddenSourcePatterns: readonly [string, RegExp][] = [
    ['supabase import', /@supabase|supabase-js|lib\/supabase/i],
    ['cross-branch import', /room-moderation|cohort-safety|moderation-queue/i],
    ['legal certification claim', /\b(?:COPPA|DPDP|GDPR|FERPA)\b|\b(?:legally certified|fully compliant|compliance certified)\b/i],
    ['direct message link', /href=["'][^"']*\/(?:dm|direct-message|messages|adult-room|roster)/i],
  ];

  for (const rel of files) {
    const content = readFileSync(path.join(repoRoot, rel), 'utf8');
    for (const [label, pattern] of forbiddenSourcePatterns) {
      assert.doesNotMatch(content, pattern, `Forbidden ${label} found in ${rel}`);
    }
  }

  // Also ensure CSS honors Paper & Night tokens, 16px inputs, >=44px targets, focus-visible, reduced motion, overflow-wrap.
  const css = readFileSync(
    path.join(repoRoot, 'components/cohort-view/cohort-view.module.css'),
    'utf8',
  );
  assert.match(css, /var\(--sheet\)/);
  assert.match(css, /var\(--primary\)/);
  assert.match(css, /var\(--clay\)/);
  assert.match(css, /font-size:\s*1rem/);
  assert.match(css, /min-height:\s*4[468]px/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /overflow-wrap:\s*anywhere/);
  assert.match(css, /var\(--tools\)/);
});
