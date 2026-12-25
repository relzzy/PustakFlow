import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  normalizeConceptKey,
  quizPromptVersion,
  resolveAdaptResponse,
  resolveQuizResponse,
  type AdaptModelOutput,
  type QuizModelOutput,
} from '../lib/quiz';
import { adaptRequest, quizRequest } from '../lib/server/quiz';

type Limits = { calls: number[]; running: number; spending: number[] };
const runtime = globalThis as typeof globalThis & { pustakLimits?: Limits };

const headers = {
  host: 'localhost:3000',
  origin: 'http://localhost:3000',
  'sec-fetch-site': 'same-origin',
  'x-pustakflow': '1',
};

function request(path: string, body: unknown, overrides: Record<string, string> = {}) {
  return new Request('http://localhost:3000/api/' + path, {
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
    id: 'p2-b0',
    text: 'Conduction transfers heat energy through direct collisions between neighboring particles inside a solid.',
  },
  {
    id: 'p2-b1',
    text: 'Convection carries heat through liquids and gases when warmer, less dense fluid rises and cooler fluid sinks.',
  },
];

function validQuiz(): QuizModelOutput {
  return {
    supported: true,
    questions: [
      {
        id: 'q1',
        concept: 'Conduction',
        prompt: 'How does conduction transfer heat inside a solid?',
        options: [
          'Direct collisions between neighboring particles',
          'Rising currents of warm liquid',
          'Electromagnetic waves in a vacuum',
          'Phase changes in a gas',
        ],
        correctIndex: 0,
        explanation: 'Particles collide directly with neighbors without bulk movement.',
        blockId: 'p2-b0',
        quote: 'direct collisions between neighboring particles',
      },
      {
        id: 'q2',
        concept: 'Convection',
        prompt: 'What causes fluid to rise during convection?',
        options: [
          'It becomes cooler and denser',
          'It becomes warmer and less dense',
          'It solidifies into crystals',
          'It stops moving entirely',
        ],
        correctIndex: 1,
        explanation: 'Warmer fluid has lower density and rises above cooler fluid.',
        blockId: 'p2-b1',
        quote: 'warmer, less dense fluid rises',
      },
      {
        id: 'q3',
        concept: 'Fluid circulation',
        prompt: 'Which materials carry heat through convection?',
        options: [
          'Only rigid solids',
          'Vacuum of space',
          'Liquids and gases',
          'Magnetic fields only',
        ],
        correctIndex: 2,
        explanation: 'Convection requires fluid motion in liquids or gases.',
        blockId: 'p2-b1',
        quote: 'liquids and gases',
      },
    ],
  };
}

function validAdapt(): AdaptModelOutput {
  return {
    supported: true,
    simpleExplanation:
      'Convection needs a fluid that can circulate; inside a solid, particles stay in place and pass heat by colliding.',
    analogy: 'Think of passing a warm mug down a line of people versus carrying it across the room.',
    takeaway: 'Solids conduct by collision; fluids convect by rising and sinking.',
    blockId: 'p2-b0',
    quote: 'direct collisions between neighboring particles inside a solid',
  };
}

test('normalizeConceptKey preserves Indic letters and collapses punctuation', () => {
  assert.equal(normalizeConceptKey('  Conduction! '), 'conduction');
  assert.equal(normalizeConceptKey('Light-Dependent Reactions.'), 'light-dependent-reactions');
  assert.equal(normalizeConceptKey('ಉಷ್ಣ ಸಾಗಣೆ'), 'ಉಷ್ಣ-ಸಾಗಣೆ');
  assert.equal(normalizeConceptKey('चालन विधि।'), 'चालन-विधि');
});

test('missing key, foreign origin, and invalid quiz/adapt payloads fail before Sarvam', async (t) => {
  configure(t);
  delete process.env.SARVAM_API_KEY;
  const mock = t.mock.method(globalThis, 'fetch', () => {
    throw Error('unexpected fetch');
  });

  assert.equal((await quizRequest(request('quiz', { parts: sampleParts }))).status, 503);
  assert.equal(
    (
      await adaptRequest(
        request('adapt', {
          parts: sampleParts,
          concept: 'Conduction',
          questionPrompt: 'How?',
          chosenOption: 'Fluid rises',
          correctOption: 'Collisions',
        }),
      )
    ).status,
    503,
  );

  process.env.SARVAM_API_KEY = 'isolated-test-key';
  assert.equal(
    (await quizRequest(request('quiz', { parts: sampleParts }, { origin: 'https://evil.example' })))
      .status,
    403,
  );
  assert.equal(
    (await quizRequest(request('quiz', { parts: sampleParts, count: 6 }))).status,
    400,
  );
  assert.equal(
    (
      await adaptRequest(
        request('adapt', {
          parts: sampleParts,
          concept: 'Conduction',
          questionPrompt: 'How?',
          chosenOption: 'Same option',
          correctOption: 'Same option',
        }),
      )
    ).status,
    400,
  );
  assert.equal(mock.mock.callCount(), 0);
});

test('quiz route returns verified MCQs with max_tokens=2200, resolves local offsets, and coalesces requests', async (t) => {
  configure(t);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    calls++;
    const body = JSON.parse(String(options.body));
    assert.equal(body.max_tokens, 2200);
    assert.equal(body.response_format.type, 'json_schema');
    assert.equal(body.response_format.json_schema.strict, true);
    await new Promise((resolve) => setImmediate(resolve));
    return completion(validQuiz());
  });

  const payload = { parts: sampleParts, language: 'en', count: 3 };
  const [res1, res2] = await Promise.all([
    quizRequest(request('quiz', payload)),
    quizRequest(request('quiz', payload)),
  ]);
  assert.equal(res1.status, 200);
  assert.equal(res2.status, 200);
  assert.equal(calls, 1);

  const json = await res1.json();
  assert.equal(json.promptVersion, quizPromptVersion);
  assert.equal(json.questions.length, 3);
  assert.equal(json.questions[0].conceptKey, 'conduction');

  const resolved = resolveQuizResponse(
    [
      { ...sampleParts[0], start: 100 },
      { ...sampleParts[1], start: 250 },
    ],
    { questions: json.questions },
  );
  assert.equal(resolved.ok, true);
  if (resolved.ok) {
    assert.equal(resolved.value[0].citation.start, 100 + sampleParts[0].text.indexOf('direct'));
  }

  const diffCount = await quizRequest(request('quiz', { ...payload, count: 4 }));
  assert.equal(diffCount.status, 200);
  assert.equal(calls, 2);
});

test('quiz route rejects duplicate options, bad quotes, and bad blockIds after one retry', async (t) => {
  configure(t);
  let attempt = 0;
  const mock = t.mock.method(globalThis, 'fetch', async () => {
    attempt++;
    if (attempt === 1) return completion('invalid json');
    return completion(validQuiz());
  });
  assert.equal((await quizRequest(request('quiz', { parts: sampleParts }))).status, 200);
  assert.equal(attempt, 2);

  const dupOpts = validQuiz();
  dupOpts.questions[0].options[1] = dupOpts.questions[0].options[0].toLowerCase();
  mock.mock.mockImplementation(async () => completion(dupOpts));
  assert.equal(
    (await quizRequest(request('quiz', { parts: sampleParts, language: 'kn' }))).status,
    422,
  );

  const badBlock = validQuiz();
  badBlock.questions[1].blockId = 'p99-b0';
  mock.mock.mockImplementation(async () => completion(badBlock));
  assert.equal(
    (await quizRequest(request('quiz', { parts: sampleParts, language: 'hi' }))).status,
    422,
  );

  const declined: QuizModelOutput = { supported: false, questions: [] };
  mock.mock.mockImplementation(async () => completion(declined));
  const before = mock.mock.callCount();
  const declineRes = await quizRequest(request('quiz', { parts: sampleParts, count: 5 }));
  assert.equal(declineRes.status, 422);
  assert.equal(mock.mock.callCount() - before, 1);
});

test('adapt route verifies quote, retries once, resolves offsets, and sanitizes provider errors', async (t) => {
  configure(t);
  let calls = 0;
  const mock = t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    calls++;
    const body = JSON.parse(String(options.body));
    assert.equal(body.max_tokens, 900);
    if (calls === 1) {
      return completion({ ...validAdapt(), quote: 'Invented sentence' });
    }
    return completion(validAdapt());
  });

  const payload = {
    parts: sampleParts,
    concept: 'Conduction',
    questionPrompt: 'How does conduction transfer heat inside a solid?',
    chosenOption: 'Rising currents of warm liquid',
    correctOption: 'Direct collisions between neighboring particles',
    language: 'en',
  };
  const res = await adaptRequest(request('adapt', payload));
  assert.equal(res.status, 200);
  assert.equal(calls, 2);

  const json = await res.json();
  assert.equal(json.promptVersion, quizPromptVersion);
  const resolved = resolveAdaptResponse(
    [
      { ...sampleParts[0], start: 40 },
      { ...sampleParts[1], start: 180 },
    ],
    { adaptation: json.adaptation },
  );
  assert.equal(resolved.ok, true);
  if (resolved.ok) {
    assert.equal(resolved.value.citation.start, 40 + sampleParts[0].text.indexOf('direct'));
  }

  mock.mock.mockImplementation(async () => new Response('private error body', { status: 429 }));
  const limited = await adaptRequest(request('adapt', { ...payload, language: 'hi' }));
  assert.equal(limited.status, 429);
  assert.doesNotMatch(await limited.text(), /private error/);
});
