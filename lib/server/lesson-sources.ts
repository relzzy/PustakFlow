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

// The model selects a passage span. Only the server copies the actual text into a citation.
export function lessonSources(parts: LessonRequest['parts']) {
  const sources = new Map<string, Source>();
  const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });
  const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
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
    .max(2),
  terms: z.array(lessonTermSchema.omit(evidence).extend(ref)).max(3),
  table: lessonTableSchema.omit({ blockId: true }).extend(ref).nullable(),
  equations: z.array(lessonEquationSchema.omit({ blockId: true }).extend(ref)).max(2),
  diagram: lessonDiagramSchema.extend({
    nodes: z.array(lessonDiagramNodeSchema.omit(evidence).extend(ref)).max(5),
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
