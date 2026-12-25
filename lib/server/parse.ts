import 'server-only';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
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
const jobs = new Map<string, { id: string; owner: string; count: number; expires: number }>();
const jobId = z.string().regex(/^[a-zA-Z0-9_-]{1,200}$/);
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
  const session = owner(req) ?? randomUUID(),
    ticket = randomUUID();
  jobs.set(ticket, {
    id: result.job_id,
    owner: session,
    count: files.length,
    expires: Date.now() + 900000,
  });
  return withSession(reply({ ticket }), session);
}
export function parseRequest(req: Request) {
  return guard(req, async () => {
    for (const [key, job] of jobs) if (job.expires < Date.now()) jobs.delete(key);
    if (req.headers.get('content-type')?.startsWith('multipart/form-data')) return start(req);
    const payload = z.object({ ticket: z.string().uuid() }).safeParse(await json(req, 512));
    if (!payload.success) throw new Problem('Invalid extraction ticket.');
    const job = jobs.get(payload.data.ticket);
    if (!job || owner(req) !== job.owner)
      throw new Problem('Extraction session unavailable or expired.', 403);
    const prefix = 'doc-ai/v1/job/' + job.id;
    const state = status.parse(await sarvam(prefix + '/status', req.signal)).status;
    if (['failed', 'rejected', 'cancelled'].includes(state))
      throw new Problem('Sarvam could not extract these pages. Try a clearer scan.', 422);
    if (!['completed', 'partially_completed'].includes(state)) return reply({ pending: true });
    // The documented JSON endpoint avoids signed downloads, manifests and archive expansion.
    const pages = parseResults(await sarvam(prefix + '/results', req.signal), job.count);
    return reply({ pages });
  });
}
