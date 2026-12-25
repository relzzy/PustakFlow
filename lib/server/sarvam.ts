import 'server-only';
import { randomUUID } from 'node:crypto';
export const model = process.env.SARVAM_MODEL?.trim() || 'deepseekv4.1-flash-1214';
export const maxBytes = Math.min(Number(process.env.PUSTAKFLOW_REQUEST_LIMIT) || 4194304, 4194304);
export class Problem extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
export function available() {
  if (!process.env.SARVAM_API_KEY?.trim())
    return 'Sarvam is unavailable. Set SARVAM_API_KEY in the server’s .env.local file.';
  if (process.env.NODE_ENV === 'production')
    return 'Sarvam is disabled in production. Use the local development server.';
}
export function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}
// Share one local budget across both route handlers, even in separate route bundles.
type Limits = { calls: number[]; running: number; spending: number[] };
const runtime = globalThis as typeof globalThis & { pustakLimits?: Limits };
const limits = (runtime.pustakLimits ??= { calls: [], running: 0, spending: [] });
const { calls, spending } = limits;
export async function guard(request: Request, action: () => Promise<Response>) {
  const host = request.headers.get('host'),
    origin = request.headers.get('origin');
  if (
    !host ||
    !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
    origin !== 'http://' + host ||
    request.headers.get('sec-fetch-site') !== 'same-origin' ||
    request.headers.get('x-pustakflow') !== '1' ||
    request.headers.has('forwarded') ||
    request.headers.has('x-vercel-id') ||
    (request.headers.get('x-forwarded-host') && request.headers.get('x-forwarded-host') !== host) ||
    !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(
      request.headers.get('x-forwarded-for') ?? '127.0.0.1',
    )
  )
    return reply({ error: 'Sarvam requires the local app.' }, 403);
  const message = available();
  if (message) return reply({ error: message }, 503);
  const now = Date.now();
  while (calls.length && now - calls[0] > 60000) calls.shift();
  if (limits.running >= 2 || calls.length >= 50)
    return reply({ error: 'Too many requests. Please wait a minute.' }, 429);
  calls.push(now);
  limits.running++;
  try {
    return await action();
  } catch (error) {
    if (error instanceof Problem) return reply({ error: error.message }, error.status);
    return reply({ error: 'Sarvam did not return a usable response. Try again later.' }, 502);
  } finally {
    limits.running--;
  }
}

export function charge(units: number) {
  const now = Date.now();
  while (spending.length && now - spending[0] > 3600000) spending.shift();
  if (spending.length + units > 20)
    throw new Problem('Local hourly usage limit reached. Try again later.', 429);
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
export async function json(request: Request, limit = 32768) {
  if (!request.headers.get('content-type')?.startsWith('application/json'))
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
) {
  const headers = new Headers({ 'api-subscription-key': process.env.SARVAM_API_KEY!.trim() });
  if (typeof body === 'string') headers.set('content-type', 'application/json');
  if (idempotency) headers.set('Idempotency-Key', idempotency);
  const response = await fetch('https://api.sarvam.ai/' + path, {
    method: body ? 'POST' : 'GET',
    body,
    headers,
    signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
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
  const result = await bounded(response, path.startsWith('doc-ai') ? 2097152 : 65536);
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
    'pf-session=' + id + '; HttpOnly; SameSite=Strict; Path=/api; Max-Age=3600',
  );
  return response;
}
