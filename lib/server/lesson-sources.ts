import 'server-only';
import { z } from 'zod';
import {
  lessonDiagramNodeSchema,
  lessonDiagramSchema,
  lessonEquationSchema,
  lessonMaxQuote,
  lessonModelOutputSchema,
  lessonSectionSchema,
  lessonTableSchema,
  lessonTermSchema,
  type LessonModelOutput,
  type LessonRequest,
} from '../lesson';

type Source = { blockId: string; quote: string };

const MAX_BATCH_SOURCES = 120;
const BATCH_THRESHOLD_CHARS = 6000;

// The model selects a passage span. Only the server copies the actual text into a citation.
export function lessonSources(parts: LessonRequest['parts']) {
  const sources = new Map<string, Source>();
  const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });
  const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
  const totalChars = parts.reduce((sum, p) => sum + p.text.length, 0);

  if (totalChars > BATCH_THRESHOLD_CHARS) {
    // Keep JSON schema enum compact on 50-page batches while sampling verbatim quotes from every part.
    const perPart = Math.max(1, Math.floor(MAX_BATCH_SOURCES / Math.max(1, parts.length)));
    for (const part of parts) {
      if (sources.size >= MAX_BATCH_SOURCES) break;
      const clean = part.text.trim();
      if (!clean) continue;
      if (clean.length <= lessonMaxQuote) {
        sources.set('s' + (sources.size + 1), { blockId: part.id, quote: clean });
        continue;
      }
      const slots = Math.min(perPart, MAX_BATCH_SOURCES - sources.size);
      for (let i = 0; i < slots; i++) {
        const approxStart =
          slots === 1 ? 0 : Math.floor((i * (clean.length - Math.min(clean.length, lessonMaxQuote))) / (slots - 1));
        let start = approxStart;
        if (start > 0 && start < clean.length) {
          const nextSpace = clean.indexOf(' ', start);
          if (nextSpace >= 0 && nextSpace - start < 40) start = nextSpace + 1;
        }
        let end = Math.min(clean.length, start + lessonMaxQuote);
        if (end < clean.length) {
          const lastSpace = clean.lastIndexOf(' ', end);
          if (lastSpace > start + 80) end = lastSpace;
        }
        const quote = clean.slice(start, end).trim();
        if (quote) sources.set('s' + (sources.size + 1), { blockId: part.id, quote });
        if (sources.size >= MAX_BATCH_SOURCES) break;
      }
    }
    return sources;
  }

  for (const part of parts) {
    for (const { segment } of segmenter.segment(part.text)) {
      let remaining = segment.trim();
      while (remaining) {
        let end = remaining.length;
        if (end > lessonMaxQuote) {
          end = remaining.lastIndexOf(' ', lessonMaxQuote);
          // For unbroken OCR text, keep Indic marks attached to the base character.
          if (end < 1) {
            end = graphemes.segment(remaining).containing(lessonMaxQuote)!.index;
            if (!end) break;
          }
        }
        const quote = remaining.slice(0, end).trim();
        sources.set('s' + (sources.size + 1), { blockId: part.id, quote });
        remaining = remaining.slice(end).trim();
      }
    }
  }
  return sources;
}

const ref = { sourceId: z.string() };
const evidence = { blockId: true, quote: true } as const;
const draftSchema = lessonModelOutputSchema.extend({
  sections: z
    .array(
      lessonSectionSchema.extend({
        citations: z.array(z.strictObject(ref)).length(1),
      }),
    )
    .max(4),
  terms: z.array(lessonTermSchema.omit(evidence).extend(ref)).max(6),
  table: lessonTableSchema.omit({ blockId: true }).extend(ref).nullable(),
  equations: z.array(lessonEquationSchema.omit({ blockId: true }).extend(ref)).max(3),
  diagram: lessonDiagramSchema.extend({
    nodes: z.array(lessonDiagramNodeSchema.omit(evidence).extend(ref)).max(6),
  }),
});

export function expandLesson(
  raw: unknown,
  sources: Map<string, Source>,
): LessonModelOutput | undefined {
  const draft = draftSchema.safeParse(raw);
  if (!draft.success) return;
  const { sections, terms, table, equations, diagram } = draft.data;
  const refs = [
    ...sections.flatMap((s) => s.citations),
    ...terms,
    ...(table ? [table] : []),
    ...equations,
    ...diagram.nodes,
  ];
  if (refs.some((item) => !sources.has(item.sourceId))) return;
  function cite<T extends { sourceId: string }>({ sourceId, ...rest }: T) {
    return { ...rest, ...sources.get(sourceId)! };
  }
  function link<T extends { sourceId: string }>({ sourceId, ...rest }: T) {
    return { ...rest, blockId: sources.get(sourceId)!.blockId };
  }
  return {
    ...draft.data,
    sections: sections.map((s) => ({ ...s, citations: s.citations.map(cite) })),
    terms: terms.map(cite),
    table: table && link(table),
    equations: equations.map(link),
    diagram: { ...diagram, nodes: diagram.nodes.map(cite) },
  };
}
