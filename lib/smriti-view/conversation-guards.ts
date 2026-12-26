import {
  SMRITI_MAX_QUESTION_CHARS,
  SMRITI_MAX_TOTAL_TURN_CHARS,
  SMRITI_MAX_TURN_CHARS,
  SMRITI_MAX_TURNS,
  isRetryableSmritiError,
  type SmritiTurn,
  type SmritiVerifiedCitation,
} from '@/lib/smriti-contract/index';
import { getSmritiConversationCopy } from './conversation-copy';
import {
  DEFAULT_SMRITI_CAPABILITIES,
  type SmritiCapabilities,
  type SmritiComparisonPreview,
  type SmritiConversationError,
  type SmritiConversationTurn,
  type SmritiVoiceInputState,
} from './conversation-types';
import type { SmritiCitation, SmritiLanguage, SmritiScope } from './types';

export function resolveCapabilities(
  overrides?: Partial<SmritiCapabilities>,
): SmritiCapabilities {
  return {
    ...DEFAULT_SMRITI_CAPABILITIES,
    ...overrides,
  };
}

/**
 * Checks whether two scopes represent the exact same excerpt revision and span.
 */
export function scopesMatch(
  a: SmritiScope | null | undefined,
  b: SmritiScope | null | undefined,
): boolean {
  if (!a || !b) return false;
  return (
    a.docId === b.docId &&
    a.revision === b.revision &&
    a.page === b.page &&
    a.start === b.start &&
    a.end === b.end &&
    a.excerpt === b.excerpt
  );
}

/**
 * Returns true if any prior turn belongs to a different document or revision
 * than the currently confirmed scope.
 */
export function isScopeContextStale(
  activeScope: SmritiScope | null | undefined,
  turns: readonly SmritiConversationTurn[],
): boolean {
  if (!activeScope || turns.length === 0) return false;
  return turns.some(
    (turn) => turn.docId !== activeScope.docId || turn.revision !== activeScope.revision,
  );
}

/**
 * For two-passage comparison, if either passage changed since the last preview
 * or generated comparison result, require a fresh user-confirmed preview.
 */
export function isComparisonStale(
  comparison: SmritiComparisonPreview | null | undefined,
): boolean {
  if (!comparison) return false;
  if (!comparison.confirmed) return true;
  if (comparison.resultPrimary && !scopesMatch(comparison.primary, comparison.resultPrimary)) {
    return true;
  }
  if (comparison.resultSecondary && !scopesMatch(comparison.secondary, comparison.resultSecondary)) {
    return true;
  }
  return false;
}

/**
 * Truncates preview snippets without splitting surrogate pairs.
 */
export function truncateSnippet(text: string, maxChars: number = 96): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  const points = Array.from(normalized);
  if (points.length <= maxChars) return normalized;
  return `${points.slice(0, Math.max(1, maxChars - 1)).join('').trimEnd()}…`;
}

/**
 * Normalizes and validates a turn selection against CHE-26's turn count and
 * total character limits.
 */
export function buildIncludedTurns(
  turns: readonly SmritiConversationTurn[],
  selectedTurnIds: readonly string[],
): { includedTurns: SmritiTurn[]; includedTurnIds: string[]; totalChars: number } {
  const selected = new Set(selectedTurnIds);
  const includedTurns: SmritiTurn[] = [];
  const includedTurnIds: string[] = [];
  let totalChars = 0;

  for (const turn of turns) {
    if (!selected.has(turn.id)) continue;
    const trimmed = turn.text.trim();
    if (!trimmed) continue;
    if (includedTurns.length >= SMRITI_MAX_TURNS) break;

    const bounded = Array.from(trimmed).slice(0, SMRITI_MAX_TURN_CHARS).join('');
    if (totalChars + bounded.length > SMRITI_MAX_TOTAL_TURN_CHARS) break;

    includedTurns.push({ role: turn.role, text: bounded });
    includedTurnIds.push(turn.id);
    totalChars += bounded.length;
  }

  return { includedTurns, includedTurnIds, totalChars };
}

/**
 * Determines whether checking an additional turn stays within CHE-26's limits.
 */
export function canSelectTurn(
  turns: readonly SmritiConversationTurn[],
  selectedTurnIds: readonly string[],
  turnId: string,
): boolean {
  if (selectedTurnIds.includes(turnId)) return true;
  const candidate = turns.find((t) => t.id === turnId);
  if (!candidate || !candidate.text.trim()) return false;

  const current = buildIncludedTurns(turns, selectedTurnIds);
  if (current.includedTurns.length >= SMRITI_MAX_TURNS) return false;
  const nextLen = Math.min(Array.from(candidate.text.trim()).length, SMRITI_MAX_TURN_CHARS);
  return current.totalChars + nextLen <= SMRITI_MAX_TOTAL_TURN_CHARS;
}

export function validateDraftQuestion(question: string): {
  ok: boolean;
  trimmed: string;
  length: number;
  tooLong: boolean;
} {
  const trimmed = question.trim();
  const length = question.length;
  const tooLong = length > SMRITI_MAX_QUESTION_CHARS;
  return {
    ok: trimmed.length > 0 && !tooLong,
    trimmed,
    length,
    tooLong,
  };
}

export function canSubmitFollowUp(params: {
  question: string;
  activeScope: SmritiScope | null | undefined;
  pending: boolean;
  capabilities: SmritiCapabilities;
  cloudDeclined: boolean;
}): boolean {
  if (!params.capabilities.followUp) return false;
  if (params.cloudDeclined) return false;
  if (params.pending) return false;
  if (!params.activeScope || !params.activeScope.excerpt.trim()) return false;
  return validateDraftQuestion(params.question).ok;
}

export function canRunComparison(params: {
  comparison: SmritiComparisonPreview | null | undefined;
  capabilities: SmritiCapabilities;
  cloudDeclined: boolean;
}): boolean {
  if (!params.capabilities.comparison) return false;
  if (params.cloudDeclined) return false;
  if (!params.comparison) return false;
  if (params.comparison.pending) return false;
  if (!params.comparison.confirmed) return false;
  if (!params.comparison.primary.excerpt.trim() || !params.comparison.secondary.excerpt.trim()) {
    return false;
  }
  return !isComparisonStale(params.comparison);
}

export function canAcceptTranscript(
  voiceInput: SmritiVoiceInputState | null | undefined,
): boolean {
  if (!voiceInput || voiceInput.status !== 'review') return false;
  return Boolean(voiceInput.transcript && voiceInput.transcript.trim().length > 0);
}

export function resolveConversationError(
  error: SmritiConversationError | null | undefined,
  uiLanguage: SmritiLanguage,
): { message: string; retryable: boolean; code: string } | null {
  if (!error) return null;
  const copy = getSmritiConversationCopy(uiLanguage);
  const localized = copy.errors[error.code] ?? error.message;
  const contractRetryable = isRetryableSmritiError(error.code);
  const retryable = error.retryable === undefined ? contractRetryable : error.retryable && contractRetryable;
  return {
    code: error.code,
    message: localized,
    retryable,
  };
}

export function verifiedCitationToView(citation: SmritiVerifiedCitation): SmritiCitation {
  return {
    blockId: `part-${citation.partIndex}`,
    quote: citation.quote,
    start: citation.start,
    end: citation.end,
    ...(citation.page !== undefined ? { page: citation.page } : {}),
  };
}

export function validVerifiedCitations(
  citations: readonly SmritiVerifiedCitation[] | undefined,
): SmritiVerifiedCitation[] {
  if (!citations) return [];
  return citations.filter(
    (c) =>
      c.quote.trim().length > 0 &&
      c.revision.trim().length > 0 &&
      Number.isInteger(c.partIndex) &&
      c.partIndex >= 0 &&
      Number.isInteger(c.start) &&
      Number.isInteger(c.end) &&
      c.end > c.start &&
      c.end - c.start === c.quote.length,
  );
}
