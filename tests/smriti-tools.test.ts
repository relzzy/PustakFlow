import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PLATFORM_FLAGS,
  PLATFORM_FEATURES,
  resolveFeatureStatuses,
} from '../lib/platform/catalog';
import { questionIntent } from '../lib/smriti-companion/search';
import {
  isSafeInternalRoute,
  parseModelToolCalls,
  sanitizeToolCalls,
  type SmritiPlatformContext,
} from '../lib/smriti-tools';
import { answerPlatformLocally } from '../lib/smriti-tools/fallback';

const baseContext: SmritiPlatformContext = {
  signedIn: true,
  displayName: 'Relzzy',
  language: 'en',
  tracks: ['Student · College · B.E./B.Tech · Computer Science'],
  hasSchoolTrack: false,
  documentCount: 1,
  documents: [{ id: 'doc-dbms', title: 'unit 1 - chapter 3-dbms', kind: 'PDF' }],
  currentPath: '/',
  appearance: { theme: 'night', font: 'Serif', size: 0, spacing: 'Regular', width: 'Medium' },
  studyPlan: { examDate: '2027-01-10', hoursPerDay: 2, examTomorrow: false, daysLeft: 14 },
};

test('platform intent catches live chat, status, navigation, and settings questions without stealing document searches', () => {
  for (const [q, expected] of [
    ['where is the live chat to talk to people in my similar track', 'platform'],
    ['open rooms', 'platform'],
    ['switch to dark mode', 'platform'],
    ['turn on emergency sprint', 'platform'],
    ['enable live rooms', 'platform'],
    ['what features are enabled?', 'platform'],
    ['set study hours to 3', 'platform'],
    ['change language to hindi', 'platform'],
    ['call me Priya', 'platform'],
    ['Explain the study plan in my notes', 'search'],
    ['Find rooms in my PDF', 'search'],
    ['What causes evaporation?', 'search'],
  ] as const) {
    assert.equal(questionIntent(q), expected, q);
  }
});

test('local platform assistant answers live chat question accurately with live status and school-track safety', () => {
  const offRes = answerPlatformLocally(
    'where is the live chat to talk to people in my similar track',
    baseContext,
    DEFAULT_PLATFORM_FLAGS,
  );
  assert.match(offRes.answer, /Rooms \(\/rooms\)/);
  assert.doesNotMatch(offRes.answer, /PUSTAKFLOW_/);
  assert.match(offRes.answer, /aren’t open right now/);
  assert.match(offRes.answer, /Computer Science/);
  assert.ok(offRes.toolCalls.some((c) => c.tool === 'navigate' && c.route === '/rooms'));

  const onRes = answerPlatformLocally(
    'where is the live chat to talk to people in my similar track',
    { ...baseContext, roomsSummary: { joinedCount: 2, availableCount: 1, sampleTitles: ['DBMS'] } },
    { ...DEFAULT_PLATFORM_FLAGS, rooms: true },
  );
  assert.match(onRes.answer, /Study rooms are open/);
  assert.match(onRes.answer, /2 joined/);

  const schoolRes = answerPlatformLocally(
    'where is the live chat for cbse class 10',
    { ...baseContext, tracks: ['Student · School · CBSE · Class 10'], hasSchoolTrack: true },
    DEFAULT_PLATFORM_FLAGS,
  );
  assert.doesNotMatch(schoolRes.answer, /PUSTAKFLOW_/);
  assert.match(schoolRes.answer, /separate/);
});

test('client mutation commands emit validated tools and server flags are reported honestly', () => {
  const dark = answerPlatformLocally('switch to dark mode', baseContext, DEFAULT_PLATFORM_FLAGS);
  assert.deepEqual(dark.toolCalls, [{ tool: 'set_appearance', theme: 'night' }]);

  const lang = answerPlatformLocally('change language to hindi', baseContext, DEFAULT_PLATFORM_FLAGS);
  assert.deepEqual(lang.toolCalls, [{ tool: 'set_language', language: 'hi' }]);

  const hours = answerPlatformLocally('set study hours to 3.2', baseContext, DEFAULT_PLATFORM_FLAGS);
  assert.deepEqual(hours.toolCalls, [{ tool: 'update_study_plan', hoursPerDay: 3 }]);

  const toggleServer = answerPlatformLocally(
    'enable live rooms',
    baseContext,
    DEFAULT_PLATFORM_FLAGS,
  );
  assert.ok(
    toggleServer.toolCalls.some(
      (c) =>
        c.tool === 'report_server_flag' &&
        c.envVar === 'PUSTAKFLOW_ROOMS_ENABLED' &&
        c.currentState === 'off',
    ),
  );
});

test('route allowlist and model tool parser reject unsafe or malformed tool calls', () => {
  const docIds = new Set(['doc-dbms']);
  assert.equal(isSafeInternalRoute('/rooms', docIds), true);
  assert.equal(isSafeInternalRoute('/read/doc-dbms', docIds), true);
  assert.equal(isSafeInternalRoute('/read/other-doc', docIds), false);
  assert.equal(isSafeInternalRoute('https://evil.example', docIds), false);
  assert.equal(isSafeInternalRoute('//evil.example', docIds), false);
  assert.equal(isSafeInternalRoute('javascript:alert(1)', docIds), false);

  const parsed = parseModelToolCalls([
    {
      tool: 'navigate',
      route: 'https://evil.example',
      label: 'Bad',
      auto: true,
      theme: null,
      font: null,
      size: null,
      spacing: null,
      width: null,
      language: null,
      examDate: null,
      hoursPerDay: null,
      examTomorrow: null,
      displayName: null,
      featureId: null,
      envVar: null,
      desiredState: null,
      currentState: null,
      explanation: null,
    },
    {
      tool: 'set_appearance',
      route: null,
      label: null,
      auto: null,
      theme: 'paper',
      font: null,
      size: null,
      spacing: null,
      width: null,
      language: null,
      examDate: null,
      hoursPerDay: null,
      examTomorrow: null,
      displayName: null,
      featureId: null,
      envVar: null,
      desiredState: null,
      currentState: null,
      explanation: null,
    },
  ]);
  const sanitized = sanitizeToolCalls(parsed, baseContext);
  assert.deepEqual(sanitized, [{ tool: 'set_appearance', theme: 'paper' }]);
});

test('feature catalog resolves live server statuses with minors locked off', () => {
  assert.ok(PLATFORM_FEATURES.length >= 10);
  const statuses = resolveFeatureStatuses({ ...DEFAULT_PLATFORM_FLAGS, rooms: true });
  const rooms = statuses.find((s) => s.id === 'live-rooms');
  const minor = statuses.find((s) => s.id === 'minor-cloud-personalization');
  assert.equal(rooms?.status, 'on');
  assert.equal(minor?.status, 'locked');
});
