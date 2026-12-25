import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { available, charge, guard, reply, withSession } from '../lib/server/sarvam';
import { parseRequest, signTicket, verifyTicket } from '../lib/server/parse';
import { GET as availabilityGet } from '../app/api/availability/route';

type Limits = { calls: number[]; running: number; spending: number[] };
const runtime = globalThis as typeof globalThis & { pustakLimits?: Limits };

function withEnv(t: import('node:test').TestContext, overrides: Record<string, string | undefined>) {
  const prevEnv = new Map<string, string | undefined>();
  for (const [k, v] of Object.entries(overrides)) {
    prevEnv.set(k, process.env[k]);
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  const prevLimits = runtime.pustakLimits
    ? {
        calls: [...runtime.pustakLimits.calls],
        running: runtime.pustakLimits.running,
        spending: [...runtime.pustakLimits.spending],
      }
    : undefined;
  if (runtime.pustakLimits) {
    runtime.pustakLimits.calls.length = 0;
    runtime.pustakLimits.running = 0;
    runtime.pustakLimits.spending.length = 0;
  }
  t.after(() => {
    for (const [k, v] of prevEnv) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    if (runtime.pustakLimits && prevLimits) {
      runtime.pustakLimits.calls.splice(0, runtime.pustakLimits.calls.length, ...prevLimits.calls);
      runtime.pustakLimits.running = prevLimits.running;
      runtime.pustakLimits.spending.splice(
        0,
        runtime.pustakLimits.spending.length,
        ...prevLimits.spending,
      );
    }
  });
}

function makeRequest(headers: Record<string, string>, body?: BodyInit) {
  return new Request('https://pustakflow.vercel.app/api/parse', {
    method: 'POST',
    headers,
    body,
  });
}

test('production stays disabled by default and fails closed when origin allowlist is missing or invalid', async (t) => {
  withEnv(t, {
    SARVAM_API_KEY: 'isolated-test-key',
    NODE_ENV: 'production',
    PUSTAKFLOW_ALLOW_HOSTED: undefined,
    PUSTAKFLOW_ALLOWED_ORIGIN: undefined,
  });
  assert.match(available() ?? '', /disabled in production/i);

  process.env.PUSTAKFLOW_ALLOW_HOSTED = '1';
  assert.match(available() ?? '', /misconfigured/i);

  // Wildcards and non-HTTPS origins must never enable hosted mode.
  process.env.PUSTAKFLOW_ALLOWED_ORIGIN = '*,http://pustakflow.vercel.app,https://bad.app/path';
  assert.match(available() ?? '', /misconfigured/i);

  process.env.PUSTAKFLOW_ALLOWED_ORIGIN = 'https://pustakflow.vercel.app';
  assert.equal(available(), undefined);

  const avail = await (availabilityGet() as Response).json();
  assert.equal(avail.hosted, true);
  assert.equal(avail.error, undefined);
});

test('hosted mode allows exact HTTPS allowlisted origins behind proxy headers and rejects spoofed or foreign requests', async (t) => {
  withEnv(t, {
    SARVAM_API_KEY: 'isolated-test-key',
    NODE_ENV: 'production',
    PUSTAKFLOW_ALLOW_HOSTED: '1',
    PUSTAKFLOW_ALLOWED_ORIGIN: 'https://pustakflow.vercel.app, https://preview-1.vercel.app/',
  });

  const okReq = makeRequest({
    host: 'internal-node:3000',
    'x-forwarded-host': 'preview-1.vercel.app',
    'x-forwarded-for': '203.0.113.10',
    'x-vercel-id': 'bom1::abc123',
    forwarded: 'proto=https;host=preview-1.vercel.app',
    origin: 'https://preview-1.vercel.app',
    'sec-fetch-site': 'same-origin',
    'x-pustakflow': '1',
  });
  const okRes = await guard(okReq, async () => reply({ ok: true }));
  assert.equal(okRes.status, 200);

  const foreignOrigin = makeRequest({
    host: 'evil.example',
    origin: 'https://evil.example',
    'sec-fetch-site': 'same-origin',
    'x-pustakflow': '1',
  });
  assert.equal((await guard(foreignOrigin, async () => reply({ ok: true }))).status, 403);

  const hostMismatch = makeRequest({
    host: 'pustakflow.vercel.app',
    'x-forwarded-host': 'evil.example',
    origin: 'https://pustakflow.vercel.app',
    'sec-fetch-site': 'same-origin',
    'x-pustakflow': '1',
  });
  assert.equal((await guard(hostMismatch, async () => reply({ ok: true }))).status, 403);

  const missingHeader = makeRequest({
    host: 'pustakflow.vercel.app',
    origin: 'https://pustakflow.vercel.app',
    'sec-fetch-site': 'same-origin',
  });
  assert.equal((await guard(missingHeader, async () => reply({ ok: true }))).status, 403);

  const httpDowngrade = makeRequest({
    host: 'pustakflow.vercel.app',
    origin: 'http://pustakflow.vercel.app',
    'sec-fetch-site': 'same-origin',
    'x-pustakflow': '1',
  });
  assert.equal((await guard(httpDowngrade, async () => reply({ ok: true }))).status, 403);
});

test('loopback mode stays strict when PUSTAKFLOW_ALLOW_HOSTED is off', async (t) => {
  withEnv(t, {
    SARVAM_API_KEY: 'isolated-test-key',
    NODE_ENV: 'development',
    PUSTAKFLOW_ALLOW_HOSTED: undefined,
  });

  const proxied = makeRequest({
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'sec-fetch-site': 'same-origin',
    'x-pustakflow': '1',
    'x-vercel-id': 'bom1::abc123',
  });
  assert.equal((await guard(proxied, async () => reply({ ok: true }))).status, 403);

  const localRes = withSession(reply({ ok: true }));
  assert.doesNotMatch(localRes.headers.get('set-cookie') ?? '', /;\s*Secure/i);

  process.env.PUSTAKFLOW_ALLOW_HOSTED = '1';
  const hostedRes = withSession(reply({ ok: true }));
  assert.match(hostedRes.headers.get('set-cookie') ?? '', /;\s*Secure/i);
});

test('configurable hourly, per-minute, and concurrency caps work and invalid values fall back safely', async (t) => {
  withEnv(t, {
    SARVAM_API_KEY: 'isolated-test-key',
    NODE_ENV: 'production',
    PUSTAKFLOW_ALLOW_HOSTED: '1',
    PUSTAKFLOW_ALLOWED_ORIGIN: 'https://pustakflow.vercel.app',
    PUSTAKFLOW_HOURLY_UNITS: '25',
    PUSTAKFLOW_MAX_CONCURRENT: '1',
    PUSTAKFLOW_PER_MIN_LIMIT: '2',
  });

  assert.doesNotThrow(() => charge(25));
  assert.throws(() => charge(1), /Hourly usage limit reached/);

  process.env.PUSTAKFLOW_HOURLY_UNITS = '-5';
  assert.throws(() => charge(1), /Hourly usage limit reached/);

  const req = () =>
    makeRequest({
      host: 'pustakflow.vercel.app',
      origin: 'https://pustakflow.vercel.app',
      'sec-fetch-site': 'same-origin',
      'x-pustakflow': '1',
    });

  let release!: () => void;
  const blocker = new Promise<void>((resolve) => {
    release = resolve;
  });
  const first = guard(req(), async () => {
    await blocker;
    return reply({ ok: true });
  });
  const second = await guard(req(), async () => reply({ ok: true }));
  assert.equal(second.status, 429);
  release();
  assert.equal((await first).status, 200);

  // Per-minute limit is 2: 2 calls already recorded (first + second? Only allowed calls count).
  assert.equal((await guard(req(), async () => reply({ ok: true }))).status, 200);
  assert.equal((await guard(req(), async () => reply({ ok: true }))).status, 429);
});

test('stateless HMAC parse tickets verify cleanly and reject tampering, expiry, wrong owner, or key rotation', async (t) => {
  withEnv(t, {
    SARVAM_API_KEY: 'isolated-test-key',
    NODE_ENV: 'production',
    PUSTAKFLOW_ALLOW_HOSTED: '1',
    PUSTAKFLOW_ALLOWED_ORIGIN: 'https://pustakflow.vercel.app',
  });

  const ownerId = randomUUID();
  const ticket = signTicket({
    job_id: 'job_abc-123',
    owner: ownerId,
    count: 2,
    exp: Date.now() + 60_000,
  });
  assert.deepEqual(verifyTicket(ticket)?.job_id, 'job_abc-123');

  const [body, sig] = ticket.split('.');
  const tamperedBody =
    Buffer.from(
      JSON.stringify({ job_id: 'job_evil', owner: ownerId, count: 2, exp: Date.now() + 60_000 }),
      'utf8',
    ).toString('base64url') +
    '.' +
    sig;
  assert.equal(verifyTicket(tamperedBody), undefined);
  assert.equal(verifyTicket(body + '.invalid_sig'), undefined);

  const expired = signTicket({
    job_id: 'job_old',
    owner: ownerId,
    count: 1,
    exp: Date.now() - 1000,
  });
  assert.equal(verifyTicket(expired), undefined);

  // Polling with wrong owner cookie must fail before reaching Sarvam.
  const mock = t.mock.method(globalThis, 'fetch', async () => {
    throw Error('unexpected fetch');
  });
  const wrongOwnerReq = makeRequest(
    {
      host: 'pustakflow.vercel.app',
      origin: 'https://pustakflow.vercel.app',
      'sec-fetch-site': 'same-origin',
      'x-pustakflow': '1',
      'content-type': 'application/json',
      cookie: 'pf-session=' + randomUUID(),
    },
    JSON.stringify({ ticket }),
  );
  assert.equal((await parseRequest(wrongOwnerReq)).status, 403);
  assert.equal(mock.mock.callCount(), 0);

  // Key rotation invalidates previously signed tickets.
  process.env.SARVAM_API_KEY = 'rotated-key';
  assert.equal(verifyTicket(ticket), undefined);
});
