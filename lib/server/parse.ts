import 'server-only';
import { z } from 'zod';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  bounded,
  charge,
  guard,
  json,
  maxBytes,
  owner,
  Problem,
  reply,
  sarvam,
  withSession,
} from './sarvam';
const jobId = z.string().regex(/^[a-zA-Z0-9_-]{1,200}$/);
const ticketToken = z
  .string()
  .max(512)
  .regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
const ticketPayload = z
  .object({
    job_id: jobId,
    owner: z.string().uuid(),
    count: z.number().int().min(1).max(3),
    exp: z.number().int().positive(),
  })
  .strict();
type TicketPayload = z.infer<typeof ticketPayload>;
function ticketKey() {
  return createHmac('sha256', process.env.SARVAM_API_KEY!.trim())
    .update('pustakflow-parse-ticket-v1')
    .digest();
}
export function signTicket(payload: TicketPayload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', ticketKey()).update(body).digest('base64url');
  return body + '.' + sig;
}
export function verifyTicket(token: string): TicketPayload | undefined {
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return;
  const expected = createHmac('sha256', ticketKey()).update(parts[0]).digest();
  const actual = Buffer.from(parts[1], 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return;
  try {
    const parsed = ticketPayload.safeParse(
      JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')),
    );
    if (!parsed.success || parsed.data.exp <= Date.now()) return;
    return parsed.data;
  } catch {
    return;
  }
}
const submission = z.object({ job_id: jobId });
const status = z.object({ status: z.string() });
const block = z.object({
  text: z.string().max(120000),
  layout_tag: z.string().optional(),
  reading_order: z.number(),
  bbox_norm: z.array(z.number()).length(4).nullish(),
  coordinates: z
    .object({ x1: z.number(), x2: z.number(), y1: z.number(), y2: z.number() })
    .nullish(),
});
const results = z.object({
  documents: z
    .array(
      z.object({
        filename: z.string(),
        pages: z
          .array(
            z.object({
              page_num: z.number().int().positive(),
              status: z.string().optional(),
              blocks: z.array(z.unknown()).nullish(),
            }),
          )
          .nullish(),
      }),
    )
    .max(3),
});
// One isolated JPEG per physical page. Provider order and missing pages never shift offsets.
export function parseResults(raw: unknown, count: number) {
  const { documents } = results.parse(raw);
  const pages = [];
  for (const doc of documents) {
    const index = Number(/^page-([1-3])\.jpg$/.exec(doc.filename)?.[1]);
    if (!index || index > count) continue;
    for (const page of (doc.pages ?? []).sort((a, b) => a.page_num - b.page_num)) {
      if (page.page_num !== 1 || page.status === 'failed' || !page.blocks) continue;
      const parsed = z.array(block).max(3000).safeParse(page.blocks);
      if (!parsed.success) continue;
      const blocks = parsed.data
        .filter((b) => b.text.trim())
        .sort((a, b) => a.reading_order - b.reading_order);
      if (blocks.length) pages.push({ index, blocks });
    }
  }
  return pages.sort((a, b) => a.index - b.index);
}
async function start(req: Request) {
  const body = await bounded(req, maxBytes);
  const form = await new Response(body, {
    headers: { 'content-type': req.headers.get('content-type')! },
  }).formData();
  const files = form.getAll('file');
  const language = z.enum(['indic', 'en-IN', 'kn-IN', 'hi-IN']).safeParse(form.get('language'));
  if (!language.success || files.length < 1 || files.length > 3)
    throw new Problem('Select one to three page images and a supported language.');
  const data = new FormData();
  for (const [i, file] of files.entries()) {
    if (!(file instanceof Blob) || file.type !== 'image/jpeg' || file.size > 100 * 1024 * 1024)
      throw new Problem('Expected a JPEG page.');
    const bytes = new Uint8Array(await file.slice(0, 3).arrayBuffer());
    if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255)
      throw new Problem('Invalid JPEG.');
    data.append('file', file, 'page-' + (i + 1) + '.jpg');
  }
  data.set('output_format', 'json');
  data.set('language', language.data);
  const key = z.string().uuid().safeParse(req.headers.get('x-request-id'));
  if (!key.success) throw new Problem('Invalid request identifier.');
  charge(files.length);
  const result = submission.parse(await sarvam('doc-ai/v1/job/parse', req.signal, data, key.data));
  const session = owner(req) ?? randomUUID();
  const ticket = signTicket({
    job_id: result.job_id,
    owner: session,
    count: files.length,
    exp: Date.now() + 900000,
  });
  return withSession(reply({ ticket }), session);
}
export function parseRequest(req: Request) {
  return guard(req, async () => {
    if (req.headers.get('content-type')?.startsWith('multipart/form-data')) return start(req);
    const payload = z.object({ ticket: ticketToken }).safeParse(await json(req, 1024));
    if (!payload.success) throw new Problem('Invalid extraction ticket.');
    const job = verifyTicket(payload.data.ticket);
    if (!job || owner(req) !== job.owner)
      throw new Problem('Extraction session unavailable or expired.', 403);
    const prefix = 'doc-ai/v1/job/' + job.job_id;
    const state = status.parse(await sarvam(prefix + '/status', req.signal)).status;
    if (['failed', 'rejected', 'cancelled'].includes(state))
      throw new Problem('Sarvam could not extract these pages. Try a clearer scan.', 422);
    if (!['completed', 'partially_completed'].includes(state)) return reply({ pending: true });
    // The documented JSON endpoint avoids signed downloads, manifests and archive expansion.
    const pages = parseResults(await sarvam(prefix + '/results', req.signal), job.count);
    return reply({ pages });
  });
}
