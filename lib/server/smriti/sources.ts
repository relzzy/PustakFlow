import 'server-only';
import { z } from 'zod';
import { lessonSources } from '../lesson-sources';
import {
  smritiJsonSchema,
  smritiModelOutputSchema,
  SMRITI_MAX_CITATIONS,
  type SmritiPassage,
  type SmritiModelCitation,
} from '../../smriti-contract';

export function passageSources(passage: SmritiPassage) {
  const sources = new Map<string, SmritiModelCitation>();
  for (const part of passage.parts) {
    let cursor = 0;
    for (const { quote } of lessonSources([{ id: String(part.index), text: part.text }]).values()) {
      // Advance inside this exact part so repeated sentences retain their own offsets.
      const startInPart = part.text.indexOf(quote, cursor);
      if (startInPart < 0) continue;
      cursor = startInPart + quote.length;
      const start = part.start + startInPart;
      sources.set('s' + (sources.size + 1), {
        partIndex: part.index,
        revision: passage.revision,
        quote,
        start,
        end: start + quote.length,
      });
    }
  }
  return sources;
}

export function sourceFormat(ids: string[]) {
  const { json_schema: format } = smritiJsonSchema;
  return {
    type: 'json_schema',
    json_schema: {
      ...format,
      schema: {
        ...format.schema,
        properties: {
          ...format.schema.properties,
          citations: { type: 'array', items: { type: 'string', enum: ids } },
        },
      },
    },
  };
}

const draft = smritiModelOutputSchema.extend({
  citations: z.array(z.string()).max(SMRITI_MAX_CITATIONS),
});

export function materializeCitations(raw: unknown, sources: ReturnType<typeof passageSources>) {
  const parsed = draft.safeParse(raw);
  // Legacy structured citations still have to pass the full original verifier.
  if (!parsed.success) return raw;
  const citations = parsed.data.citations.map((id) => sources.get(id));
  if (citations.some((c) => !c)) return undefined;
  return { ...parsed.data, citations };
}
