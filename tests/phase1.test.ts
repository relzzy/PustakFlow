import { test } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { locate, version } from '../lib/source';
import { verifyQuote } from '../lib/explanation';
import * as store from '../lib/repository';
import { explainRequest } from '../lib/server/explain';
import { parseRequest, parseResults } from '../lib/server/parse';
import { randomUUID } from 'node:crypto';

const headers = {
  host: 'localhost:3000',
  origin: 'http://localhost:3000',
  'sec-fetch-site': 'same-origin',
  'x-pustakflow': '1',
};
function request(body: unknown, cookie = '') {
  return new Request('http://localhost:3000/api/', {
    method: 'POST',
    headers: {
      ...headers,
      cookie,
      'x-request-id': randomUUID(),
      ...(body instanceof FormData ? {} : { 'content-type': 'application/json' }),
    },
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
}
const part = { id: 'p12-b0', text: 'ಓದು\n   Heat flows from warm to cool objects.' };
const input = { parts: [part] };
const verified = {
  supported: true,
  explanation: 'Energy passes from the warmer object to the cooler one.',
  quote: 'Heat flows',
  blockId: part.id,
};
function completion(value: unknown) {
  return Response.json({ choices: [{ message: { content: JSON.stringify(value) } }] });
}
function configure(t: import('node:test').TestContext) {
  const old = process.env.SARVAM_API_KEY;
  process.env.SARVAM_API_KEY = 'isolated-test';
  t.after(() => {
    if (old) process.env.SARVAM_API_KEY = old;
    else delete process.env.SARVAM_API_KEY;
  });
}

test('source offsets reverse whitespace only and reject invented evidence', () => {
  const fragments = [{ ...part, start: 90 }];
  const hit = verifyQuote(fragments, part.id, 'ಓದು Heat flows')!;
  assert.equal(hit.quote, 'ಓದು\n   Heat flows');
  assert.equal(hit.start, 90);
  assert.equal(hit.end, 90 + hit.quote.length);
  assert.equal(verifyQuote(fragments, 'unknown', 'Heat flows'), undefined);
  assert.equal(verifyQuote(fragments, part.id, 'Heat rises'), undefined);
  assert.equal(locate('x² + 1', 'x2 + 1'), undefined);
  assert.equal(locate('line line', 'line')?.unique, false);
});
test('missing key and nonlocal requests fail before transport', async (t) => {
  configure(t);
  delete process.env.SARVAM_API_KEY;
  const mock = t.mock.method(globalThis, 'fetch', () => {
    throw Error('unexpected');
  });
  assert.equal((await explainRequest(request(input))).status, 503);
  assert.equal((await parseRequest(request({}))).status, 503);
  const foreign = request(input);
  foreign.headers.set('origin', 'https://example.org');
  assert.equal((await explainRequest(foreign)).status, 403);
  assert.equal(mock.mock.callCount(), 0);
});
test('rejects oversized input, coalesces requests, corrects one wrong quote', async (t) => {
  configure(t);
  let count = 0;
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, 'https://api.sarvam.ai/v2/chat/completions');
    assert.equal(new Headers(options.headers).get('api-subscription-key'), 'isolated-test');
    const payload = JSON.parse(String(options.body));
    assert.equal(payload.response_format.type, 'json_schema');
    assert.ok(payload.max_tokens <= 650);
    await new Promise((resolve) => setImmediate(resolve));
    return completion(count++ === 0 ? { ...verified, quote: 'Absent sentence' } : verified);
  });
  assert.equal(
    (await explainRequest(request({ parts: [{ ...part, text: 'A'.repeat(3201) }] }))).status,
    400,
  );
  const responses = await Promise.all([
    explainRequest(request(input)),
    explainRequest(request(input)),
  ]);
  for (const res of responses) {
    assert.equal(res.status, 200);
    assert.equal((await res.json()).quote, verified.quote);
  }
  assert.equal(count, 2);
});
test('rejects unsupported IDs after one retry and sanitizes provider errors', async (t) => {
  configure(t);
  const mock = t.mock.method(globalThis, 'fetch', async () =>
    completion({ ...verified, blockId: 'p1-b999' }),
  );
  assert.equal((await explainRequest(request(input))).status, 422);
  assert.equal(mock.mock.callCount(), 2);
  mock.mock.mockImplementation(async () => new Response('private provider error', { status: 429 }));
  const response = await explainRequest(request(input));
  assert.equal(response.status, 429);
  assert.doesNotMatch(await response.text(), /private provider/);
});
const result = {
  documents: [
    { filename: 'page-2.jpg', pages: [{ page_num: 1, status: 'failed' }] },
    {
      filename: 'page-1.jpg',
      pages: [
        {
          page_num: 1,
          blocks: [
            { text: 'second', reading_order: 2 },
            { text: 'first', reading_order: 1, layout_tag: 'paragraph', bbox_norm: [0, 0, 1, 1] },
          ],
        },
      ],
    },
  ],
};
test('partial result retains original indices, block order, tags and bounding boxes', () => {
  const pages = parseResults(result, 2);
  assert.equal(pages.length, 1);
  assert.equal([12, 13][pages[0].index - 1], 12);
  assert.deepEqual(
    pages[0].blocks.map((b) => b.text),
    ['first', 'second'],
  );
  assert.deepEqual(pages[0].blocks[0].bbox_norm, [0, 0, 1, 1]);
});
test('Document AI isolates filenames and binds polling to browser session', async (t) => {
  configure(t);
  const data = new FormData();
  data.set('language', 'en-IN');
  data.append(
    'file',
    new Blob([new Uint8Array([255, 216, 255, 0])], { type: 'image/jpeg' }),
    'secret.jpg',
  );
  let polls = 0;
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    if (url.endsWith('/parse')) {
      const fd = options.body as FormData;
      assert.equal((fd.get('file') as File).name, 'page-1.jpg');
      assert.equal(fd.get('output_format'), 'json');
      return Response.json({ job_id: 'valid-job' });
    }
    if (url.endsWith('/status'))
      return Response.json({ status: polls++ ? 'partially_completed' : 'pending' });
    assert.ok(url.endsWith('/valid-job/results'));
    return Response.json(result);
  });
  const start = await parseRequest(request(data));
  assert.equal(start.status, 200);
  const body = await start.json(),
    cookie = start.headers.get('set-cookie')!.split(';')[0];
  assert.equal((await parseRequest(request(body))).status, 403);
  assert.equal((await (await parseRequest(request(body, cookie))).json()).pending, true);
  assert.equal((await (await parseRequest(request(body, cookie))).json()).pages.length, 1);
});
test('correction invalidates a cached quote and deletion fences off late writes', async () => {
  const id = randomUUID();
  await store.insert(
    { id, hash: id, title: 'test', kind: 'PDF', created: Date.now() },
    new Blob(['test']),
    new AbortController().signal,
  );
  const page = { number: 12, local: version(part.text, 12, 'local-1') };
  await store.writePage(id, page, 'local');
  const answer = { ...verified, start: 7, end: 17 };
  await store.answer(id, 12, 'key', 'local-1', answer);
  assert.ok(await store.answer(id, 12, 'key', 'local-1'));
  const edited = await store.writePage(
    id,
    { ...page, correction: version('An edit', 12, 'revision-2') },
    'correction',
  );
  assert.equal(edited.local.text, part.text);
  assert.equal(await store.answer(id, 12, 'key', 'revision-2'), undefined);
  assert.equal(await store.answer(id, 12, 'key', 'local-1', answer), undefined);
  await store.erase(id);
  await assert.rejects(store.writePage(id, page, 'ocr'));
  await store.patch(id, { position: { offset: 1 } });
  assert.equal(await store.answer(id, 12, 'late', 'revision-2', answer), undefined);
  assert.equal(await store.content(id), undefined);
  assert.deepEqual(await store.pageNumbers(id), []);
  assert.deepEqual(await store.list(), []);
});
