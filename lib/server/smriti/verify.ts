import { locate } from '../../source';
import {
  SMRITI_CONTRACT_VERSION,
  smritiCompareModelOutputSchema,
  smritiModelOutputSchema,
  type SmritiApprovedPassage,
  type SmritiCompare,
  type SmritiCompareModelCitation,
  type SmritiGroundedResponse,
  type SmritiInsufficientEvidenceResponse,
  type SmritiModelCitation,
  type SmritiPassage,
  type SmritiPassageLabel,
  type SmritiVerifiedCitation,
} from '../../smriti-contract';

export type VerifyCitationResult =
  | { ok: true; citation: SmritiVerifiedCitation }
  | { ok: false; reason: string };

export type VerifySmritiOutcome =
  | { ok: true; response: SmritiGroundedResponse }
  | { ok: true; response: SmritiInsufficientEvidenceResponse }
  | { ok: false; code: 'malformed_output' | 'ungrounded_output'; reason: string };

/**
 * Strictly verifies a single candidate citation against the confirmed passage.
 * - Rejects unknown partIndex (prevents cross-block spoofing).
 * - Rejects mismatched revision.
 * - When start/end offsets are provided, requires an exact verbatim slice match within
 *   both the claimed part and passage.text bounds (never falls back to guessing).
 * - When start/end are omitted (both null), requires a unique match inside the claimed part;
 *   ambiguous repeated quotes without exact offsets are rejected.
 */
export function verifySmritiCitation(
  passage: SmritiPassage,
  candidate: SmritiModelCitation,
): VerifyCitationResult {
  if (candidate.revision !== passage.revision) {
    return { ok: false, reason: 'Citation revision does not match confirmed passage revision.' };
  }

  const part = passage.parts.find((p) => p.index === candidate.partIndex);
  if (!part) {
    return { ok: false, reason: 'Citation references an unknown passage partIndex.' };
  }

  const quote = candidate.quote;
  if (!quote.length || !quote.trim()) {
    return { ok: false, reason: 'Citation quote cannot be empty.' };
  }

  const hasStart = candidate.start !== null;
  const hasEnd = candidate.end !== null;

  if (hasStart !== hasEnd) {
    return { ok: false, reason: 'Citation offsets must provide both start and end or neither.' };
  }

  let start: number;
  let end: number;
  let verifiedQuote: string;

  if (hasStart && hasEnd) {
    start = candidate.start!;
    end = candidate.end!;
    if (!Number.isInteger(start) || !Number.isInteger(end)) {
      return { ok: false, reason: 'Citation offsets must be integers.' };
    }
    if (start < 0 || end <= start || end > passage.text.length) {
      return { ok: false, reason: 'Citation offsets are out of passage bounds.' };
    }
    if (start < part.start || end > part.end) {
      return { ok: false, reason: 'Citation offsets fall outside the claimed passage part.' };
    }
    const slice = passage.text.slice(start, end);
    if (slice !== quote) {
      return { ok: false, reason: 'Citation quote does not match passage.text at [start, end).' };
    }
    verifiedQuote = slice;
  } else {
    const hit = locate(part.text, quote);
    if (!hit) {
      return { ok: false, reason: 'Citation quote was not found in the claimed passage part.' };
    }
    if (!hit.unique) {
      return {
        ok: false,
        reason: 'Citation quote is ambiguous (appears multiple times without exact offsets).',
      };
    }
    start = part.start + hit.start;
    end = part.start + hit.end;
    if (start < part.start || end > part.end || end <= start || end > passage.text.length) {
      return { ok: false, reason: 'Resolved citation offsets fall outside passage bounds.' };
    }
    verifiedQuote = passage.text.slice(start, end);
    if (!verifiedQuote.trim()) {
      return { ok: false, reason: 'Resolved citation quote is empty.' };
    }
  }

  const citation: SmritiVerifiedCitation = {
    quote: verifiedQuote,
    partIndex: part.index,
    start,
    end,
    revision: passage.revision,
    ...(passage.page !== undefined ? { page: passage.page } : {}),
  };

  return { ok: true, citation };
}

/**
 * Strictly verifies a comparison citation against ONLY its own claimed passage (`'A'` or `'B'`).
 * - Rejects unknown/missing passageLabel.
 * - Rejects mismatched docId or revision (prevents crossed citations).
 * - Rejects quotes copied from the other passage even if identical offsets happen to be in range.
 */
export function verifySmritiCompareCitation(
  compare: SmritiCompare,
  candidate: SmritiCompareModelCitation,
): VerifyCitationResult {
  const target: SmritiApprovedPassage | undefined = compare.passages.find(
    (p) => p.label === candidate.passageLabel,
  );
  if (!target) {
    return { ok: false, reason: 'Citation references an unknown passage label.' };
  }
  if (candidate.docId !== target.docId) {
    return {
      ok: false,
      reason: `Citation docId does not match passage ${target.label}.`,
    };
  }
  if (candidate.revision !== target.revision) {
    return {
      ok: false,
      reason: `Citation revision does not match passage ${target.label}.`,
    };
  }

  const checked = verifySmritiCitation(target, {
    quote: candidate.quote,
    partIndex: candidate.partIndex,
    start: candidate.start,
    end: candidate.end,
    revision: candidate.revision,
  });
  if (!checked.ok) {
    return {
      ok: false,
      reason: `Passage ${target.label}: ${checked.reason}`,
    };
  }

  const label: SmritiPassageLabel = target.label;
  return {
    ok: true,
    citation: {
      ...checked.citation,
      passageLabel: label,
      docId: target.docId,
    },
  };
}

/**
 * Verifies raw model output against the strict smriti-1 contract and confirmed passage.
 * Never allows a grounded response through with zero citations or any unverified quote.
 */
export function verifySmritiModelOutput(
  passage: SmritiPassage,
  raw: unknown,
): VerifySmritiOutcome {
  const parsed = smritiModelOutputSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      code: 'malformed_output',
      reason: 'Model output did not match the smriti-1 schema.',
    };
  }

  const value = parsed.data;

  if (value.status === 'insufficient_evidence') {
    const reason = value.reason.trim();
    if (!reason) {
      return {
        ok: false,
        code: 'malformed_output',
        reason: 'Insufficient-evidence output requires a non-empty reason.',
      };
    }
    const suggestions = value.suggestions.map((s) => s.trim()).filter(Boolean);
    const response: SmritiInsufficientEvidenceResponse = {
      version: SMRITI_CONTRACT_VERSION,
      status: 'insufficient_evidence',
      reason,
      ...(suggestions.length > 0 ? { suggestions } : {}),
    };
    return { ok: true, response };
  }

  const answer = value.answer.trim();
  if (!answer) {
    return {
      ok: false,
      code: 'malformed_output',
      reason: 'Grounded output requires a non-empty answer.',
    };
  }

  if (value.citations.length === 0) {
    return {
      ok: false,
      code: 'ungrounded_output',
      reason: 'Grounded output must include at least one verified citation.',
    };
  }

  const verifiedCitations: SmritiVerifiedCitation[] = [];
  const seenSpan = new Set<string>();

  for (const candidate of value.citations) {
    const checked = verifySmritiCitation(passage, candidate);
    if (!checked.ok) {
      return {
        ok: false,
        code: 'ungrounded_output',
        reason: checked.reason,
      };
    }
    const spanKey = `${checked.citation.partIndex}:${checked.citation.start}:${checked.citation.end}`;
    if (!seenSpan.has(spanKey)) {
      seenSpan.add(spanKey);
      verifiedCitations.push(checked.citation);
    }
  }

  const response: SmritiGroundedResponse = {
    version: SMRITI_CONTRACT_VERSION,
    status: 'grounded',
    answer,
    citations: verifiedCitations,
  };
  return { ok: true, response };
}

/**
 * Verifies raw model output for two-passage comparison mode.
 * Every citation MUST prove its exact originating passage (`'A'` or `'B'`), docId, revision,
 * partIndex, quote, and offsets. Crossed citations fail the entire response as ungrounded_output.
 */
export function verifySmritiCompareModelOutput(
  compare: SmritiCompare,
  raw: unknown,
): VerifySmritiOutcome {
  const parsed = smritiCompareModelOutputSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      code: 'malformed_output',
      reason: 'Comparison model output did not match the smriti-1 schema.',
    };
  }

  const value = parsed.data;

  if (value.status === 'insufficient_evidence') {
    const reason = value.reason.trim();
    if (!reason) {
      return {
        ok: false,
        code: 'malformed_output',
        reason: 'Insufficient-evidence output requires a non-empty reason.',
      };
    }
    const suggestions = value.suggestions.map((s) => s.trim()).filter(Boolean);
    const response: SmritiInsufficientEvidenceResponse = {
      version: SMRITI_CONTRACT_VERSION,
      status: 'insufficient_evidence',
      reason,
      ...(suggestions.length > 0 ? { suggestions } : {}),
    };
    return { ok: true, response };
  }

  const answer = value.answer.trim();
  if (!answer) {
    return {
      ok: false,
      code: 'malformed_output',
      reason: 'Grounded output requires a non-empty answer.',
    };
  }

  if (value.citations.length === 0) {
    return {
      ok: false,
      code: 'ungrounded_output',
      reason: 'Grounded comparison output must include at least one verified citation.',
    };
  }

  const verifiedCitations: SmritiVerifiedCitation[] = [];
  const seenSpan = new Set<string>();

  for (const candidate of value.citations) {
    const checked = verifySmritiCompareCitation(compare, candidate);
    if (!checked.ok) {
      return {
        ok: false,
        code: 'ungrounded_output',
        reason: checked.reason,
      };
    }
    const spanKey = `${checked.citation.passageLabel}:${checked.citation.docId}:${checked.citation.partIndex}:${checked.citation.start}:${checked.citation.end}`;
    if (!seenSpan.has(spanKey)) {
      seenSpan.add(spanKey);
      verifiedCitations.push(checked.citation);
    }
  }

  const response: SmritiGroundedResponse = {
    version: SMRITI_CONTRACT_VERSION,
    status: 'grounded',
    answer,
    citations: verifiedCitations,
  };
  return { ok: true, response };
}
