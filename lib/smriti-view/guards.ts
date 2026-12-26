import type { SmritiCitation, SmritiResult, SmritiReviewState, SmritiScope } from './types';

export const MIN_UNAMBIGUOUS_EXCERPT_CHARS = 24;

/**
 * Ensures a verified result matches the currently approved document and revision
 * so stale responses after edits or switches never render as current evidence.
 */
export function isResultFresh(
  result: SmritiResult | null | undefined,
  scope: SmritiScope | null | undefined,
): result is SmritiResult {
  if (!result || !scope) return false;
  return result.docId === scope.docId && result.revision === scope.revision;
}

/**
 * Short or ambiguous excerpts require a fresh user-confirmed preview before
 * expanding the scope sent to any server route.
 */
export function needsExpansionPreview(scope: SmritiScope | null | undefined): boolean {
  if (!scope) return false;
  if (scope.ambiguous || scope.tooShort) return true;
  return scope.excerpt.trim().length < MIN_UNAMBIGUOUS_EXCERPT_CHARS;
}

/**
 * Preserves the last verified result when a newer attempt fails, as long as it
 * still belongs to the exact same document and revision.
 */
export function selectDisplayResult(
  current: SmritiResult | null | undefined,
  lastSuccessful: SmritiResult | null | undefined,
  scope: SmritiScope | null | undefined,
): { result: SmritiResult | null; preserved: boolean } {
  if (isResultFresh(current, scope)) {
    return { result: current, preserved: false };
  }
  if (isResultFresh(lastSuccessful, scope)) {
    return { result: lastSuccessful, preserved: true };
  }
  return { result: null, preserved: false };
}

/**
 * Prevents duplicate saves, saves while pending, or saving stale/ungrounded cards.
 */
export function canSaveReview(
  scope: SmritiScope | null | undefined,
  result: SmritiResult | null | undefined,
  reviewState: SmritiReviewState = 'idle',
): boolean {
  if (reviewState === 'saving' || reviewState === 'saved') return false;
  if (!isResultFresh(result, scope)) return false;
  if (result.insufficientEvidence) return false;
  return result.citations.length > 0 || Boolean(result.correction);
}

export function validCitations(citations: readonly SmritiCitation[]): SmritiCitation[] {
  return citations.filter(
    (c) =>
      c.blockId.trim().length > 0 &&
      c.quote.trim().length > 0 &&
      Number.isInteger(c.start) &&
      Number.isInteger(c.end) &&
      c.end >= c.start,
  );
}
