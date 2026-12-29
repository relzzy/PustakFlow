import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import nextConfig from '../next.config';
import { available, Problem, readBoundedJson, sarvam } from '../lib/server/sarvam';
import { createMemoryUsageStore } from '../lib/server/usage';
import { buildStudyPlan } from '../lib/study-plan';
import { splitTextIntoSections, trimToWordBoundary, WHOLE_DOC_PAGES_PER_BATCH } from '../lib/whole-doc-study';

function read(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

function restoreEnv(t: import('node:test').TestContext, keys: string[]) {
  const prev = new Map<string, string | undefined>();
  for (const k of keys) prev.set(k, process.env[k]);
  t.after(() => {
    for (const [k, v] of prev.entries()) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
}

test('next.config.ts sets hardened HTTP security headers globally', async () => {
  assert.equal(typeof nextConfig.headers, 'function');
  const rules = await nextConfig.headers!();
  const root = rules.find((r) => r.source === '/(.*)');
  assert.ok(root, 'expected global /(.*) header rule');
  const map = new Map(root.headers.map((h) => [h.key.toLowerCase(), h.value]));
  assert.equal(map.get('x-content-type-options'), 'nosniff');
  assert.equal(map.get('x-frame-options'), 'DENY');
  assert.equal(map.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.match(map.get('permissions-policy') ?? '', /camera=\(\)/);
  assert.match(map.get('permissions-policy') ?? '', /geolocation=\(\)/);
  assert.match(map.get('permissions-policy') ?? '', /microphone=\(self\)/);
});

test('available() returns plain-English messages without leaking env vars or file names', (t) => {
  restoreEnv(t, ['SARVAM_API_KEY', 'PUSTAKFLOW_DISABLE_PAID', 'PUSTAKFLOW_ALLOW_HOSTED', 'PUSTAKFLOW_ALLOWED_ORIGIN', 'NODE_ENV']);
  delete process.env.PUSTAKFLOW_DISABLE_PAID;
  delete process.env.SARVAM_API_KEY;
  const missingKey = available() ?? '';
  assert.ok(missingKey.length > 0);
  assert.doesNotMatch(missingKey, /SARVAM_API_KEY|\.env\.local|PUSTAKFLOW_/);

  process.env.SARVAM_API_KEY = 'isolated-test-key';
  (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
  delete process.env.PUSTAKFLOW_ALLOW_HOSTED;
  const notHosted = available() ?? '';
  assert.ok(notHosted.length > 0);
  assert.doesNotMatch(notHosted, /PUSTAKFLOW_ALLOW_HOSTED|PUSTAKFLOW_ALLOWED_ORIGIN|\.env\.local/);

  process.env.PUSTAKFLOW_ALLOW_HOSTED = '1';
  delete process.env.PUSTAKFLOW_ALLOWED_ORIGIN;
  const noOrigins = available() ?? '';
  assert.ok(noOrigins.length > 0);
  assert.doesNotMatch(noOrigins, /PUSTAKFLOW_ALLOWED_ORIGIN|\.env\.local/);
});

test('sarvam() accepts an optional per-call timeout override and defaults safely', async (t) => {
  restoreEnv(t, ['SARVAM_API_KEY']);
  process.env.SARVAM_API_KEY = 'isolated-test-key';
  const origFetch = globalThis.fetch;
  let capturedSignal: AbortSignal | undefined;
  globalThis.fetch = async (_url, init) => {
    capturedSignal = init?.signal as AbortSignal | undefined;
    return Response.json({ ok: true });
  };
  t.after(() => {
    globalThis.fetch = origFetch;
  });

  const controller = new AbortController();
  const data = await sarvam('v2/chat/completions', controller.signal, '{}', undefined, undefined, 45000);
  assert.deepEqual(data, { ok: true });
  assert.ok(capturedSignal);
  assert.equal(capturedSignal.aborted, false);

  const lessonSrc = read('lib/server/lesson.ts');
  assert.match(lessonSrc, /isBatch\s*\?\s*45000\s*:\s*30000/);
});

test('readBoundedJson rejects oversized bodies with 413 and malformed JSON with 400', async () => {
  const ok = new Request('http://localhost/api/test', {
    method: 'POST',
    body: JSON.stringify({ hello: 'world' }),
    headers: { 'content-type': 'application/json' },
  });
  assert.deepEqual(await readBoundedJson(ok, 1024), { hello: 'world' });

  const tooBigHeader = new Request('http://localhost/api/test', {
    method: 'POST',
    body: JSON.stringify({ a: 'x'.repeat(200) }),
    headers: { 'content-type': 'application/json', 'content-length': '5000' },
  });
  await assert.rejects(
    () => readBoundedJson(tooBigHeader, 128),
    (err: unknown) => err instanceof Problem && err.status === 413,
  );

  // Streaming body without Content-Length header is still capped.
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(new TextEncoder().encode('{"x":"' + 'a'.repeat(500) + '"}'));
      c.close();
    },
  });
  const chunked = new Request('http://localhost/api/test', {
    method: 'POST',
    body: stream,
    headers: { 'content-type': 'application/json' },
    duplex: 'half',
  } as RequestInit);
  await assert.rejects(
    () => readBoundedJson(chunked, 128),
    (err: unknown) => err instanceof Problem && err.status === 413,
  );

  const badJson = new Request('http://localhost/api/test', {
    method: 'POST',
    body: '{not valid json',
    headers: { 'content-type': 'application/json' },
  });
  await assert.rejects(
    () => readBoundedJson(badJson, 128),
    (err: unknown) => err instanceof Problem && err.status === 400,
  );
});

test('memory usage store sweeps abandoned minuteHits buckets during prune()', async () => {
  const store = createMemoryUsageStore();
  const base = 1_700_000_000_000;
  for (let i = 0; i < 20; i++) {
    const r = await store.reserve(
      { bucket: `guest-${i}`, hourlyUnits: 5, perMinuteLimit: 5, maxConcurrent: 2, leaseTtlMs: 1000 },
      base,
    );
    assert.equal(r.allowed, true);
    if (r.allowed) await store.release(r.lease.id);
  }
  // Advance past 60s so sweep runs and drops expired minuteHits keys.
  const after = await store.snapshot('guest-0', base + 65_000);
  assert.equal(after.minuteCalls, 0);

  const src = read('lib/server/usage/store.ts');
  assert.match(src, /minuteHits\.delete\(/);
});

test('study-plan does not mark past examDate as isSameDayExam', () => {
  const past = buildStudyPlan({
    documents: [{ id: 'd1', title: 'Notes', kind: 'Notes', wordCount: 500 }],
    startDate: '2026-12-26',
    examDate: '2026-12-20',
    hoursPerDay: 2,
    examTomorrow: false,
  });
  assert.equal(past.isSameDayExam, false);
  assert.equal(past.daysUntilExam, 0);

  const sameDay = buildStudyPlan({
    documents: [{ id: 'd1', title: 'Notes', kind: 'Notes', wordCount: 500 }],
    startDate: '2026-12-26',
    examDate: '2026-12-26',
    hoursPerDay: 2,
    examTomorrow: false,
  });
  assert.equal(sameDay.isSameDayExam, true);
});

test('whole-doc-study splits single-newline huge TXT into batchable sections and trims Indic safely', () => {
  const lines = Array.from({ length: 1200 }, (_, i) => `Line ${i + 1}: ` + 'notes '.repeat(20)).join('\n');
  const sections = splitTextIntoSections(lines);
  assert.ok(sections.length > WHOLE_DOC_PAGES_PER_BATCH, `expected >50 sections, got ${sections.length}`);
  assert.equal(sections[0].page, 1);
  assert.ok(sections[0].blockId.startsWith('s'));
  assert.ok(sections.every((s) => s.text.length > 0 && s.text.length <= 4000));

  // Wall-of-text without any newlines still splits into <=4000 char chunks.
  const wall = 'शब्द '.repeat(2000).trim();
  const wallSections = splitTextIntoSections(wall);
  assert.ok(wallSections.length >= 2);
  assert.ok(wallSections.every((s) => s.text.length <= 4000));

  // Indic combining marks (Devanagari/Kannada) are never orphaned mid-grapheme.
  const hindi = 'विज्ञान'.repeat(10);
  const trimmed = trimToWordBoundary(hindi, 4);
  assert.ok(trimmed.length <= 4);
  // Must not end with a trailing virama/halant or start cut at a combining mark.
  assert.equal(/[\u094D\u0CCD]$/.test(trimmed), false);
  const kannada = 'ಕನ್ನಡದ'.repeat(10);
  const kTrimmed = trimToWordBoundary(kannada, 5);
  assert.ok(kTrimmed.length <= 5);
  assert.equal(/[\u0CCD]$/.test(kTrimmed), false);
});

test('route and client static guards enforce bounded reads, 501 moderation, abort cleanup, and safe refs', () => {
  // Unauthenticated GET /api/smriti hides internal flags and roomsDecision.
  const smritiRoute = read('app/api/smriti/route.ts');
  assert.match(smritiRoute, /getVerifiedServerUser\(\)/);
  assert.match(smritiRoute, /if \(!user\)/);

  // Guest IP parsing handles comma-separated x-vercel-forwarded-for.
  const guestSrc = read('lib/server/smriti/guest.ts');
  assert.match(guestSrc, /split\(','\)\[0\]\?\.trim\(\)/);

  // Attachment upload enforces Content-Length and streaming cap before formData().
  const uploadSrc = read('app/api/rooms/[roomId]/attachments/upload/route.ts');
  assert.match(uploadSrc, /MAX_MULTIPART_BYTES/);
  assert.match(uploadSrc, /bounded\(request, MAX_MULTIPART_BYTES\)/);
  assert.doesNotMatch(uploadSrc, /await request\.formData\(\)/);

  // Moderation route returns 501 for unimplemented actions instead of faking 200.
  const modSrc = read('app/api/rooms/[roomId]/moderation/route.ts');
  assert.match(modSrc, /intent\.action !== 'set_slow_mode'/);
  assert.match(modSrc, /status:\s*501/);

  // All owned JSON API routes use readBoundedJson instead of raw request.json().
  for (const rel of [
    'app/api/rooms/[roomId]/messages/route.ts',
    'app/api/rooms/[roomId]/cursor/route.ts',
    'app/api/rooms/[roomId]/report/route.ts',
    'app/api/rooms/[roomId]/moderation/route.ts',
    'app/api/rooms/join/route.ts',
    'app/api/account/route.ts',
    'app/api/progress/route.ts',
    'app/api/cohorts/[cohortId]/route.ts',
  ]) {
    const src = read(rel);
    assert.match(src, /readBoundedJson\(/, `${rel} should use readBoundedJson`);
    assert.doesNotMatch(src, /request\.json\(\)/, `${rel} must not use unbounded request.json()`);
  }

  // Rooms pilot host fixes: keyed reset, retry attachmentIds, broadcast catch, share refresh, poll guard.
  const roomsHost = read('components/integration/rooms-pilot-host.tsx');
  assert.match(roomsHost, /<RoomsPilotHostInner key=\{scope\}/);
  assert.match(roomsHost, /pendingAttachmentIdsRef/);
  assert.match(roomsHost, /channelRef\.current\.send[\s\S]*?\.catch\(/);
  assert.match(roomsHost, /await fetchMessages\(checked\.payload\.roomId\)/);
  assert.match(roomsHost, /let inFlight = false/);
  assert.match(roomsHost, /pollController\?\.abort\(\)/);

  // Today host uses scopeRef in async review handlers.
  const todayHost = read('components/integration/today-host.tsx');
  assert.match(todayHost, /scopeRef\.current/);
  assert.doesNotMatch(todayHost, /if \(opScope === scope\)/);

  // lib/pdf.ts removes abort listener in finally.
  const pdfSrc = read('lib/pdf.ts');
  assert.match(pdfSrc, /signal\.removeEventListener\('abort', release\)/);

  // lib/study-plan.ts has no dead emergency ternary.
  const planSrc = read('lib/study-plan.ts');
  assert.doesNotMatch(planSrc, /emergency \? est\.minutes : est\.minutes/);
});
