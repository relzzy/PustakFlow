import 'server-only';
import { randomUUID } from 'node:crypto';
import {
  createMemoryUsageStore,
  createSupabaseUsageStore,
  sanitizeUsageEvent,
  type SafeUsageEvent,
  type UsagePolicy,
  type UsageStore,
} from './usage';
export const model = process.env.SARVAM_MODEL?.trim() || 'deepseekv4.1-flash-1214';
export const maxBytes = Math.min(Number(process.env.PUSTAKFLOW_REQUEST_LIMIT) || 4194304, 4194304);
const LEASE_TTL_MS = 45000;
export class Problem extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
export function isHosted() {
  return process.env.PUSTAKFLOW_ALLOW_HOSTED?.trim() === '1';
}
export function isPaidDisabled() {
  return process.env.PUSTAKFLOW_DISABLE_PAID?.trim() === '1';
}
export function logUsageEvent(event: Partial<SafeUsageEvent> & { route: string; status: number }) {
  if (process.env.PUSTAKFLOW_USAGE_LOG?.trim() !== '1') return;
  console.info(JSON.stringify({ event: 'pf.usage', ...sanitizeUsageEvent(event) }));
}
function allowedOrigins() {
  const raw = process.env.PUSTAKFLOW_ALLOWED_ORIGIN?.trim();
  const origins = new Set<string>();
  if (!raw) return origins;
  for (const part of raw.split(',')) {
    const entry = part.trim();
    if (!entry || entry.includes('*')) continue;
    try {
      const url = new URL(entry);
      if (url.protocol === 'https:' && url.pathname === '/' && !url.search && !url.hash) {
        origins.add(url.origin);
      }
    } catch {
      /* Ignore malformed origin entries. */
    }
  }
  return origins;
}
function positiveLimit(name: string, fallback: number) {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}
export function available() {
  if (isPaidDisabled())
    return 'Paid AI actions are temporarily paused. Local reading and saved lessons remain available.';
  if (!process.env.SARVAM_API_KEY?.trim())
    return 'AI study features are currently unavailable. Local reading and saved lessons still work.';
  if (process.env.NODE_ENV === 'production') {
    if (!isHosted())
      return 'AI study features are disabled in production. Local reading and saved lessons still work.';
    if (allowedOrigins().size === 0)
      return 'AI study features are temporarily misconfigured. Local reading still works.';
  }
}
export function reply(data: unknown, status = 200, extraHeaders?: Record<string, string>) {
  return Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}
export function usagePolicy(bucket = 'global'): UsagePolicy {
  return {
    bucket,
    hourlyUnits: positiveLimit('PUSTAKFLOW_HOURLY_UNITS', 20),
    maxConcurrent: positiveLimit('PUSTAKFLOW_MAX_CONCURRENT', 2),
    perMinuteLimit: positiveLimit('PUSTAKFLOW_PER_MIN_LIMIT', 50),
    leaseTtlMs: LEASE_TTL_MS,
  };
}
export function configuredUsageStore(): UsageStore {
  if (process.env.PUSTAKFLOW_USAGE_BACKEND?.trim() === 'supabase') {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (url && serviceRoleKey) {
      return createSupabaseUsageStore({ url, serviceRoleKey });
    }
  }
  return runtime.pustakUsageStore ?? (runtime.pustakUsageStore = createMemoryUsageStore());
}
// Share one budget across route handlers, even in separate route bundles.
type Limits = { calls: number[]; running: number; spending: number[] };
const runtime = globalThis as typeof globalThis & {
  pustakLimits?: Limits;
  pustakUsageStore?: UsageStore;
};
const limits = (runtime.pustakLimits ??= { calls: [], running: 0, spending: [] });
const { calls, spending } = limits;
function isAllowedRequest(request: Request, hosted: boolean) {
  if (
    request.headers.get('sec-fetch-site') !== 'same-origin' ||
    request.headers.get('x-pustakflow') !== '1'
  )
    return false;
  const host = request.headers.get('host');
  const origin = request.headers.get('origin');
  if (!host || !origin) return false;
  if (hosted) {
    let originUrl: URL;
    try {
      originUrl = new URL(origin);
    } catch {
      return false;
    }
    const requestHost =
      request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() || host;
    return (
      originUrl.protocol === 'https:' &&
      originUrl.host === requestHost &&
      allowedOrigins().has(originUrl.origin)
    );
  }
  return (
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) &&
    origin === 'http://' + host &&
    !request.headers.has('forwarded') &&
    !request.headers.has('x-vercel-id') &&
    (!request.headers.get('x-forwarded-host') || request.headers.get('x-forwarded-host') === host) &&
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(
      request.headers.get('x-forwarded-for') ?? '127.0.0.1',
    )
  );
}
export async function guard(request: Request, action: () => Promise<Response>) {
  const startedAt = Date.now();
  const route = new URL(request.url, 'http://localhost').pathname;
  const hosted = isHosted();
  if (!isAllowedRequest(request, hosted)) {
    logUsageEvent({ route, status: 403, reason: 'origin-denied', durationMs: Date.now() - startedAt });
    return reply(
      { error: hosted ? 'Request origin is not allowed.' : 'Sarvam requires the local app.' },
      403,
    );
  }
  const message = available();
  if (message) {
    logUsageEvent({
      route,
      status: 503,
      reason: isPaidDisabled() ? 'disabled' : 'unavailable',
      durationMs: Date.now() - startedAt,
    });
    return reply({ error: message }, 503);
  }

  const useSharedStore = process.env.PUSTAKFLOW_USAGE_BACKEND?.trim() === 'supabase';
  if (useSharedStore) {
    const store = configuredUsageStore();
    const reservation = await store.reserve(usagePolicy('global'));
    if (!reservation.allowed) {
      const status = reservation.reason === 'backend-unavailable' ? 503 : 429;
      logUsageEvent({ route, status, reason: reservation.reason, durationMs: Date.now() - startedAt });
      return reply(
        {
          error:
            status === 503
              ? 'Usage limiter is temporarily unavailable. Local reading still works.'
              : 'Too many requests. Please wait a minute.',
        },
        status,
        { 'Retry-After': String(reservation.retryAfterSeconds) },
      );
    }
    try {
      const response = await action();
      logUsageEvent({ route, status: response.status, durationMs: Date.now() - startedAt });
      return response;
    } catch (error) {
      if (error instanceof Problem) {
        logUsageEvent({ route, status: error.status, reason: 'provider-error', durationMs: Date.now() - startedAt });
        return reply({ error: error.message }, error.status);
      }
      logUsageEvent({ route, status: 502, reason: 'provider-error', durationMs: Date.now() - startedAt });
      return reply({ error: 'Sarvam did not return a usable response. Try again later.' }, 502);
    } finally {
      await store.release(reservation.lease.id);
    }
  }

  const now = Date.now();
  while (calls.length && now - calls[0] > 60000) calls.shift();
  const maxConcurrent = positiveLimit('PUSTAKFLOW_MAX_CONCURRENT', 2);
  const perMinuteLimit = positiveLimit('PUSTAKFLOW_PER_MIN_LIMIT', 50);
  if (limits.running >= maxConcurrent || calls.length >= perMinuteLimit) {
    logUsageEvent({
      route,
      status: 429,
      reason: limits.running >= maxConcurrent ? 'concurrent' : 'per-minute',
      durationMs: Date.now() - startedAt,
    });
    return reply({ error: 'Too many requests. Please wait a minute.' }, 429, {
      'Retry-After': '10',
    });
  }
  calls.push(now);
  limits.running++;
  try {
    const response = await action();
    logUsageEvent({ route, status: response.status, durationMs: Date.now() - startedAt });
    return response;
  } catch (error) {
    if (error instanceof Problem) {
      logUsageEvent({ route, status: error.status, reason: 'provider-error', durationMs: Date.now() - startedAt });
      return reply({ error: error.message }, error.status);
    }
    logUsageEvent({ route, status: 502, reason: 'provider-error', durationMs: Date.now() - startedAt });
    return reply({ error: 'Sarvam did not return a usable response. Try again later.' }, 502);
  } finally {
    limits.running--;
  }
}

export async function chargeAsync(units: number, bucket = 'global') {
  const store = configuredUsageStore();
  const result = await store.consume(usagePolicy(bucket), units);
  if (!result.allowed) {
    throw new Problem(
      result.reason === 'backend-unavailable'
        ? 'Usage limiter is temporarily unavailable. Local reading still works.'
        : isHosted()
          ? 'Hourly usage limit reached. Try again later.'
          : 'Local hourly usage limit reached. Try again later.',
      result.reason === 'backend-unavailable' ? 503 : 429,
    );
  }
  return result;
}

export function charge(units: number) {
  const now = Date.now();
  while (spending.length && now - spending[0] > 3600000) spending.shift();
  const hourlyLimit = positiveLimit('PUSTAKFLOW_HOURLY_UNITS', 20);
  if (spending.length + units > hourlyLimit)
    throw new Problem(
      isHosted()
        ? 'Hourly usage limit reached. Try again later.'
        : 'Local hourly usage limit reached. Try again later.',
      429,
    );
  for (let i = 0; i < units; i++) spending.push(now);
}
export async function bounded(message: Request | Response, limit: number) {
  if (Number(message.headers.get('content-length')) > limit)
    throw new Problem('Request or response too large.', 413);
  const reader = message.body?.getReader();
  if (!reader) throw new Problem('Missing content.');
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new Problem('Request or response too large.', 413);
    }
    chunks.push(new Uint8Array(value));
  }
  return new Blob(chunks);
}
export async function readBoundedJson(request: Request, limit = 32768): Promise<unknown> {
  const body = await bounded(request, limit);
  try {
    return JSON.parse(await body.text()) as unknown;
  } catch {
    throw new Problem('Invalid JSON payload.', 400);
  }
}
export async function json(request: Request, limit = 32768) {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
    throw new Problem('Expected JSON.');
  const body = await bounded(request, limit);
  try {
    return JSON.parse(await body.text()) as unknown;
  } catch {
    throw new Problem('Invalid JSON.');
  }
}
export async function sarvam(
  path: string,
  signal: AbortSignal,
  body?: FormData | string,
  idempotency?: string,
  responseLimit?: number,
  timeoutMs = 30000,
) {
  const headers = new Headers({ 'api-subscription-key': process.env.SARVAM_API_KEY!.trim() });
  if (typeof body === 'string') headers.set('content-type', 'application/json');
  if (idempotency) headers.set('Idempotency-Key', idempotency);
  const safeTimeout =
    Number.isFinite(timeoutMs) && timeoutMs > 0 ? Math.min(timeoutMs, 60000) : 30000;
  const response = await fetch('https://api.sarvam.ai/' + path, {
    method: body ? 'POST' : 'GET',
    body,
    headers,
    signal: AbortSignal.any([signal, AbortSignal.timeout(safeTimeout)]),
    cache: 'no-store',
    redirect: 'error',
  });
  if (!response.ok) {
    await response.body?.cancel();
    const status = response.status;
    throw new Problem(
      status === 429
        ? 'Sarvam rate limit reached. Try later.'
        : status === 401 || status === 403
          ? 'Check the server’s Sarvam API key and access.'
          : status === 402
            ? 'Sarvam credits are unavailable.'
            : 'Sarvam could not process this request.',
      status === 429 ? 429 : status >= 500 ? 503 : 422,
    );
  }
  const limit = responseLimit ?? (path.startsWith('doc-ai') ? 2097152 : 65536);
  const result = await bounded(response, limit);
  return JSON.parse(await result.text()) as unknown;
}
export function owner(request: Request) {
  return /(?:^|;\s*)pf-session=([0-9a-f-]{36})(?:;|$)/.exec(
    request.headers.get('cookie') ?? '',
  )?.[1];
}
export function withSession(response: Response, id = randomUUID() as string) {
  response.headers.set(
    'set-cookie',
    'pf-session=' +
      id +
      '; HttpOnly; SameSite=Strict; Path=/api; Max-Age=3600' +
      (isHosted() ? '; Secure' : ''),
  );
  return response;
}
