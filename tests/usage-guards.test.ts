import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createMemoryUsageStore,
  createSupabaseUsageStore,
  sanitizeUsageEvent,
  type UsagePolicy,
} from '../lib/server/usage';
import { available, chargeAsync, guard, isPaidDisabled, reply } from '../lib/server/sarvam';

const policy: UsagePolicy = {
  bucket: 'test-bucket',
  hourlyUnits: 3,
  perMinuteLimit: 4,
  maxConcurrent: 2,
  leaseTtlMs: 1000,
};

function makeLocalRequest(path = '/api/explain') {
  return new Request(`http://localhost:3000${path}`, {
    method: 'POST',
    headers: {
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'sec-fetch-site': 'same-origin',
      'x-pustakflow': '1',
    },
  });
}

function restoreEnv(
  t: import('node:test').TestContext,
  keys: string[],
) {
  const snapshot = new Map<string, string | undefined>();
  for (const key of keys) snapshot.set(key, process.env[key]);
  t.after(() => {
    for (const [key, value] of snapshot.entries()) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

test('two concurrent workers share atomic budget and cannot overspend the final unit', async () => {
  const store = createMemoryUsageStore();
  const now = 1_700_000_000_000;

  assert.equal((await store.consume(policy, 2, now)).allowed, true);
  // Two workers race for the last 1 unit.
  const [workerA, workerB] = await Promise.all([
    store.consume(policy, 1, now + 10),
    store.consume(policy, 1, now + 10),
  ]);
  const allowedCount = [workerA, workerB].filter((r) => r.allowed).length;
  const denied = [workerA, workerB].find((r) => !r.allowed);
  assert.equal(allowedCount, 1);
  assert.equal(denied?.reason, 'hourly');

  // After 1 hour elapses, window rolls over cleanly.
  const rolled = await store.consume(policy, 1, now + 3_600_001);
  assert.equal(rolled.allowed, true);
});

test('concurrency leases cap in-flight calls and expire automatically after worker crash', async () => {
  const store = createMemoryUsageStore();
  const now = 1_700_000_000_000;

  const r1 = await store.reserve(policy, now);
  const r2 = await store.reserve(policy, now);
  const r3 = await store.reserve(policy, now);
  assert.equal(r1.allowed, true);
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, false);
  assert.equal(r3.reason, 'concurrent');

  // Simulate worker crash: lease TTL passes and capacity returns.
  const r4 = await store.reserve(policy, now + policy.leaseTtlMs + 1);
  assert.equal(r4.allowed, true);
  if (r4.allowed) await store.release(r4.lease.id);
  const snap = await store.snapshot(policy.bucket, now + policy.leaseTtlMs + 2);
  assert.equal(snap.activeConcurrent, 0);
});

test('kill switch PUSTAKFLOW_DISABLE_PAID=1 disables paid routes immediately', async (t) => {
  restoreEnv(t, ['SARVAM_API_KEY', 'PUSTAKFLOW_DISABLE_PAID']);
  process.env.SARVAM_API_KEY = 'isolated-test-key';
  process.env.PUSTAKFLOW_DISABLE_PAID = '1';

  assert.equal(isPaidDisabled(), true);
  assert.match(available() ?? '', /paused/i);

  const res = await guard(makeLocalRequest(), async () => reply({ ok: true }));
  assert.equal(res.status, 503);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

test('foreign origin fails closed before spending any budget', async (t) => {
  restoreEnv(t, ['SARVAM_API_KEY', 'PUSTAKFLOW_ALLOW_HOSTED']);
  process.env.SARVAM_API_KEY = 'isolated-test-key';
  delete process.env.PUSTAKFLOW_ALLOW_HOSTED;

  const foreign = new Request('http://localhost:3000/api/explain', {
    method: 'POST',
    headers: {
      host: 'localhost:3000',
      origin: 'https://evil.example',
      'sec-fetch-site': 'same-origin',
      'x-pustakflow': '1',
    },
  });
  let ran = false;
  const res = await guard(foreign, async () => {
    ran = true;
    return reply({ ok: true });
  });
  assert.equal(res.status, 403);
  assert.equal(ran, false);
});

test('sanitizeUsageEvent strips secrets, document text, and unexpected properties', () => {
  const dirty = {
    route: '/api/explain?secret=123',
    status: 200,
    units: 1,
    durationMs: 42.6,
    prompt: 'private textbook paragraph',
    apiKey: 'secret-key',
  } as Record<string, unknown>;

  const safe = sanitizeUsageEvent(dirty as { route: string; status: number });
  assert.equal('prompt' in safe, false);
  assert.equal('apiKey' in safe, false);
  assert.equal(safe.status, 200);
  assert.equal(safe.durationMs, 43);
  assert.equal(safe.route.includes('?'), false);
});

test('supabase usage store calls atomic RPCs and fails closed on backend error', async () => {
  const seenUrls: string[] = [];
  const okStore = createSupabaseUsageStore(
    { url: 'https://dev.supabase.co', serviceRoleKey: 'srv-only' },
    async (url, init) => {
      seenUrls.push(String(url));
      const headers = new Headers(init?.headers);
      assert.equal(headers.get('apikey'), 'srv-only');
      if (String(url).endsWith('pf_reserve_usage')) {
        return Response.json({ allowed: true, leaseId: 'lease-1', expiresAt: 999999 });
      }
      if (String(url).endsWith('pf_consume_usage')) {
        return Response.json({ allowed: false, reason: 'hourly', remainingHourly: 0, retryAfterSeconds: 300 });
      }
      return new Response('', { status: 204 });
    },
  );

  const res = await okStore.reserve(policy, 100);
  assert.equal(res.allowed, true);
  if (res.allowed) await okStore.release(res.lease.id);
  const consume = await okStore.consume(policy, 1, 100);
  assert.equal(consume.allowed, false);
  assert.equal(consume.reason, 'hourly');
  assert.equal(seenUrls.length, 3);

  const downStore = createSupabaseUsageStore(
    { url: 'https://dev.supabase.co', serviceRoleKey: 'srv-only' },
    async () => new Response('down', { status: 500 }),
  );
  const failed = await downStore.reserve(policy, 100);
  assert.equal(failed.allowed, false);
  assert.equal(failed.reason, 'backend-unavailable');
});

test('chargeAsync uses configured limits and rejects overspend with 429', async (t) => {
  restoreEnv(t, ['PUSTAKFLOW_HOURLY_UNITS', 'PUSTAKFLOW_USAGE_BACKEND']);
  process.env.PUSTAKFLOW_HOURLY_UNITS = '2';
  delete process.env.PUSTAKFLOW_USAGE_BACKEND;

  const bucket = 'test-async-' + Date.now();
  await chargeAsync(2, bucket);
  await assert.rejects(
    () => chargeAsync(1, bucket),
    (err: unknown) =>
      err instanceof Error && 'status' in err && (err as { status: number }).status === 429,
  );
});
