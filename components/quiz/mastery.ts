import type { ConceptMastery } from '@/lib/repository';
import { maxTranslateChars } from '@/lib/voice';

export type MasteryStatus = 'weak' | 'revising' | 'strong';

export type MasteryChip = {
  concept: string;
  hits: number;
  misses: number;
  accuracy: number;
  status: MasteryStatus;
  hasAdaptNote: boolean;
};

export function summarizeMastery(records: ConceptMastery[]): MasteryChip[] {
  return records
    .filter((r) => r.hits + r.misses > 0)
    .map((r) => {
      const total = r.hits + r.misses;
      const accuracy = r.hits / total;
      const status: MasteryStatus =
        accuracy < 0.6 ? 'weak' : accuracy < 0.85 ? 'revising' : 'strong';
      return {
        concept: r.concept,
        hits: r.hits,
        misses: r.misses,
        accuracy,
        status,
        hasAdaptNote: Boolean(r.adaptNote),
      };
    })
    .sort((a, b) => a.accuracy - b.accuracy || a.concept.localeCompare(b.concept));
}

export function clipTranslateText(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxTranslateChars) return trimmed;
  const slice = trimmed.slice(0, maxTranslateChars);
  const lastSpace = slice.lastIndexOf(' ');
  return (lastSpace > maxTranslateChars * 0.7 ? slice.slice(0, lastSpace) : slice).trim();
}
