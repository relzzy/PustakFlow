import { z } from 'zod';
import { maxInput } from '../explanation';

export const SMRITI_CONTRACT_VERSION = 'smriti-1' as const;
export const SMRITI_FEATURE_FLAG_ENV = 'SMRITI_FOLLOWUP_ENABLED' as const;

export const SMRITI_MAX_PASSAGE_CHARS = maxInput;
export const SMRITI_MAX_PARTS = 24;
export const SMRITI_MAX_DOC_ID_CHARS = 128;
export const SMRITI_MAX_TITLE_CHARS = 200;
export const SMRITI_MAX_REVISION_CHARS = 128;
export const SMRITI_MAX_QUESTION_CHARS = 500;
export const SMRITI_MAX_TURNS = 6;
export const SMRITI_MAX_TURN_CHARS = 600;
export const SMRITI_MAX_TOTAL_TURN_CHARS = SMRITI_MAX_TURNS * SMRITI_MAX_TURN_CHARS;
export const SMRITI_MAX_ANSWER_CHARS = 2000;
export const SMRITI_MAX_QUOTE_CHARS = 600;
export const SMRITI_MAX_CITATIONS = 6;
export const SMRITI_MAX_REASON_CHARS = 400;
export const SMRITI_MAX_SUGGESTIONS = 3;
export const SMRITI_MAX_SUGGESTION_CHARS = 160;
export const SMRITI_MAX_REQUEST_BYTES = 32768;
export const SMRITI_DEFAULT_REQUEST_TIMEOUT_MS = 25000;
export const SMRITI_MAX_RETRIES = 1;

export const SMRITI_ABORT_REASON = 'smriti_aborted' as const;
export const SMRITI_TIMEOUT_REASON = 'smriti_timeout' as const;

export const SMRITI_LANGUAGES = ['en', 'kn', 'hi'] as const;
export type SmritiLanguage = (typeof SMRITI_LANGUAGES)[number];

export const SMRITI_LEVELS = ['simple', 'standard', 'deep'] as const;
export type SmritiLevel = (typeof SMRITI_LEVELS)[number];

export const SMRITI_TURN_ROLES = ['user', 'assistant'] as const;
export type SmritiTurnRole = (typeof SMRITI_TURN_ROLES)[number];

export const SMRITI_ERROR_CODES = [
  'feature_disabled',
  'invalid_request',
  'origin_forbidden',
  'quota_exceeded',
  'upstream_timeout',
  'aborted',
  'malformed_output',
  'ungrounded_output',
  'upstream_error',
] as const;
export type SmritiErrorCode = (typeof SMRITI_ERROR_CODES)[number];

export const SMRITI_ERROR_STATUS: Record<SmritiErrorCode, number> = {
  feature_disabled: 503,
  invalid_request: 400,
  origin_forbidden: 403,
  quota_exceeded: 429,
  upstream_timeout: 504,
  aborted: 499,
  malformed_output: 502,
  ungrounded_output: 422,
  upstream_error: 502,
};

export const SMRITI_ERROR_RETRYABLE: Record<SmritiErrorCode, boolean> = {
  feature_disabled: false,
  invalid_request: false,
  origin_forbidden: false,
  quota_exceeded: false,
  upstream_timeout: true,
  aborted: false,
  malformed_output: true,
  ungrounded_output: true,
  upstream_error: true,
};

export function isRetryableSmritiError(code: SmritiErrorCode): boolean {
  return SMRITI_ERROR_RETRYABLE[code];
}

export const smritiPartSchema = z
  .object({
    index: z.number().int().min(0).max(100000),
    text: z.string().min(1).max(SMRITI_MAX_PASSAGE_CHARS),
    start: z.number().int().min(0).max(SMRITI_MAX_PASSAGE_CHARS),
    end: z.number().int().min(1).max(SMRITI_MAX_PASSAGE_CHARS),
  })
  .strict();

export type SmritiPart = z.infer<typeof smritiPartSchema>;

export const smritiPassageSchema = z
  .object({
    docId: z.string().min(1).max(SMRITI_MAX_DOC_ID_CHARS),
    title: z.string().min(1).max(SMRITI_MAX_TITLE_CHARS).optional(),
    page: z.number().int().min(1).max(100000).optional(),
    revision: z.string().min(1).max(SMRITI_MAX_REVISION_CHARS),
    text: z.string().min(1).max(SMRITI_MAX_PASSAGE_CHARS),
    parts: z.array(smritiPartSchema).min(1).max(SMRITI_MAX_PARTS),
  })
  .strict();

export type SmritiPassage = z.infer<typeof smritiPassageSchema>;

export const smritiTurnSchema = z
  .object({
    role: z.enum(SMRITI_TURN_ROLES),
    text: z.string().min(1).max(SMRITI_MAX_TURN_CHARS),
  })
  .strict();

export type SmritiTurn = z.infer<typeof smritiTurnSchema>;

export const smritiRequestSchema = z
  .object({
    version: z.literal(SMRITI_CONTRACT_VERSION),
    confirmed: z.literal(true),
    passage: smritiPassageSchema,
    question: z.string().min(1).max(SMRITI_MAX_QUESTION_CHARS),
    turns: z.array(smritiTurnSchema).max(SMRITI_MAX_TURNS).optional(),
    language: z.enum(SMRITI_LANGUAGES),
    level: z.enum(SMRITI_LEVELS).optional().default('standard'),
  })
  .strict();

export type SmritiRequest = z.infer<typeof smritiRequestSchema>;

export const smritiVerifiedCitationSchema = z
  .object({
    quote: z.string().min(1).max(SMRITI_MAX_QUOTE_CHARS),
    partIndex: z.number().int().min(0).max(100000),
    start: z.number().int().min(0).max(SMRITI_MAX_PASSAGE_CHARS),
    end: z.number().int().min(1).max(SMRITI_MAX_PASSAGE_CHARS),
    revision: z.string().min(1).max(SMRITI_MAX_REVISION_CHARS),
    page: z.number().int().min(1).max(100000).optional(),
  })
  .strict()
  .refine((c) => c.end > c.start && c.end - c.start === c.quote.length, {
    message: 'Citation offsets must match quote length.',
  });

export type SmritiVerifiedCitation = z.infer<typeof smritiVerifiedCitationSchema>;

export const smritiGroundedResponseSchema = z
  .object({
    version: z.literal(SMRITI_CONTRACT_VERSION),
    status: z.literal('grounded'),
    answer: z.string().min(1).max(SMRITI_MAX_ANSWER_CHARS),
    citations: z.array(smritiVerifiedCitationSchema).min(1).max(SMRITI_MAX_CITATIONS),
  })
  .strict();

export type SmritiGroundedResponse = z.infer<typeof smritiGroundedResponseSchema>;

export const smritiInsufficientEvidenceResponseSchema = z
  .object({
    version: z.literal(SMRITI_CONTRACT_VERSION),
    status: z.literal('insufficient_evidence'),
    reason: z.string().min(1).max(SMRITI_MAX_REASON_CHARS),
    suggestions: z
      .array(z.string().min(1).max(SMRITI_MAX_SUGGESTION_CHARS))
      .max(SMRITI_MAX_SUGGESTIONS)
      .optional(),
  })
  .strict();

export type SmritiInsufficientEvidenceResponse = z.infer<
  typeof smritiInsufficientEvidenceResponseSchema
>;

export const smritiErrorPayloadSchema = z
  .object({
    code: z.enum(SMRITI_ERROR_CODES),
    message: z.string().min(1).max(400),
    retryable: z.boolean(),
  })
  .strict();

export type SmritiErrorPayload = z.infer<typeof smritiErrorPayloadSchema>;

export const smritiErrorResponseSchema = z
  .object({
    version: z.literal(SMRITI_CONTRACT_VERSION),
    error: smritiErrorPayloadSchema,
  })
  .strict();

export type SmritiErrorResponse = z.infer<typeof smritiErrorResponseSchema>;

export type SmritiSuccessResponse = SmritiGroundedResponse | SmritiInsufficientEvidenceResponse;
export type SmritiResponse = SmritiSuccessResponse | SmritiErrorResponse;

export const smritiResponseSchema = z.union([
  smritiGroundedResponseSchema,
  smritiInsufficientEvidenceResponseSchema,
  smritiErrorResponseSchema,
]);

// Strict-JSON-Schema-compatible model output schema used with Sarvam Chat V2.
export const smritiModelCitationSchema = z
  .object({
    quote: z.string().max(SMRITI_MAX_QUOTE_CHARS),
    partIndex: z.number().int().min(0).max(100000),
    start: z.number().int().min(0).max(SMRITI_MAX_PASSAGE_CHARS).nullable(),
    end: z.number().int().min(0).max(SMRITI_MAX_PASSAGE_CHARS).nullable(),
    revision: z.string().max(SMRITI_MAX_REVISION_CHARS),
  })
  .strict();

export type SmritiModelCitation = z.infer<typeof smritiModelCitationSchema>;

export const smritiModelOutputSchema = z
  .object({
    status: z.enum(['grounded', 'insufficient_evidence']),
    answer: z.string().max(SMRITI_MAX_ANSWER_CHARS),
    reason: z.string().max(SMRITI_MAX_REASON_CHARS),
    suggestions: z.array(z.string().max(SMRITI_MAX_SUGGESTION_CHARS)).max(SMRITI_MAX_SUGGESTIONS),
    citations: z.array(smritiModelCitationSchema).max(SMRITI_MAX_CITATIONS),
  })
  .strict();

export type SmritiModelOutput = z.infer<typeof smritiModelOutputSchema>;

export const smritiJsonSchema = {
  type: 'json_schema',
  json_schema: {
    name: 'smriti_grounded_followup',
    strict: true,
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['grounded', 'insufficient_evidence'] },
        answer: { type: 'string' },
        reason: { type: 'string' },
        suggestions: { type: 'array', items: { type: 'string' } },
        citations: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              quote: { type: 'string' },
              partIndex: { type: 'integer' },
              start: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
              end: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
              revision: { type: 'string' },
            },
            required: ['quote', 'partIndex', 'start', 'end', 'revision'],
            additionalProperties: false,
          },
        },
      },
      required: ['status', 'answer', 'reason', 'suggestions', 'citations'],
      additionalProperties: false,
    },
  },
} as const;

export type SmritiValidationResult<T> = { ok: true; value: T } | { ok: false; reason: string };

export function validateSmritiRequest(raw: unknown): SmritiValidationResult<SmritiRequest> {
  const parsed = smritiRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, reason: 'Invalid Smriti follow-up request payload.' };
  }

  const data = parsed.data;
  const { passage, question, turns } = data;

  const docId = passage.docId.trim();
  const revision = passage.revision.trim();
  const title = passage.title === undefined ? undefined : passage.title.trim();

  if (!docId || !revision) {
    return { ok: false, reason: 'Passage docId and revision cannot be blank.' };
  }
  if (passage.title !== undefined && !title) {
    return { ok: false, reason: 'Passage title cannot be blank when provided.' };
  }
  if (!passage.text.trim()) {
    return { ok: false, reason: 'Passage text cannot be blank.' };
  }

  const seenIndices = new Set<number>();
  let totalPartChars = 0;

  for (const part of passage.parts) {
    if (seenIndices.has(part.index)) {
      return { ok: false, reason: 'Duplicate passage part index.' };
    }
    seenIndices.add(part.index);

    if (!part.text.trim()) {
      return { ok: false, reason: 'Every passage part must contain non-whitespace text.' };
    }
    if (part.start < 0 || part.end <= part.start || part.end > passage.text.length) {
      return { ok: false, reason: 'Passage part offsets are out of bounds.' };
    }
    if (part.end - part.start !== part.text.length) {
      return { ok: false, reason: 'Passage part length must match end - start.' };
    }
    if (passage.text.slice(part.start, part.end) !== part.text) {
      return { ok: false, reason: 'Passage part text must match passage.text at [start, end).' };
    }
    totalPartChars += part.text.length;
  }

  if (totalPartChars > SMRITI_MAX_PASSAGE_CHARS) {
    return { ok: false, reason: 'Total passage part text exceeds the maximum allowed length.' };
  }

  const byStart = [...passage.parts].sort((a, b) => a.start - b.start);
  for (let i = 1; i < byStart.length; i++) {
    if (byStart[i].start < byStart[i - 1].end) {
      return { ok: false, reason: 'Passage parts must not overlap.' };
    }
  }

  const trimmedQuestion = question.trim();
  if (!trimmedQuestion) {
    return { ok: false, reason: 'Question cannot be blank.' };
  }

  let normalizedTurns: SmritiTurn[] | undefined;
  if (turns !== undefined) {
    let totalTurnChars = 0;
    normalizedTurns = [];
    for (const turn of turns) {
      const trimmedTurn = turn.text.trim();
      if (!trimmedTurn) {
        return { ok: false, reason: 'Included conversation turns cannot be blank.' };
      }
      totalTurnChars += trimmedTurn.length;
      if (totalTurnChars > SMRITI_MAX_TOTAL_TURN_CHARS) {
        return { ok: false, reason: 'Included conversation turns exceed the maximum total length.' };
      }
      normalizedTurns.push({ role: turn.role, text: trimmedTurn });
    }
  }

  return {
    ok: true,
    value: {
      version: SMRITI_CONTRACT_VERSION,
      confirmed: true,
      passage: {
        docId,
        ...(title !== undefined ? { title } : {}),
        ...(passage.page !== undefined ? { page: passage.page } : {}),
        revision,
        text: passage.text,
        parts: passage.parts,
      },
      question: trimmedQuestion,
      ...(normalizedTurns !== undefined ? { turns: normalizedTurns } : {}),
      language: data.language,
      level: data.level,
    },
  };
}

export function validateSmritiResponse(raw: unknown): SmritiValidationResult<SmritiResponse> {
  const parsed = smritiResponseSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, reason: 'Response does not match the smriti-1 contract.' };
  }
  const value = parsed.data;
  if ('status' in value) {
    if (value.status === 'grounded') {
      if (!value.answer.trim() || value.citations.some((c) => !c.quote.trim() || !c.revision.trim())) {
        return { ok: false, reason: 'Grounded response contains blank answer or citation fields.' };
      }
    } else if (!value.reason.trim()) {
      return { ok: false, reason: 'Insufficient-evidence response requires a non-empty reason.' };
    }
  } else if (!value.error.message.trim()) {
    return { ok: false, reason: 'Error response requires a non-empty message.' };
  }
  return { ok: true, value };
}

export function makeSmritiError(
  code: SmritiErrorCode,
  message: string,
  retryable: boolean = SMRITI_ERROR_RETRYABLE[code],
): SmritiErrorResponse {
  return {
    version: SMRITI_CONTRACT_VERSION,
    error: {
      code,
      message,
      retryable,
    },
  };
}

export function isSmritiErrorResponse(value: unknown): value is SmritiErrorResponse {
  return smritiErrorResponseSchema.safeParse(value).success;
}

export function isSmritiSuccessResponse(value: unknown): value is SmritiSuccessResponse {
  return (
    smritiGroundedResponseSchema.safeParse(value).success ||
    smritiInsufficientEvidenceResponseSchema.safeParse(value).success
  );
}

export function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = (error as { name?: unknown }).name;
  return name === 'AbortError' || name === 'TimeoutError';
}

export type SmritiRequestController = {
  controller: AbortController;
  signal: AbortSignal;
  cancel: () => void;
  dispose: () => void;
};

/**
 * Helper for consumers (UI / client callers) to issue bounded, cancellable Smriti requests
 * with a clean timeout and deterministic disposal.
 */
export function createSmritiRequestController(
  timeoutMs: number = SMRITI_DEFAULT_REQUEST_TIMEOUT_MS,
): SmritiRequestController {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    if (!controller.signal.aborted) {
      controller.abort(SMRITI_TIMEOUT_REASON);
    }
  }, timeoutMs);

  return {
    controller,
    signal: controller.signal,
    cancel: () => {
      clearTimeout(timer);
      if (!controller.signal.aborted) {
        controller.abort(SMRITI_ABORT_REASON);
      }
    },
    dispose: () => {
      clearTimeout(timer);
    },
  };
}
