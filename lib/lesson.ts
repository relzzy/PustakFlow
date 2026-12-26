import { z } from 'zod';
import { maxInput, verifyQuote, type Fragment, type Passage } from './explanation';

export const lessonPromptVersion = 'lesson-3';
export const lessonMaxInput = maxInput;
export const lessonMaxBlocks = 24;
export const lessonBlockIdPattern = /^[ps]\d+-b\d+$/;

export const lessonModes = ['visual', 'simplified', 'exam'] as const;
export type LessonMode = (typeof lessonModes)[number];

export const lessonLanguages = [
  'en',
  'kn',
  'hi',
  'ta',
  'te',
  'ml',
  'bn',
  'mr',
  'gu',
  'pa',
  'od',
] as const;
export type LessonLanguage = (typeof lessonLanguages)[number];

export const LESSON_LANGUAGE_LABELS: Record<LessonLanguage, string> = {
  en: 'English',
  kn: 'ಕನ್ನಡ',
  hi: 'हिन्दी',
  ta: 'தமிழ்',
  te: 'తెలుగు',
  ml: 'മലയാളം',
  bn: 'বাংলা',
  mr: 'मराठी',
  gu: 'ગુજરાતી',
  pa: 'ਪੰਜਾਬੀ',
  od: 'ଓଡ଼ିଆ',
};

export const lessonDiagramKinds = ['flowchart', 'concept_map'] as const;
export type LessonDiagramKind = (typeof lessonDiagramKinds)[number];

export const lessonRequestSchema = z
  .object({
    parts: z
      .array(
        z
          .object({
            id: z.string().regex(lessonBlockIdPattern),
            text: z.string().min(1).max(lessonMaxInput),
          })
          .strict(),
      )
      .min(1)
      .max(lessonMaxBlocks),
    mode: z.enum(lessonModes).default('visual'),
    language: z.enum(lessonLanguages).default('en'),
  })
  .strict();

export type LessonRequest = z.infer<typeof lessonRequestSchema>;

export const lessonMaxQuote = 600;
const evidenceQuoteSchema = z
  .object({
    blockId: z.string().min(1).max(64),
    quote: z.string().min(1).max(lessonMaxQuote),
  })
  .strict();

export const lessonSectionSchema = z
  .object({
    heading: z.string().min(1).max(160),
    explanation: z.string().min(1).max(1200),
    citations: z.array(evidenceQuoteSchema).min(1).max(3),
  })
  .strict();

export const lessonTermSchema = z
  .object({
    term: z.string().min(1).max(120),
    definition: z.string().min(1).max(500),
    blockId: z.string().min(1).max(64),
    quote: z.string().min(1).max(lessonMaxQuote),
  })
  .strict();

export const lessonTableSchema = z
  .object({
    caption: z.string().min(1).max(160),
    headers: z.array(z.string().min(1).max(80)).min(2).max(5),
    rows: z.array(z.array(z.string().max(180)).min(2).max(5)).min(1).max(8),
    blockId: z.string().min(1).max(64),
  })
  .strict();

export const lessonEquationSchema = z
  .object({
    label: z.string().min(1).max(120),
    expression: z.string().min(1).max(240),
    explanation: z.string().min(1).max(400),
    blockId: z.string().min(1).max(64),
  })
  .strict();

export const lessonDiagramNodeSchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/),
    label: z.string().min(1).max(80),
    summary: z.string().min(1).max(360),
    blockId: z.string().min(1).max(64),
    quote: z.string().min(1).max(lessonMaxQuote),
  })
  .strict();

export const lessonDiagramEdgeSchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/),
    from: z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/),
    to: z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/),
    label: z.string().max(80).nullable(),
  })
  .strict();

export const lessonDiagramSchema = z
  .object({
    kind: z.enum(lessonDiagramKinds),
    nodes: z.array(lessonDiagramNodeSchema).max(6),
    edges: z.array(lessonDiagramEdgeSchema).max(8),
  })
  .strict();

// Lesson after the server has expanded model-selected source IDs to original evidence.
// All fields are required; table and edge labels are nullable; equations may be [].
// When supported is false, callers ignore lesson content fields and show an honest decline.
export const lessonModelOutputSchema = z
  .object({
    supported: z.boolean(),
    title: z.string().max(180),
    summary: z.string().max(600),
    sections: z.array(lessonSectionSchema).max(4),
    terms: z.array(lessonTermSchema).max(6),
    table: lessonTableSchema.nullable(),
    equations: z.array(lessonEquationSchema).max(3),
    diagram: lessonDiagramSchema,
  })
  .strict();

export type LessonModelOutput = z.infer<typeof lessonModelOutputSchema>;

const nodeId = { type: 'string', enum: ['n1', 'n2', 'n3', 'n4', 'n5'] };
export function lessonJsonSchema(sourceIds: string[]) {
  const sourceId = { type: 'string', enum: sourceIds };
  return {
    type: 'json_schema',
    json_schema: {
      name: 'interactive_lesson',
      strict: true,
      schema: {
        type: 'object',
        properties: {
          supported: { type: 'boolean' },
          title: { type: 'string' },
          summary: { type: 'string' },
          sections: {
            type: 'array',
            maxItems: 2,
            items: {
              type: 'object',
              properties: {
                heading: { type: 'string' },
                explanation: { type: 'string' },
                citations: {
                  type: 'array',
                  maxItems: 1,
                  items: {
                    type: 'object',
                    properties: {
                      sourceId,
                    },
                    required: ['sourceId'],
                    additionalProperties: false,
                  },
                },
              },
              required: ['heading', 'explanation', 'citations'],
              additionalProperties: false,
            },
          },
          terms: {
            type: 'array',
            maxItems: 3,
            items: {
              type: 'object',
              properties: {
                term: { type: 'string' },
                definition: { type: 'string' },
                sourceId,
              },
              required: ['term', 'definition', 'sourceId'],
              additionalProperties: false,
            },
          },
          table: {
            anyOf: [
              {
                type: 'object',
                properties: {
                  caption: { type: 'string' },
                  headers: { type: 'array', items: { type: 'string' } },
                  rows: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
                  sourceId,
                },
                required: ['caption', 'headers', 'rows', 'sourceId'],
                additionalProperties: false,
              },
              { type: 'null' },
            ],
          },
          equations: {
            type: 'array',
            maxItems: 2,
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                expression: { type: 'string' },
                explanation: { type: 'string' },
                sourceId,
              },
              required: ['label', 'expression', 'explanation', 'sourceId'],
              additionalProperties: false,
            },
          },
          diagram: {
            type: 'object',
            properties: {
              kind: { type: 'string', enum: [...lessonDiagramKinds] },
              nodes: {
                type: 'array',
                maxItems: 5,
                items: {
                  type: 'object',
                  properties: {
                    id: nodeId,
                    label: { type: 'string' },
                    summary: { type: 'string' },
                    sourceId,
                  },
                  required: ['id', 'label', 'summary', 'sourceId'],
                  additionalProperties: false,
                },
              },
              edges: {
                type: 'array',
                maxItems: 6,
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string', enum: ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'] },
                    from: nodeId,
                    to: nodeId,
                    label: { anyOf: [{ type: 'string' }, { type: 'null' }] },
                  },
                  required: ['id', 'from', 'to', 'label'],
                  additionalProperties: false,
                },
              },
            },
            required: ['kind', 'nodes', 'edges'],
            additionalProperties: false,
          },
        },
        required: [
          'supported',
          'title',
          'summary',
          'sections',
          'terms',
          'table',
          'equations',
          'diagram',
        ],
        additionalProperties: false,
      },
    },
  } as const;
}

export type VerifiedQuote = {
  blockId: string;
  quote: string;
  start: number;
  end: number;
};

export type VerifiedLessonSection = {
  heading: string;
  explanation: string;
  citations: VerifiedQuote[];
};

export type VerifiedLessonTerm = {
  term: string;
  definition: string;
  citation: VerifiedQuote;
};

export type LessonTable = z.infer<typeof lessonTableSchema>;
export type LessonEquation = z.infer<typeof lessonEquationSchema>;
export type LessonDiagramNode = z.infer<typeof lessonDiagramNodeSchema>;
export type LessonDiagramEdge = z.infer<typeof lessonDiagramEdgeSchema>;
export type LessonDiagram = z.infer<typeof lessonDiagramSchema>;

export type VerifiedLessonDiagramNode = {
  id: string;
  label: string;
  summary: string;
  citation: VerifiedQuote;
};

export type VerifiedLesson = {
  title: string;
  summary: string;
  sections: VerifiedLessonSection[];
  terms: VerifiedLessonTerm[];
  table: LessonTable | null;
  equations: LessonEquation[];
  diagram: {
    kind: LessonDiagramKind;
    nodes: VerifiedLessonDiagramNode[];
    edges: LessonDiagramEdge[];
  };
};

export type LessonResponse = {
  lesson: VerifiedLesson;
  model: string;
  promptVersion: string;
  mode: LessonMode;
  language: LessonLanguage;
};

export type LessonErrorResponse = { error: string };

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; reason: string };

export function validateLessonRequest(raw: unknown): ValidationResult<LessonRequest> {
  const parsed = lessonRequestSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: 'Invalid lesson request payload.' };
  const { parts } = parsed.data;
  if (parts.reduce((sum, part) => sum + part.text.length, 0) > lessonMaxInput)
    return { ok: false, reason: 'Choose a shorter section for the lesson.' };
  if (parts.some((part) => !part.text.trim()))
    return { ok: false, reason: 'Every passage block must contain text.' };
  if (new Set(parts.map((part) => part.id)).size !== parts.length)
    return { ok: false, reason: 'Duplicate passage block IDs are not allowed.' };
  return { ok: true, value: parsed.data };
}

export function validateLessonGraph(diagram: LessonDiagram): ValidationResult<LessonDiagram> {
  if (diagram.nodes.length < 2)
    return { ok: false, reason: 'Diagram must contain at least two nodes.' };
  if (diagram.edges.length < 1)
    return { ok: false, reason: 'Diagram must contain at least one edge.' };
  const nodeIds = new Set<string>();
  for (const node of diagram.nodes) {
    if (nodeIds.has(node.id)) return { ok: false, reason: `Duplicate diagram node ID: ${node.id}` };
    nodeIds.add(node.id);
  }
  const edgeIds = new Set<string>();
  for (const edge of diagram.edges) {
    if (edgeIds.has(edge.id)) return { ok: false, reason: `Duplicate diagram edge ID: ${edge.id}` };
    edgeIds.add(edge.id);
    if (edge.from === edge.to)
      return { ok: false, reason: `Diagram edge ${edge.id} cannot point to itself.` };
    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to))
      return { ok: false, reason: `Diagram edge ${edge.id} references a missing node.` };
  }
  return { ok: true, value: diagram };
}

export type VerifyLessonOutcome =
  | { ok: true; supported: false }
  | { ok: true; supported: true; lesson: VerifiedLesson }
  | { ok: false; reason: string };

// Pure shared validator used by both the server route (CHE-3) and the browser (CHE-4/CHE-5).
// Server callers pass fragments with start: 0; client callers pass document-relative offsets.
export function verifyLessonPayload(parts: Fragment[], raw: unknown): VerifyLessonOutcome {
  const parsed = lessonModelOutputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: 'Lesson response did not match the schema.' };
  const data = parsed.data;
  if (!data.supported) return { ok: true, supported: false };

  const title = data.title.trim();
  const summary = data.summary.trim();
  if (!title || !summary) return { ok: false, reason: 'Lesson title and summary are required.' };
  if (data.sections.length < 1)
    return { ok: false, reason: 'Lesson must include at least one section.' };

  const validBlockIds = new Set(parts.map((p) => p.id));

  const sections: VerifiedLessonSection[] = [];
  for (const section of data.sections) {
    const heading = section.heading.trim();
    const explanation = section.explanation.trim();
    if (!heading || !explanation)
      return { ok: false, reason: 'Lesson sections cannot have empty headings or explanations.' };
    const citations: VerifiedQuote[] = [];
    for (const c of section.citations) {
      const hit = verifyQuote(parts, c.blockId, c.quote);
      if (!hit) return { ok: false, reason: `Unverified quote in section "${heading}".` };
      citations.push(hit);
    }
    sections.push({ heading, explanation, citations });
  }

  const terms: VerifiedLessonTerm[] = [];
  for (const item of data.terms) {
    const term = item.term.trim();
    const definition = item.definition.trim();
    if (!term || !definition)
      return { ok: false, reason: 'Key terms cannot be blank.' };
    const hit = verifyQuote(parts, item.blockId, item.quote);
    if (!hit) return { ok: false, reason: `Unverified quote for term "${term}".` };
    terms.push({ term, definition, citation: hit });
  }

  let table: LessonTable | null = null;
  if (data.table) {
    if (!validBlockIds.has(data.table.blockId))
      return { ok: false, reason: `Unknown blockId on table: ${data.table.blockId}` };
    const columnCount = data.table.headers.length;
    if (data.table.rows.some((row) => row.length !== columnCount))
      return { ok: false, reason: 'Every table row must match the header column count.' };
    table = {
      caption: data.table.caption.trim(),
      headers: data.table.headers.map((h) => h.trim()),
      rows: data.table.rows.map((row) => row.map((cell) => cell.trim())),
      blockId: data.table.blockId,
    };
  }

  const equations: LessonEquation[] = [];
  for (const eq of data.equations) {
    if (!validBlockIds.has(eq.blockId))
      return { ok: false, reason: `Unknown blockId on equation: ${eq.blockId}` };
    equations.push({
      label: eq.label.trim(),
      expression: eq.expression.trim(),
      explanation: eq.explanation.trim(),
      blockId: eq.blockId,
    });
  }

  const graphCheck = validateLessonGraph(data.diagram);
  if (!graphCheck.ok) return graphCheck;

  const nodes: VerifiedLessonDiagramNode[] = [];
  for (const node of data.diagram.nodes) {
    const label = node.label.trim();
    const nodeSummary = node.summary.trim();
    if (!label || !nodeSummary)
      return { ok: false, reason: 'Diagram nodes cannot have empty labels or summaries.' };
    const hit = verifyQuote(parts, node.blockId, node.quote);
    if (!hit) return { ok: false, reason: `Unverified quote on diagram node "${node.id}".` };
    nodes.push({ id: node.id, label, summary: nodeSummary, citation: hit });
  }

  const edges: LessonDiagramEdge[] = data.diagram.edges.map((edge) => ({
    id: edge.id,
    from: edge.from,
    to: edge.to,
    label: edge.label === null ? null : edge.label.trim() || null,
  }));

  return {
    ok: true,
    supported: true,
    lesson: {
      title,
      summary,
      sections,
      terms,
      table,
      equations,
      diagram: { kind: data.diagram.kind, nodes, edges },
    },
  };
}

// Re-verify a server LessonResponse against local document-offset fragments.
// Ensures client-side citation jumps always resolve exact document { start, end } offsets.
export function resolveLessonResponse(
  parts: Fragment[],
  response: { lesson: VerifiedLesson },
): ValidationResult<VerifiedLesson> {
  const { lesson } = response;
  const candidate: LessonModelOutput = {
    supported: true,
    title: lesson.title,
    summary: lesson.summary,
    sections: lesson.sections.map((s) => ({
      heading: s.heading,
      explanation: s.explanation,
      citations: s.citations.map((c) => ({ blockId: c.blockId, quote: c.quote })),
    })),
    terms: lesson.terms.map((t) => ({
      term: t.term,
      definition: t.definition,
      blockId: t.citation.blockId,
      quote: t.citation.quote,
    })),
    table: lesson.table,
    equations: lesson.equations,
    diagram: {
      kind: lesson.diagram.kind,
      nodes: lesson.diagram.nodes.map((n) => ({
        id: n.id,
        label: n.label,
        summary: n.summary,
        blockId: n.citation.blockId,
        quote: n.citation.quote,
      })),
      edges: lesson.diagram.edges,
    },
  };
  const checked = verifyLessonPayload(parts, candidate);
  if (!checked.ok) return checked;
  if (!checked.supported) return { ok: false, reason: 'Lesson response was empty.' };
  return { ok: true, value: checked.lesson };
}

export async function lessonCacheKey(
  passage: Passage,
  mode: LessonMode,
  language: LessonLanguage,
  model: string,
) {
  const bytes = new TextEncoder().encode(
    JSON.stringify([
      lessonPromptVersion,
      model,
      mode,
      language,
      passage.doc,
      passage.page,
      passage.revision,
      passage.selection,
      passage.parts,
    ]),
  );
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');
}
