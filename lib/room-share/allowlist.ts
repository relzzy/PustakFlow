import {
  ALLOWED_SHARE_PAYLOAD_KEYS,
  FORBIDDEN_SHARE_KEYS,
  MAX_SHARE_EXCERPT_CHARS,
  MAX_SHARE_QUESTION_CHARS,
  type BuildSharePayloadInput,
  type BuildSharePayloadResult,
  type RoomShareConnectionState,
  type RoomShareDestination,
  type RoomSharePayload,
  type RoomShareSelectionSnapshot,
  type RoomShareSubmitState,
} from './types';

const ALLOWED_KEY_SET = new Set<string>(ALLOWED_SHARE_PAYLOAD_KEYS);
const FORBIDDEN_KEY_SET = new Set<string>(FORBIDDEN_SHARE_KEYS);

export function normalizeExcerpt(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function validateShareQuestion(question: string): {
  ok: boolean;
  trimmed: string;
  length: number;
  tooLong: boolean;
} {
  const trimmed = question.trim();
  const length = trimmed.length;
  return {
    ok: length > 0 && length <= MAX_SHARE_QUESTION_CHARS,
    trimmed,
    length,
    tooLong: length > MAX_SHARE_QUESTION_CHARS,
  };
}

export function validateShareExcerpt(excerpt: string): {
  ok: boolean;
  normalized: string;
  length: number;
  tooLong: boolean;
} {
  const normalized = normalizeExcerpt(excerpt);
  const length = Array.from(normalized).length;
  return {
    ok: length > 0 && length <= MAX_SHARE_EXCERPT_CHARS,
    normalized,
    length,
    tooLong: length > MAX_SHARE_EXCERPT_CHARS,
  };
}

export function selectionsMatch(
  a: RoomShareSelectionSnapshot | null | undefined,
  b: RoomShareSelectionSnapshot | null | undefined,
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.docId === b.docId &&
    a.revision === b.revision &&
    a.page === b.page &&
    a.start === b.start &&
    a.end === b.end &&
    normalizeExcerpt(a.text) === normalizeExcerpt(b.text)
  );
}

/**
 * Returns true if the reader's quote selection has changed since the preview
 * snapshot was taken while quote sharing is enabled.
 */
export function isSelectionStale(params: {
  includeQuote: boolean;
  currentSelection?: RoomShareSelectionSnapshot | null;
  previewSelection?: RoomShareSelectionSnapshot | null;
}): boolean {
  if (!params.includeQuote) return false;
  if (!params.currentSelection && !params.previewSelection) return false;
  if (!params.previewSelection || !params.currentSelection) return true;
  return !selectionsMatch(params.currentSelection, params.previewSelection);
}

export function isDestinationWritable(
  destination: RoomShareDestination | null | undefined,
  accessRevoked: boolean = false,
): boolean {
  if (accessRevoked || !destination) return false;
  if (!destination.eligible || !destination.joined) return false;
  return destination.accessState === 'joined';
}

export function canIncludeQuote(destination: RoomShareDestination | null | undefined): boolean {
  if (!destination) return false;
  return destination.allowQuotes !== false;
}

/**
 * Builds the strictly allowlisted room-share payload (CHE-36).
 * Only roomId, optional parentId, question, optional approvedExcerpt, and
 * clientSendId are ever constructed — extra properties on input objects are
 * intentionally ignored and never copied through.
 */
export function buildSharePayload(input: BuildSharePayloadInput): BuildSharePayloadResult {
  const roomId = typeof input.roomId === 'string' ? input.roomId.trim() : '';
  if (!roomId) {
    return {
      ok: false,
      code: 'missing_room',
      reason: 'Choose an eligible destination room before sharing.',
    };
  }

  const clientSendId = typeof input.clientSendId === 'string' ? input.clientSendId.trim() : '';
  if (!clientSendId) {
    return {
      ok: false,
      code: 'missing_client_send_id',
      reason: 'A stable send ID is required before sharing.',
    };
  }

  const q = validateShareQuestion(typeof input.question === 'string' ? input.question : '');
  if (!q.trimmed) {
    return {
      ok: false,
      code: 'empty_question',
      reason: 'Write a question before previewing or sharing.',
    };
  }
  if (q.tooLong) {
    return {
      ok: false,
      code: 'question_too_long',
      reason: `Keep your question within ${MAX_SHARE_QUESTION_CHARS} characters.`,
    };
  }

  if (input.previewConfirmed === false) {
    return {
      ok: false,
      code: 'preview_required',
      reason: 'Review and confirm the final preview before sending.',
    };
  }

  const parentId = typeof input.parentId === 'string' ? input.parentId.trim() : '';
  const includeQuote = input.includeQuote === true;

  let approvedExcerpt: string | undefined;
  if (includeQuote) {
    if (input.quotePermissionGranted !== true) {
      return {
        ok: false,
        code: 'quote_permission_required',
        reason: 'Confirm permission to include a short quote, or send your question alone.',
      };
    }

    if (
      isSelectionStale({
        includeQuote: true,
        currentSelection: input.currentSelection,
        previewSelection: input.previewSelection,
      })
    ) {
      return {
        ok: false,
        code: 'stale_selection',
        reason: 'Your selection changed. Refresh the preview before sharing this quote.',
      };
    }

    const rawExcerpt =
      typeof input.excerpt === 'string'
        ? input.excerpt
        : (input.previewSelection?.text ?? input.currentSelection?.text ?? '');
    const ex = validateShareExcerpt(rawExcerpt);
    if (!ex.normalized) {
      return {
        ok: false,
        code: 'quote_empty',
        reason: 'No excerpt is selected to quote. Send your question alone instead.',
      };
    }
    if (ex.tooLong) {
      return {
        ok: false,
        code: 'quote_too_long',
        reason: `Shorten the approved quote to ${MAX_SHARE_EXCERPT_CHARS} characters or fewer.`,
      };
    }
    approvedExcerpt = ex.normalized;
  }

  // Construct a fresh object literal with strictly allowlisted keys only.
  const payload: RoomSharePayload = {
    roomId,
    ...(parentId ? { parentId } : {}),
    question: q.trimmed,
    ...(approvedExcerpt !== undefined ? { approvedExcerpt } : {}),
    clientSendId,
  };

  return { ok: true, payload };
}

/**
 * Returns any keys present on a candidate object that are not in the strict
 * allowlist (including explicitly forbidden private fields).
 */
export function findDisallowedShareKeys(candidate: unknown): string[] {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return ['<non-object>'];
  }
  return Object.keys(candidate as Record<string, unknown>).filter(
    (key) => !ALLOWED_KEY_SET.has(key) || FORBIDDEN_KEY_SET.has(key),
  );
}

export function hasForbiddenShareKeys(candidate: unknown): boolean {
  return findDisallowedShareKeys(candidate).length > 0;
}

export function assertAllowlistedSharePayload(candidate: unknown): candidate is RoomSharePayload {
  const disallowed = findDisallowedShareKeys(candidate);
  if (disallowed.length > 0) return false;
  const obj = candidate as Record<string, unknown>;
  if (typeof obj.roomId !== 'string' || !obj.roomId.trim()) return false;
  if (typeof obj.question !== 'string' || !obj.question.trim()) return false;
  if (typeof obj.clientSendId !== 'string' || !obj.clientSendId.trim()) return false;
  if (obj.parentId !== undefined && typeof obj.parentId !== 'string') return false;
  if (obj.approvedExcerpt !== undefined && typeof obj.approvedExcerpt !== 'string') return false;
  return true;
}

export function canSubmitShare(params: {
  destination: RoomShareDestination | null | undefined;
  accessRevoked?: boolean;
  connectionState: RoomShareConnectionState;
  submitState: RoomShareSubmitState;
  previewConfirmed: boolean;
  payloadResult: BuildSharePayloadResult;
}): boolean {
  if (params.connectionState === 'offline') return false;
  if (params.submitState === 'submitting' || params.submitState === 'sent') return false;
  if (!isDestinationWritable(params.destination, params.accessRevoked)) return false;
  if (!params.previewConfirmed) return false;
  return params.payloadResult.ok;
}
