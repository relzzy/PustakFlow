import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { maxSttBytes } from '../lib/voice';
import { sttRequest, translateRequest, ttsRequest } from '../lib/server/speech';

type Limits = { calls: number[]; running: number; spending: number[] };
const runtime = globalThis as typeof globalThis & { pustakLimits?: Limits };

const headers = {
  host: 'localhost:3000',
  origin: 'http://localhost:3000',
  'sec-fetch-site': 'same-origin',
  'x-pustakflow': '1',
};

function jsonReq(path: string, body: unknown, overrides: Record<string, string> = {}) {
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

function formReq(form: FormData, overrides: Record<string, string> = {}) {
  return new Request('http://localhost:3000/api/stt', {
    method: 'POST',
    headers: {
      ...headers,
      'x-request-id': randomUUID(),
      ...overrides,
    },
    body: form,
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
    text: 'Chloroplasts convert light energy into chemical energy during photosynthesis.',
  },
];

test('translate validates bounds, short-circuits same language, calls sarvam-translate:v1, and coalesces', async (t) => {
  configure(t);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    calls++;
    assert.equal(url, 'https://api.sarvam.ai/translate');
    const body = JSON.parse(String(options.body));
    assert.equal(body.model, 'sarvam-translate:v1');
    assert.equal(body.source_language_code, 'en-IN');
    assert.equal(body.target_language_code, 'kn-IN');
    await new Promise((resolve) => setImmediate(resolve));
    return Response.json({ translated_text: 'ದ್ವಿತೀಯ ಸಂಶ್ಲೇಷಣೆ', source_language_code: 'en-IN' });
  });

  // Oversized input rejected before transport.
  assert.equal(
    (await translateRequest(jsonReq('translate', { text: 'a'.repeat(2001), target: 'kn' }))).status,
    400,
  );
  // Same-language request returns cleanly without calling Sarvam.
  const same = await translateRequest(jsonReq('translate', { text: 'Hello', target: 'en', source: 'en' }));
  assert.equal(same.status, 200);
  assert.equal((await same.json()).translatedText, 'Hello');
  assert.equal(calls, 0);

  const [r1, r2] = await Promise.all([
    translateRequest(jsonReq('translate', { text: 'Photosynthesis', target: 'kn' })),
    translateRequest(jsonReq('translate', { text: 'Photosynthesis', target: 'kn' })),
  ]);
  assert.equal(r1.status, 200);
  assert.equal(r2.status, 200);
  assert.equal((await r1.json()).translatedText, 'ದ್ವಿತೀಯ ಸಂಶ್ಲೇಷಣೆ');
  assert.equal(calls, 1);
});

test('tts validates bounds, calls Bulbul with larger response cap, and returns base64 WAV', async (t) => {
  configure(t);
  const largeAudio = Buffer.alloc(90_000, 1).toString('base64'); // > 64 KiB chat cap
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    calls++;
    assert.equal(url, 'https://api.sarvam.ai/text-to-speech');
    const body = JSON.parse(String(options.body));
    assert.equal(body.model, 'bulbul:v3');
    assert.equal(body.target_language_code, 'kn-IN');
    return Response.json({ audios: [largeAudio] });
  });

  assert.equal(
    (await ttsRequest(jsonReq('tts', { text: 'a'.repeat(1201), language: 'kn-IN' }))).status,
    400,
  );
  assert.equal(calls, 0);

  const res = await ttsRequest(jsonReq('tts', { text: 'ನಮಸ್ಕಾರ', language: 'kn-IN' }));
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.mimeType, 'audio/wav');
  assert.equal(data.audioBase64, largeAudio);
  assert.equal(calls, 1);
});

test('stt enforces audio MIME/size, uses neutral filename, and grounds teach-back citations with 1 retry', async (t) => {
  configure(t);

  const badMime = new FormData();
  badMime.append('audio', new Blob(['x'], { type: 'text/plain' }), 'secret.txt');
  badMime.set('language', 'en-IN');
  assert.equal((await sttRequest(formReq(badMime))).status, 400);

  const tooLarge = new FormData();
  tooLarge.append(
    'audio',
    new Blob([new Uint8Array(maxSttBytes + 1)], { type: 'audio/webm' }),
    'big.webm',
  );
  assert.equal((await sttRequest(formReq(tooLarge))).status, 400);

  const missingParts = new FormData();
  missingParts.append('audio', new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm' }), 'a.webm');
  missingParts.set('mode', 'teach_back');
  assert.equal((await sttRequest(formReq(missingParts))).status, 400);

  let evalAttempt = 0;
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    if (url === 'https://api.sarvam.ai/speech-to-text') {
      const fd = options.body as FormData;
      assert.equal((fd.get('file') as File).name, 'clip.webm');
      assert.equal(fd.get('model'), 'saaras:v4');
      return Response.json({
        transcript: 'Plants turn light into chemical energy in chloroplasts.',
        language_code: 'en-IN',
      });
    }
    assert.equal(url, 'https://api.sarvam.ai/v2/chat/completions');
    evalAttempt++;
    const quote =
      evalAttempt === 1
        ? 'Unverified fabricated sentence'
        : 'convert light energy into chemical energy';
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              supported: true,
              understood: ['Light energy converts to chemical energy in chloroplasts'],
              missed: ['Did not mention the name photosynthesis'],
              misconception: null,
              encouragement: 'Great core grasp — add the term photosynthesis next time.',
              blockId: 'p1-b0',
              quote,
            }),
          },
        },
      ],
    });
  });

  const tb = new FormData();
  tb.append(
    'audio',
    new Blob([new Uint8Array([10, 20, 30])], { type: 'audio/webm;codecs=opus' }),
    'private-student-name.webm',
  );
  tb.set('language', 'en-IN');
  tb.set('mode', 'teach_back');
  tb.set('parts', JSON.stringify(sampleParts));

  const res = await sttRequest(formReq(tb));
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(evalAttempt, 2);
  assert.equal(data.languageCode, 'en-IN');
  assert.equal(data.evaluation.citation.blockId, 'p1-b0');
  assert.equal(data.evaluation.citation.quote, 'convert light energy into chemical energy');
});

test('missing key and foreign origin fail before reaching Sarvam on all voice endpoints', async (t) => {
  configure(t);
  delete process.env.SARVAM_API_KEY;
  const mock = t.mock.method(globalThis, 'fetch', () => {
    throw Error('unexpected fetch');
  });

  assert.equal((await translateRequest(jsonReq('translate', { text: 'Hi', target: 'hi' }))).status, 503);
  assert.equal((await ttsRequest(jsonReq('tts', { text: 'Hi', language: 'en-IN' }))).status, 503);
  assert.equal((await sttRequest(formReq(new FormData()))).status, 503);

  process.env.SARVAM_API_KEY = 'isolated-test-key';
  assert.equal(
    (await translateRequest(jsonReq('translate', { text: 'Hi', target: 'hi' }, { origin: 'https://evil.example' }))).status,
    403,
  );
  assert.equal(mock.mock.callCount(), 0);
});
