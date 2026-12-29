import { z } from 'zod';
import { verifyQuote, type Fragment, type Passage } from './explanation';

export const quizPromptVersion = 'quiz-1';
export const quizMaxInput = 90000;
export const quizMaxBlocks = 60;
export const quizBlockIdPattern = /^[ps]\d+-b\d+$/;

export const quizLanguages = [
  'en',
  'hi',
  'bn',
  'ta',
  'te',
  'kn',
  'ml',
  'mr',
  'gu',
  'pa',
  'od',
] as const;
export type QuizLanguage = (typeof quizLanguages)[number];

export const QUIZ_LANGUAGE_LABELS: Record<QuizLanguage, string> = {
  en: 'English',
  hi: 'हिन्दी — Hindi',
  bn: 'বাংলা — Bengali',
  ta: 'தமிழ் — Tamil',
  te: 'తెలుగు — Telugu',
  kn: 'ಕನ್ನಡ — Kannada',
  ml: 'മലയാളം — Malayalam',
  mr: 'मराठी — Marathi',
  gu: 'ગુજરાતી — Gujarati',
  pa: 'ਪੰਜਾਬੀ — Punjabi',
  od: 'ଓଡ଼ିଆ — Odia',
};

export const quizCounts = [3, 4, 5] as const;
export type QuizCount = (typeof quizCounts)[number];

const blockPartSchema = z
  .object({
    id: z.string().regex(quizBlockIdPattern),
    text: z.string().min(1).max(quizMaxInput),
  })
  .strict();

export const quizRequestSchema = z
  .object({
    parts: z.array(blockPartSchema).min(1).max(quizMaxBlocks),
    language: z.enum(quizLanguages).default('en'),
    count: z
      .number()
      .int()
      .refine((v): v is QuizCount => v === 3 || v === 4 || v === 5)
      .default(3),
  })
  .strict();

export type QuizRequest = z.infer<typeof quizRequestSchema>;

export const adaptRequestSchema = z
  .object({
    parts: z.array(blockPartSchema).min(1).max(quizMaxBlocks),
    concept: z.string().min(1).max(120),
    questionPrompt: z.string().min(1).max(500),
    chosenOption: z.string().min(1).max(300),
    correctOption: z.string().min(1).max(300),
    language: z.enum(quizLanguages).default('en'),
  })
  .strict();

export type AdaptRequest = z.infer<typeof adaptRequestSchema>;

export const quizQuestionModelSchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/),
    concept: z.string().min(1).max(80),
    prompt: z.string().min(1).max(400),
    options: z.array(z.string().min(1).max(240)).length(4),
    correctIndex: z.number().int().min(0).max(3),
    explanation: z.string().min(1).max(500),
    blockId: z.string().min(1).max(64),
    quote: z.string().min(1).max(600),
  })
  .strict();

export const quizModelOutputSchema = z
  .object({
    supported: z.boolean(),
    questions: z.array(quizQuestionModelSchema).max(5),
  })
  .strict();

export type QuizModelOutput = z.infer<typeof quizModelOutputSchema>;

export const adaptModelOutputSchema = z
  .object({
    supported: z.boolean(),
    simpleExplanation: z.string().max(1000),
    analogy: z.string().max(500),
    takeaway: z.string().max(240),
    blockId: z.string().max(64),
    quote: z.string().max(600),
  })
  .strict();

export type AdaptModelOutput = z.infer<typeof adaptModelOutputSchema>;

export const quizJsonSchema = {
  type: 'json_schema',
  json_schema: {
    name: 'source_grounded_quiz',
    strict: true,
    schema: {
      type: 'object',
      properties: {
        supported: { type: 'boolean' },
        questions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              concept: { type: 'string' },
              prompt: { type: 'string' },
              options: { type: 'array', items: { type: 'string' } },
              correctIndex: { type: 'integer' },
              explanation: { type: 'string' },
              blockId: { type: 'string' },
              quote: { type: 'string' },
            },
            required: [
              'id',
              'concept',
              'prompt',
              'options',
              'correctIndex',
              'explanation',
              'blockId',
              'quote',
            ],
            additionalProperties: false,
          },
        },
      },
      required: ['supported', 'questions'],
      additionalProperties: false,
    },
  },
} as const;

export const adaptJsonSchema = {
  type: 'json_schema',
  json_schema: {
    name: 'adaptive_explanation',
    strict: true,
    schema: {
      type: 'object',
      properties: {
        supported: { type: 'boolean' },
        simpleExplanation: { type: 'string' },
        analogy: { type: 'string' },
        takeaway: { type: 'string' },
        blockId: { type: 'string' },
        quote: { type: 'string' },
      },
      required: ['supported', 'simpleExplanation', 'analogy', 'takeaway', 'blockId', 'quote'],
      additionalProperties: false,
    },
  },
} as const;

export type VerifiedQuizCitation = {
  blockId: string;
  quote: string;
  start: number;
  end: number;
};

export type VerifiedQuizQuestion = {
  id: string;
  concept: string;
  conceptKey: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  citation: VerifiedQuizCitation;
};

export type QuizResponse = {
  questions: VerifiedQuizQuestion[];
  model: string;
  promptVersion: string;
  language: QuizLanguage;
};

export type VerifiedAdaptation = {
  simpleExplanation: string;
  analogy: string;
  takeaway: string;
  citation: VerifiedQuizCitation;
};

export type AdaptResponse = {
  adaptation: VerifiedAdaptation;
  model: string;
  promptVersion: string;
  language: QuizLanguage;
};

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; reason: string };

// Preserves Unicode letters, combining marks (Kannada/Devanagari), and digits.
export function normalizeConceptKey(concept: string) {
  return concept
    .normalize('NFC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function validateParts(parts: { id: string; text: string }[]): string | undefined {
  if (parts.reduce((sum, part) => sum + part.text.length, 0) > quizMaxInput)
    return 'Choose a shorter section for the quiz.';
  if (parts.some((part) => !part.text.trim()))
    return 'Every passage block must contain text.';
  if (new Set(parts.map((part) => part.id)).size !== parts.length)
    return 'Duplicate passage block IDs are not allowed.';
}

export function validateQuizRequest(raw: unknown): ValidationResult<QuizRequest> {
  const parsed = quizRequestSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: 'Invalid quiz request payload.' };
  const partsError = validateParts(parsed.data.parts);
  if (partsError) return { ok: false, reason: partsError };
  return { ok: true, value: parsed.data };
}

export function validateAdaptRequest(raw: unknown): ValidationResult<AdaptRequest> {
  const parsed = adaptRequestSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: 'Invalid adaptive explanation request payload.' };
  const partsError = validateParts(parsed.data.parts);
  if (partsError) return { ok: false, reason: partsError };
  const concept = parsed.data.concept.trim();
  const questionPrompt = parsed.data.questionPrompt.trim();
  const chosenOption = parsed.data.chosenOption.trim();
  const correctOption = parsed.data.correctOption.trim();
  if (!concept || !questionPrompt || !chosenOption || !correctOption)
    return { ok: false, reason: 'Concept, question, and answer options cannot be blank.' };
  if (chosenOption === correctOption)
    return { ok: false, reason: 'Choose a wrong option distinct from the correct answer.' };
  return {
    ok: true,
    value: {
      ...parsed.data,
      concept,
      questionPrompt,
      chosenOption,
      correctOption,
    },
  };
}

export type VerifyQuizOutcome =
  | { ok: true; supported: false }
  | { ok: true; supported: true; questions: VerifiedQuizQuestion[] }
  | { ok: false; reason: string };

export function verifyQuizPayload(
  parts: Fragment[],
  raw: unknown,
  maxCount: QuizCount = 5,
): VerifyQuizOutcome {
  const parsed = quizModelOutputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: 'Quiz response did not match the schema.' };
  const data = parsed.data;
  if (!data.supported) return { ok: true, supported: false };

  if (data.questions.length < 3 || data.questions.length > maxCount)
    return { ok: false, reason: 'Quiz must contain 3 to ' + maxCount + ' questions.' };

  const seenIds = new Set<string>();
  const verified: VerifiedQuizQuestion[] = [];

  for (const item of data.questions) {
    if (seenIds.has(item.id)) return { ok: false, reason: 'Duplicate quiz question ID.' };
    seenIds.add(item.id);

    const concept = item.concept.trim();
    const conceptKey = normalizeConceptKey(concept);
    const prompt = item.prompt.trim();
    const explanation = item.explanation.trim();
    if (!concept || !conceptKey || !prompt || !explanation)
      return { ok: false, reason: 'Quiz question fields cannot be blank.' };

    const trimmedOptions = item.options.map((opt) => opt.trim());
    if (trimmedOptions.some((opt) => !opt))
      return { ok: false, reason: 'Quiz options cannot be blank.' };
    const optionKeys = new Set(trimmedOptions.map((opt) => opt.toLocaleLowerCase()));
    if (optionKeys.size !== 4)
      return { ok: false, reason: 'Every quiz question must have 4 distinct options.' };

    const hit = verifyQuote(parts, item.blockId, item.quote);
    if (!hit) return { ok: false, reason: 'Unverified quote on quiz question.' };

    verified.push({
      id: item.id,
      concept,
      conceptKey,
      prompt,
      options: trimmedOptions as [string, string, string, string],
      correctIndex: item.correctIndex as 0 | 1 | 2 | 3,
      explanation,
      citation: hit,
    });
  }

  return { ok: true, supported: true, questions: verified };
}

export type VerifyAdaptOutcome =
  | { ok: true; supported: false }
  | { ok: true; supported: true; adaptation: VerifiedAdaptation }
  | { ok: false; reason: string };

export function verifyAdaptPayload(parts: Fragment[], raw: unknown): VerifyAdaptOutcome {
  const parsed = adaptModelOutputSchema.safeParse(raw);
  if (!parsed.success)
    return { ok: false, reason: 'Adaptive explanation did not match the schema.' };
  const data = parsed.data;
  if (!data.supported) return { ok: true, supported: false };

  const simpleExplanation = data.simpleExplanation.trim();
  const analogy = data.analogy.trim();
  const takeaway = data.takeaway.trim();
  if (!simpleExplanation || !analogy || !takeaway)
    return { ok: false, reason: 'Adaptive explanation fields cannot be blank.' };

  const hit = verifyQuote(parts, data.blockId, data.quote);
  if (!hit) return { ok: false, reason: 'Unverified quote in adaptive explanation.' };

  return {
    ok: true,
    supported: true,
    adaptation: {
      simpleExplanation,
      analogy,
      takeaway,
      citation: hit,
    },
  };
}

// Re-verify server responses against local document-offset fragments to restore exact { start, end }.
export function resolveQuizResponse(
  parts: Fragment[],
  response: { questions: VerifiedQuizQuestion[] },
): ValidationResult<VerifiedQuizQuestion[]> {
  const candidate: QuizModelOutput = {
    supported: true,
    questions: response.questions.map((q) => ({
      id: q.id,
      concept: q.concept,
      prompt: q.prompt,
      options: [...q.options],
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      blockId: q.citation.blockId,
      quote: q.citation.quote,
    })),
  };
  const checked = verifyQuizPayload(parts, candidate, 5);
  if (!checked.ok) return checked;
  if (!checked.supported) return { ok: false, reason: 'Quiz response was empty.' };
  return { ok: true, value: checked.questions };
}

export function resolveAdaptResponse(
  parts: Fragment[],
  response: { adaptation: VerifiedAdaptation },
): ValidationResult<VerifiedAdaptation> {
  const { adaptation } = response;
  const candidate: AdaptModelOutput = {
    supported: true,
    simpleExplanation: adaptation.simpleExplanation,
    analogy: adaptation.analogy,
    takeaway: adaptation.takeaway,
    blockId: adaptation.citation.blockId,
    quote: adaptation.citation.quote,
  };
  const checked = verifyAdaptPayload(parts, candidate);
  if (!checked.ok) return checked;
  if (!checked.supported) return { ok: false, reason: 'Adaptive explanation was empty.' };
  return { ok: true, value: checked.adaptation };
}

async function sha256Hex(payload: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');
}

export function quizCacheKey(
  passage: Passage,
  language: QuizLanguage,
  count: QuizCount,
  model: string,
) {
  return sha256Hex([
    quizPromptVersion,
    'quiz',
    model,
    language,
    count,
    passage.doc,
    passage.page,
    passage.revision,
    passage.selection,
    passage.parts,
  ]);
}

export function adaptCacheKey(
  passage: Passage,
  concept: string,
  questionPrompt: string,
  chosenOption: string,
  correctOption: string,
  language: QuizLanguage,
  model: string,
) {
  return sha256Hex([
    quizPromptVersion,
    'adapt',
    model,
    language,
    normalizeConceptKey(concept),
    questionPrompt,
    chosenOption,
    correctOption,
    passage.doc,
    passage.page,
    passage.revision,
    passage.selection,
    passage.parts,
  ]);
}
