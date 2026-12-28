import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  lessonCacheKey,
  lessonJsonSchema,
  lessonMaxInput,
  lessonPromptVersion,
  resolveLessonResponse,
  validateLessonGraph,
  validateLessonRequest,
  verifyLessonPayload,
  type LessonModelOutput,
} from '../lib/lesson';
import type { Fragment, Passage } from '../lib/explanation';

const parts: Fragment[] = [
  {
    id: 'p4-b0',
    start: 100,
    text: 'Raw data is preprocessed before features are selected for model training.',
  },
  {
    id: 'p4-b80',
    start: 180,
    text: 'ಓದು\n   Mean squared error measures average squared prediction error.',
  },
];

function validOutput(): LessonModelOutput {
  return {
    supported: true,
    title: 'Machine Learning Pipeline',
    summary: 'Data moves from preprocessing and feature selection to model training and error checks.',
    sections: [
      {
        heading: 'Preparing data',
        explanation: 'Clean raw inputs and choose useful features prior to training.',
        citations: [{ blockId: 'p4-b0', quote: 'Raw data is preprocessed' }],
      },
    ],
    terms: [
      {
        term: 'Mean squared error',
        definition: 'Average of squared differences between predicted and true values.',
        blockId: 'p4-b80',
        quote: 'ಓದು Mean squared error',
      },
    ],
    table: {
      caption: 'Pipeline stages',
      headers: ['Stage', 'Purpose'],
      rows: [
        ['Preprocessing', 'Prepare raw inputs'],
        ['Evaluation', 'Check squared error'],
      ],
      blockId: 'p4-b0',
    },
    equations: [
      {
        label: 'MSE',
        expression: 'MSE = (1/n) Σ(yᵢ - ŷᵢ)²',
        explanation: 'Average squared difference across observations.',
        blockId: 'p4-b80',
      },
    ],
    diagram: {
      kind: 'flowchart',
      nodes: [
        {
          id: 'prep',
          label: 'Preprocess',
          summary: 'Clean raw data first.',
          blockId: 'p4-b0',
          quote: 'Raw data is preprocessed',
        },
        {
          id: 'train',
          label: 'Train model',
          summary: 'Fit model using selected features.',
          blockId: 'p4-b0',
          quote: 'features are selected for model training',
        },
      ],
      edges: [{ id: 'e1', from: 'prep', to: 'train', label: '  next  ' }],
    },
  };
}

test('validates lesson request bounds and rejects bad block IDs', () => {
  const ok = validateLessonRequest({
    parts: parts.map(({ id, text }) => ({ id, text })),
    mode: 'visual',
    language: 'kn',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.mode, 'visual');
    assert.equal(ok.value.language, 'kn');
  }

  assert.equal(
    validateLessonRequest({ parts: [{ id: 'p4-b0', text: 'x'.repeat(lessonMaxInput + 1) }] }).ok,
    false,
  );
  assert.equal(
    validateLessonRequest({ parts: [{ id: 'bad-id', text: 'Hello' }] }).ok,
    false,
  );
  assert.equal(
    validateLessonRequest({
      parts: [
        { id: 'p4-b0', text: 'Hello' },
        { id: 'p4-b0', text: 'Duplicate' },
      ],
    }).ok,
    false,
  );
  assert.equal(
    validateLessonRequest({ parts: [{ id: 'p4-b0', text: 'Hello' }], extra: true }).ok,
    false,
  );
});

test('accepts valid lesson, normalizes quotes with document offsets, and trims edge labels', () => {
  const outcome = verifyLessonPayload(parts, validOutput());
  assert.equal(outcome.ok, true);
  if (!outcome.ok || !outcome.supported) return;

  assert.equal(outcome.lesson.terms[0].citation.quote, 'ಓದು\n   Mean squared error');
  assert.equal(outcome.lesson.terms[0].citation.start, 180);
  assert.equal(
    outcome.lesson.terms[0].citation.end,
    180 + 'ಓದು\n   Mean squared error'.length,
  );
  assert.equal(outcome.lesson.diagram.edges[0].label, 'next');

  // Re-verifying server payload (start: 0) against local fragments restores local offsets.
  const serverChecked = verifyLessonPayload(
    parts.map((p) => ({ ...p, start: 0 })),
    validOutput(),
  );
  assert.equal(serverChecked.ok && serverChecked.supported, true);
  if (!serverChecked.ok || !serverChecked.supported) return;
  const resolved = resolveLessonResponse(parts, { lesson: serverChecked.lesson });
  assert.equal(resolved.ok, true);
  if (!resolved.ok) return;
  assert.equal(resolved.value.diagram.nodes[0].citation.start, 100);
});

test('allows honest supported=false decline payload', () => {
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
  const outcome = verifyLessonPayload(parts, declined);
  assert.deepEqual(outcome, { ok: true, supported: false });
});

test('rejects dangling edges, self-loops, duplicate IDs, and bad node/edge counts', () => {
  const base = validOutput().diagram;
  assert.equal(validateLessonGraph({ ...base, nodes: [base.nodes[0]], edges: [] }).ok, false);
  assert.equal(
    validateLessonGraph({
      ...base,
      nodes: [base.nodes[0], { ...base.nodes[1], id: base.nodes[0].id }],
    }).ok,
    false,
  );
  assert.equal(
    validateLessonGraph({
      ...base,
      edges: [{ id: 'self', from: 'prep', to: 'prep', label: null }],
    }).ok,
    false,
  );
  assert.equal(
    validateLessonGraph({
      ...base,
      edges: [{ id: 'bad', from: 'prep', to: 'ghost', label: null }],
    }).ok,
    false,
  );
  assert.equal(
    validateLessonGraph({
      ...base,
      edges: [
        { id: 'e1', from: 'prep', to: 'train', label: null },
        { id: 'e1', from: 'train', to: 'prep', label: null },
      ],
    }).ok,
    false,
  );
});

test('rejects invented quotes, unknown blockIds, and ragged tables', () => {
  const badQuote = validOutput();
  badQuote.diagram.nodes[0].quote = 'Invented claim not in source';
  assert.equal(verifyLessonPayload(parts, badQuote).ok, false);

  const badTableBlock = validOutput();
  badTableBlock.table!.blockId = 'p99-b0';
  assert.equal(verifyLessonPayload(parts, badTableBlock).ok, false);

  const raggedTable = validOutput();
  raggedTable.table!.rows = [['Only one cell']];
  assert.equal(verifyLessonPayload(parts, raggedTable).ok, false);

  const badEqBlock = validOutput();
  badEqBlock.equations[0].blockId = 'p99-b0';
  assert.equal(verifyLessonPayload(parts, badEqBlock).ok, false);

  const badSectionBlock = validOutput();
  badSectionBlock.sections[0].citations[0].blockId = 'p99-b0';
  assert.equal(verifyLessonPayload(parts, badSectionBlock).ok, false);
});

test('strict JSON schema marks every top-level field required and rejects extras', () => {
  const format = lessonJsonSchema(['s1', 's2']);
  assert.equal(format.json_schema.strict, true);
  assert.equal(format.json_schema.schema.additionalProperties, false);
  assert.deepEqual(format.json_schema.schema.required, [
    'supported',
    'title',
    'summary',
    'sections',
    'terms',
    'table',
    'equations',
    'diagram',
  ]);
});

test('lessonCacheKey varies with mode, language, model, and prompt version', async () => {
  const passage: Passage = {
    doc: 'doc-1',
    page: 4,
    revision: 'local-1',
    selection: false,
    parts,
    truncated: false,
  };
  assert.equal(lessonPromptVersion, 'lesson-4');
  const k1 = await lessonCacheKey(passage, 'visual', 'en', 'model-a');
  const k2 = await lessonCacheKey(passage, 'visual', 'en', 'model-a');
  const k3 = await lessonCacheKey(passage, 'exam', 'en', 'model-a');
  const k4 = await lessonCacheKey(passage, 'visual', 'kn', 'model-a');
  const k5 = await lessonCacheKey(passage, 'visual', 'en', 'model-b');
  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
  assert.notEqual(k1, k4);
  assert.notEqual(k1, k5);
});
