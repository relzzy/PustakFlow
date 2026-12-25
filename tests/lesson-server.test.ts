import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { lessonPromptVersion, type LessonModelOutput } from '../lib/lesson';
import { lessonRequest } from '../lib/server/lesson';

type Limits = { calls: number[]; running: number; spending: number[] };
const runtime = globalThis as typeof globalThis & { pustakLimits?: Limits };

const headers = {
  host: 'localhost:3000',
  origin: 'http://localhost:3000',
  'sec-fetch-site': 'same-origin',
  'x-pustakflow': '1',
};

function request(body: unknown, overrides: Record<string, string> = {}) {
  return new Request('http://localhost:3000/api/lesson', {
    method: 'POST',
    headers: {
      ...headers,
      'content-type': 'application/json',
      'x-request-id': randomUUID(),
      ...overrides,
    },
    body: JSON.stringify(body),
  });
}

function completion(value: unknown) {
  return Response.json({
    choices: [
      {
        message: {
          content: typeof value === 'string' ? value : JSON.stringify(value),
        },
      },
    ],
  });
}

function configure(t: import('node:test').TestContext) {
  const oldKey = process.env.SARVAM_API_KEY;
  process.env.SARVAM_API_KEY = 'isolated-test-key';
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
    if (oldKey) process.env.SARVAM_API_KEY = oldKey;
    else delete process.env.SARVAM_API_KEY;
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

const sampleParts = [
  {
    id: 'p1-b0',
    text: 'Conduction transfers heat through direct collisions between neighboring particles inside a solid.',
  },
  {
    id: 'p1-b1',
    text: 'Convection moves heat when warmer fluid rises and cooler, denser fluid sinks.',
  },
];

function validLesson(): LessonModelOutput {
  return {
    supported: true,
    title: 'Heat Transfer Basics',
    summary: 'Conduction uses particle collisions in solids; convection moves fluid currents.',
    sections: [
      {
        heading: 'Conduction',
        explanation: 'Energy passes from particle to particle inside solids.',
        citations: [{ blockId: 'p1-b0', quote: 'direct collisions between neighboring particles' }],
      },
    ],
    terms: [
      {
        term: 'Convection',
        definition: 'Heat transport through moving fluids.',
        blockId: 'p1-b1',
        quote: 'warmer fluid rises',
      },
    ],
    table: null,
    equations: [],
    diagram: {
      kind: 'concept_map',
      nodes: [
        {
          id: 'cond',
          label: 'Conduction',
          summary: 'Particle collisions in solids.',
          blockId: 'p1-b0',
          quote: 'Conduction transfers heat',
        },
        {
          id: 'conv',
          label: 'Convection',
          summary: 'Warm fluid rises; cool sinks.',
          blockId: 'p1-b1',
          quote: 'Convection moves heat',
        },
      ],
      edges: [{ id: 'e1', from: 'cond', to: 'conv', label: 'contrast' }],
    },
  };
}

test('missing key, foreign origin, and invalid requests fail before calling Sarvam', async (t) => {
  configure(t);
  delete process.env.SARVAM_API_KEY;
  const mock = t.mock.method(globalThis, 'fetch', () => {
    throw Error('unexpected fetch');
  });

  assert.equal((await lessonRequest(request({ parts: sampleParts }))).status, 503);

  process.env.SARVAM_API_KEY = 'isolated-test-key';
  assert.equal(
    (await lessonRequest(request({ parts: sampleParts }, { origin: 'https://evil.example' })))
      .status,
    403,
  );
  assert.equal(
    (await lessonRequest(request({ parts: [{ id: 'p1-b0', text: 'A'.repeat(3201) }] }))).status,
    400,
  );
  assert.equal(
    (await lessonRequest(request({ parts: [{ id: 'bad-id', text: 'Hello' }] }))).status,
    400,
  );
  assert.equal(
    (await lessonRequest(request({ parts: [sampleParts[0], sampleParts[0]] }))).status,
    400,
  );
  assert.equal(mock.mock.callCount(), 0);
});

test('returns verified lesson, uses strict schema with max_tokens=2400, and coalesces identical requests', async (t) => {
  configure(t);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    calls++;
    assert.equal(url, 'https://api.sarvam.ai/v2/chat/completions');
    assert.equal(new Headers(options.headers).get('api-subscription-key'), 'isolated-test-key');
    const body = JSON.parse(String(options.body));
    assert.equal(body.max_tokens, 2400);
    assert.equal(body.response_format.type, 'json_schema');
    assert.equal(body.response_format.json_schema.strict, true);
    await new Promise((resolve) => setImmediate(resolve));
    return completion(validLesson());
  });

  const payload = { parts: sampleParts, mode: 'exam', language: 'en' };
  const [res1, res2] = await Promise.all([
    lessonRequest(request(payload)),
    lessonRequest(request(payload)),
  ]);
  assert.equal(res1.status, 200);
  assert.equal(res2.status, 200);
  assert.equal(calls, 1);

  const json = await res1.json();
  assert.equal(json.promptVersion, lessonPromptVersion);
  assert.equal(json.mode, 'exam');
  assert.equal(json.language, 'en');
  assert.equal(json.lesson.diagram.nodes.length, 2);
  assert.equal(json.lesson.diagram.edges.length, 1);

  // Different mode must NOT coalesce with the previous key.
  const other = await lessonRequest(request({ parts: sampleParts, mode: 'visual', language: 'en' }));
  assert.equal(other.status, 200);
  assert.equal(calls, 2);
});

test('retries once on bad JSON or bad quote and succeeds when retry fixes output', async (t) => {
  configure(t);
  let attempt = 0;
  const mock = t.mock.method(globalThis, 'fetch', async () => {
    attempt++;
    if (attempt === 1) return completion('not valid json {');
    return completion(validLesson());
  });

  const res = await lessonRequest(request({ parts: sampleParts }));
  assert.equal(res.status, 200);
  assert.equal(attempt, 2);

  attempt = 0;
  mock.mock.mockImplementation(async () => {
    attempt++;
    if (attempt === 1) {
      const bad = validLesson();
      bad.terms[0].quote = 'Fabricated quote absent from passage';
      return completion(bad);
    }
    return completion(validLesson());
  });
  const fixed = await lessonRequest(request({ parts: sampleParts, mode: 'simplified' }));
  assert.equal(fixed.status, 200);
  assert.equal(attempt, 2);
});

test('rejects invented blockId, dangling edges, and self-loops after one bounded retry', async (t) => {
  configure(t);
  const badBlock = validLesson();
  badBlock.diagram.nodes[0].blockId = 'p99-b0';

  const mock = t.mock.method(globalThis, 'fetch', async () => completion(badBlock));
  assert.equal((await lessonRequest(request({ parts: sampleParts }))).status, 422);
  assert.equal(mock.mock.callCount(), 2);

  const dangling = validLesson();
  dangling.diagram.edges[0].to = 'missing-node';
  mock.mock.mockImplementation(async () => completion(dangling));
  assert.equal(
    (await lessonRequest(request({ parts: sampleParts, mode: 'exam' }))).status,
    422,
  );
  assert.equal(mock.mock.callCount(), 4);

  const selfLoop = validLesson();
  selfLoop.diagram.edges[0].to = selfLoop.diagram.edges[0].from;
  mock.mock.mockImplementation(async () => completion(selfLoop));
  assert.equal(
    (await lessonRequest(request({ parts: sampleParts, language: 'hi' }))).status,
    422,
  );
  assert.equal(mock.mock.callCount(), 6);
});

test('honors supported=false without retrying and sanitizes provider errors', async (t) => {
  configure(t);
  const declined: LessonModelOutput = {
    supported: false,
    title: '',
    summary: '',
    sections: [],
    terms: [],
    table: null,
    equations: [],
    diagram: { kind: 'flowchart', nodes: [], edges: [] },
  };
  const mock = t.mock.method(globalThis, 'fetch', async () => completion(declined));
  const res = await lessonRequest(request({ parts: sampleParts }));
  assert.equal(res.status, 422);
  assert.equal(mock.mock.callCount(), 1);
  assert.match((await res.json()).error, /insufficient evidence/i);

  mock.mock.mockImplementation(async () => new Response('secret upstream trace', { status: 429 }));
  const limited = await lessonRequest(request({ parts: sampleParts, mode: 'exam' }));
  assert.equal(limited.status, 429);
  assert.doesNotMatch(await limited.text(), /secret upstream/);
});
