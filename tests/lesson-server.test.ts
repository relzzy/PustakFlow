import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  lessonMaxInput,
  lessonPromptVersion,
  resolveLessonResponse,
  type LessonModelOutput,
} from '../lib/lesson';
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

function validLesson() {
  return {
    supported: true,
    title: 'Heat Transfer Basics',
    summary: 'Conduction uses particle collisions in solids; convection moves fluid currents.',
    sections: [
      {
        heading: 'Conduction',
        explanation: 'Energy passes from particle to particle inside solids.',
        citations: [{ sourceId: 's1' }],
      },
    ],
    terms: [
      {
        term: 'Convection',
        definition: 'Heat transport through moving fluids.',
        sourceId: 's2',
      },
    ],
    table: null,
    equations: [],
    diagram: {
      kind: 'concept_map',
      nodes: [
        {
          id: 'n1',
          label: 'Conduction',
          summary: 'Particle collisions in solids.',
          sourceId: 's1',
        },
        {
          id: 'n2',
          label: 'Convection',
          summary: 'Warm fluid rises; cool sinks.',
          sourceId: 's2',
        },
      ],
      edges: [{ id: 'e1', from: 'n1', to: 'n2', label: 'contrast' }],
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
    (await lessonRequest(request({ parts: [{ id: 'p1-b0', text: 'A'.repeat(lessonMaxInput + 1) }] })))
      .status,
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
  const other = await lessonRequest(
    request({ parts: sampleParts, mode: 'visual', language: 'en' }),
  );
  assert.equal(other.status, 200);
  assert.equal(calls, 2);
});

test('accepts a 38-page (~58 KB) batch request with compact source enum and max_tokens=3200', async (t) => {
  configure(t);
  let seenSources = 0;
  let seenMaxTokens = 0;
  const chunk = 'feature engineering selection extraction polynomial interaction pca '.repeat(22);
  const batchParts = Array.from({ length: 38 }, (_, i) => ({
    id: `p${i + 1}-b0`,
    text: `Page ${i + 1}: ${chunk}`,
  }));

  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    seenMaxTokens = body.max_tokens;
    const enumIds: string[] =
      body.response_format.json_schema.schema.properties.sections.items.properties.citations.items
        .properties.sourceId.enum;
    seenSources = enumIds.length;
    const firstId = enumIds[0];
    const midId = enumIds[Math.floor(enumIds.length / 2)];
    const lastId = enumIds[enumIds.length - 1];
    assert.equal(body.response_format.json_schema.schema.properties.sections.maxItems, 4);
    assert.equal(body.response_format.json_schema.schema.properties.terms.maxItems, 6);
    assert.equal(
      body.response_format.json_schema.schema.properties.diagram.properties.nodes.maxItems,
      6,
    );
    return completion({
      supported: true,
      title: 'Feature Engineering Notes',
      summary: 'Overview across all 38 pages.',
      sections: [
        {
          heading: 'Problem and Selection',
          explanation: 'Covers initial techniques across the unit.',
          citations: [{ sourceId: firstId }],
        },
        {
          heading: 'Extraction',
          explanation: 'Covers middle concepts in the unit.',
          citations: [{ sourceId: midId }],
        },
        {
          heading: 'Dimensionality Reduction',
          explanation: 'Covers PCA and closing topics.',
          citations: [{ sourceId: lastId }],
        },
      ],
      terms: [],
      table: null,
      equations: [],
      diagram: {
        kind: 'flowchart',
        nodes: [
          { id: 'n1', label: 'Start unit', summary: 'Initial concepts.', sourceId: firstId },
          { id: 'n2', label: 'Mid unit', summary: 'Middle concepts.', sourceId: midId },
          { id: 'n3', label: 'End unit', summary: 'Later concepts.', sourceId: lastId },
        ],
        edges: [
          { id: 'e1', from: 'n1', to: 'n2', label: 'then' },
          { id: 'e2', from: 'n2', to: 'n3', label: 'then' },
        ],
      },
    });
  });

  const res = await lessonRequest(request({ parts: batchParts, mode: 'visual', language: 'en' }));
  assert.equal(res.status, 200);
  assert.equal(seenMaxTokens, 3200);
  assert.ok(seenSources > 0 && seenSources <= 120, `Expected 1..120 sources, got ${seenSources}`);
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
      Object.assign(bad.terms[0], { quote: 'Fabricated quote absent from passage' });
      return completion(bad);
    }
    return completion(validLesson());
  });
  const fixed = await lessonRequest(request({ parts: sampleParts, mode: 'simplified' }));
  assert.equal(fixed.status, 200);
  assert.equal(attempt, 2);
});

test('rejects unknown source ID, dangling edges, and self-loops after one bounded retry', async (t) => {
  configure(t);
  const badBlock = validLesson();
  badBlock.diagram.nodes[0].sourceId = 's99';

  const mock = t.mock.method(globalThis, 'fetch', async () => completion(badBlock));
  assert.equal((await lessonRequest(request({ parts: sampleParts }))).status, 422);
  assert.equal(mock.mock.callCount(), 2);

  const dangling = validLesson();
  dangling.diagram.edges[0].to = 'missing-node';
  mock.mock.mockImplementation(async () => completion(dangling));
  assert.equal((await lessonRequest(request({ parts: sampleParts, mode: 'exam' }))).status, 422);
  assert.equal(mock.mock.callCount(), 4);

  const selfLoop = validLesson();
  selfLoop.diagram.edges[0].to = selfLoop.diagram.edges[0].from;
  mock.mock.mockImplementation(async () => completion(selfLoop));
  assert.equal((await lessonRequest(request({ parts: sampleParts, language: 'hi' }))).status, 422);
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

for (const [language, word] of [
  ['kn', 'ಶಾಖ'],
  ['hi', 'ऊष्मा'],
] as const) {
  test(
    language + ' translates verified display fields and preserves evidence and graph',
    async (t) => {
      configure(t);
      const draft = {
        ...validLesson(),
        table: {
          sourceId: 's2',
          caption: 'Heat modes',
          headers: ['Type', 'Temperature'],
          rows: [
            ['Convection', '35'],
            ['Conduction', ''],
          ],
        },
        equations: [
          { sourceId: 's1', expression: 'Q = mcΔT', label: 'Heat', explanation: 'Heat absorbed.' },
        ],
      };
      const seen = new Map<string, string>();
      const calls: string[] = [];
      t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
        const body = JSON.parse(String(options.body));
        calls.push(url);
        if (url.endsWith('/completions')) {
          assert.match(body.messages[0].content, /clear English/);
          assert.deepEqual(JSON.parse(body.messages[1].content).sources, [
            { sourceId: 's1', text: sampleParts[0].text },
            { sourceId: 's2', text: sampleParts[1].text },
          ]);
          const node = body.response_format.json_schema.schema.properties.diagram.properties.nodes;
          assert.deepEqual(node.items.properties.sourceId.enum, ['s1', 's2']);
          assert.equal(node.items.properties.quote, undefined);
          return completion(draft);
        }
        assert.equal(body.model, 'sarvam-translate:v1');
        assert.equal(body.source_language_code, 'en-IN');
        assert.equal(body.target_language_code, language + '-IN');
        assert.doesNotMatch(body.input, /Q = mcΔT|p1-b|neighboring particles|denser fluid|\bn1\b/);
        const lines = body.input.split('\n').map((line: string, index: number) => {
          const text = line.replace(/^\[\d+\] /, '');
          assert.ok(!seen.has(text));
          seen.set(text, word + index);
          return '[' + (index + 1) + '] ' + word + index;
        });
        return Response.json({ translated_text: lines.join('\n') });
      });
      const result = await lessonRequest(request({ parts: sampleParts, language }));
      assert.equal(result.status, 200);
      assert.deepEqual(calls, [
        'https://api.sarvam.ai/v2/chat/completions',
        'https://api.sarvam.ai/translate',
      ]);
      const data = await result.json();
      assert.equal(data.language, language);
      const checked = resolveLessonResponse(
        sampleParts.map((p, i) => ({ ...p, start: 120 + i * 200 })),
        data,
      );
      assert.ok(checked.ok);
      const lesson = checked.value;
      assert.equal(lesson.title, seen.get(draft.title));
      assert.equal(lesson.sections[0].explanation, seen.get(draft.sections[0].explanation));
      assert.equal(lesson.terms[0].definition, seen.get(draft.terms[0].definition));
      assert.deepEqual(lesson.table?.rows, [
        [seen.get('Convection'), '35'],
        [seen.get('Conduction'), ''],
      ]);
      assert.equal(lesson.table?.blockId, 'p1-b1');
      assert.equal(lesson.equations[0].expression, 'Q = mcΔT');
      assert.equal(lesson.equations[0].label, seen.get('Heat'));
      assert.equal(lesson.diagram.nodes[0].label, seen.get('Conduction'));
      assert.deepEqual(lesson.diagram.edges[0], {
        ...draft.diagram.edges[0],
        label: seen.get('contrast'),
      });
      assert.deepEqual(lesson.diagram.nodes[1].citation, {
        blockId: 'p1-b1',
        quote: sampleParts[1].text,
        start: 320,
        end: 320 + sampleParts[1].text.length,
      });
      assert.deepEqual(lesson.terms[0].citation, lesson.diagram.nodes[1].citation);
      assert.deepEqual(lesson.sections[0].citations[0], lesson.diagram.nodes[0].citation);
    },
  );
}

test('missing, reordered and untranslated fields fail closed without a second generation', async (t) => {
  configure(t);
  let generations = 0;
  let translations = 0;
  const mock = t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    if (url.endsWith('/completions')) {
      generations++;
      return completion(validLesson());
    }
    const { input } = JSON.parse(String(options.body));
    const lines = input.split('\n').map((_: string, i: number) => '[' + (i + 1) + '] ಹನಿ');
    const invalid = [lines.slice(1).join('\n'), lines.reverse().join('\n'), input];
    return Response.json({ translated_text: invalid[translations++] });
  });
  for (let i = 0; i < 3; i++) {
    const response = await lessonRequest(request({ parts: sampleParts, language: 'kn' }));
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /translation/);
  }
  assert.equal(generations, 3);
  assert.equal(mock.mock.callCount(), 6);
});

test('over-budget translation batches are split and a rate limit never returns a partial lesson', async (t) => {
  configure(t);
  const draft = validLesson();
  draft.sections[0].explanation = 'A'.repeat(1100);
  draft.sections.push({ ...draft.sections[0], explanation: 'B'.repeat(1100) });
  let count = 0;
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    if (url.endsWith('/completions')) return completion(draft);
    const { input } = JSON.parse(String(options.body));
    assert.ok(input.length <= 2000);
    if (++count === 2) return new Response('private provider body', { status: 429 });
    return Response.json({ translated_text: input.replace(/[a-zA-Z]/g, 'क') });
  });
  const result = await lessonRequest(request({ parts: sampleParts, language: 'hi' }));
  assert.equal(count, 2);
  assert.equal(result.status, 429);
  assert.doesNotMatch(await result.text(), /private provider body|diagram/);
});

test('a second sentence in the same block resolves to exact local offsets, including Indic text', async (t) => {
  configure(t);
  const first = 'ನೀರು ಆವಿಯಾಗುತ್ತದೆ. ';
  const second = 'बादलों से वर्षा होती है।';
  const part = { id: 'p2-b0', text: first + second };
  const mock = t.mock.method(globalThis, 'fetch', async () => completion(validLesson()));
  const response = await lessonRequest(request({ parts: [part], language: 'en' }));
  assert.equal(response.status, 200);
  const checked = resolveLessonResponse([{ ...part, start: 100 }], await response.json());
  assert.ok(checked.ok);
  assert.deepEqual(checked.value.diagram.nodes[1].citation, {
    blockId: part.id,
    quote: second,
    start: 100 + first.length,
    end: 100 + part.text.length,
  });
  assert.equal(mock.mock.callCount(), 1);
});

test('a cancelled lesson stops before sending any translation', async (t) => {
  configure(t);
  const controller = new AbortController();
  const req = new Request(request({ parts: sampleParts, language: 'hi' }), {
    signal: controller.signal,
  });
  const mock = t.mock.method(globalThis, 'fetch', async () => {
    controller.abort();
    return completion(validLesson());
  });
  assert.equal((await lessonRequest(req)).ok, false);
  assert.equal(mock.mock.callCount(), 1);
});

test('all batches use their own checked numbering and a failed batch cannot pollute the retry', async (t) => {
  configure(t);
  const draft = validLesson();
  draft.sections[0].explanation = 'First line\n' + 'a'.repeat(1050);
  draft.sections.push({ ...draft.sections[0], explanation: 'b'.repeat(1050) });
  let call = 0;
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    if (url.endsWith('/completions')) return completion(draft);
    const { input } = JSON.parse(String(options.body));
    assert.ok(input.length <= 2000);
    assert.match(input, /^\[1\] /);
    call++;
    if (call === 2) return Response.json({ translated_text: '' });
    const translated_text = input
      .split('\n')
      .map((_: string, i: number) => '[' + (i + 1) + '] हिंदी ' + call + '-' + i)
      .join('\n');
    return Response.json({ translated_text });
  });
  const body = { parts: sampleParts, language: 'hi' };
  assert.equal((await lessonRequest(request(body))).status, 502);
  const retry = await lessonRequest(request(body));
  assert.equal(retry.status, 200);
  const { lesson } = await retry.json();
  assert.match(lesson.sections[0].explanation, /^हिंदी 3-/);
  assert.match(lesson.sections[1].explanation, /^हिंदी 4-/);
  assert.equal(call, 4);
});

test('long unbroken inputs do not split a Kannada grapheme at the quote limit', async (t) => {
  configure(t);
  const prefix = 'a'.repeat(599);
  const suffix = 'ಕಾ'.repeat(10);
  const part = { id: 'p1-b0', text: prefix + suffix };
  t.mock.method(globalThis, 'fetch', async () => completion(validLesson()));
  const result = await lessonRequest(request({ parts: [part] }));
  assert.equal(result.status, 200);
  const { lesson } = await result.json();
  assert.equal(lesson.diagram.nodes[0].citation.quote, prefix);
  assert.equal(lesson.diagram.nodes[1].citation.quote, suffix);
  assert.equal(lesson.diagram.nodes[1].citation.start, prefix.length);
});
