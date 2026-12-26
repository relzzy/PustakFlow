import { z } from 'zod';
import { maxInput, verifyQuote, type Fragment } from './explanation';

export const voicePromptVersion = 'voice-1';
export const maxTranslateChars = 2000;
export const maxTtsChars = 1200;
export const maxSttSeconds = 30;
export const maxSttBytes = 2 * 1024 * 1024;
export const maxVoiceInput = maxInput;
export const maxVoiceBlocks = 24;
export const voiceBlockIdPattern = /^[ps]\d+-b\d+$/;

export const shortLanguages = [
  'en',
  'kn',
  'hi',
  'ta',
  'te',
  'ml',
  'bn',
  'mr',
  'gu',
  'pa',
  'od',
] as const;
export type ShortLanguage = (typeof shortLanguages)[number];

export const voiceLanguages = [
  'en-IN',
  'kn-IN',
  'hi-IN',
  'ta-IN',
  'te-IN',
  'ml-IN',
  'bn-IN',
  'mr-IN',
  'gu-IN',
  'pa-IN',
  'od-IN',
] as const;
export type VoiceLanguage = (typeof voiceLanguages)[number];

export const sttLanguages = [...voiceLanguages, 'unknown'] as const;
export type SttLanguage = (typeof sttLanguages)[number];

export const sttModes = ['transcribe', 'teach_back'] as const;
export type SttMode = (typeof sttModes)[number];

export const allowedAudioTypes = new Map<string, string>([
  ['audio/webm', 'clip.webm'],
  ['audio/wav', 'clip.wav'],
  ['audio/x-wav', 'clip.wav'],
  ['audio/wave', 'clip.wav'],
  ['audio/mpeg', 'clip.mp3'],
  ['audio/mp3', 'clip.mp3'],
  ['audio/ogg', 'clip.ogg'],
  ['audio/mp4', 'clip.m4a'],
  ['audio/m4a', 'clip.m4a'],
]);

export function toSarvamLanguage(code: ShortLanguage): VoiceLanguage {
  return `${code}-IN` as VoiceLanguage;
}

export const translateRequestSchema = z
  .object({
    text: z.string().min(1).max(maxTranslateChars),
    target: z.enum(shortLanguages),
    source: z.enum(shortLanguages).optional(),
  })
  .strict();

export type TranslateRequest = z.infer<typeof translateRequestSchema>;

export type TranslateResponse = {
  translatedText: string;
  source: ShortLanguage;
  target: ShortLanguage;
};

export const ttsRequestSchema = z
  .object({
    text: z.string().min(1).max(maxTtsChars),
    language: z.enum(voiceLanguages),
    speaker: z
      .string()
      .regex(/^[a-zA-Z0-9_]{1,64}$/)
      .optional(),
  })
  .strict();

export type TtsRequest = z.infer<typeof ttsRequestSchema>;

export type TtsResponse = {
  audioBase64: string;
  mimeType: 'audio/wav';
};

export const voicePartSchema = z
  .object({
    id: z.string().regex(voiceBlockIdPattern),
    text: z.string().min(1).max(maxVoiceInput),
  })
  .strict();

export const voicePartsSchema = z.array(voicePartSchema).min(1).max(maxVoiceBlocks);

export const teachBackModelOutputSchema = z
  .object({
    supported: z.boolean(),
    understood: z.array(z.string().max(240)).max(5),
    missed: z.array(z.string().max(240)).max(5),
    misconception: z.string().max(360).nullable(),
    encouragement: z.string().max(300),
    blockId: z.string().max(64),
    quote: z.string().max(600),
  })
  .strict();

export type TeachBackModelOutput = z.infer<typeof teachBackModelOutputSchema>;

export const teachBackJsonSchema = {
  type: 'json_schema',
  json_schema: {
    name: 'teach_back_evaluation',
    strict: true,
    schema: {
      type: 'object',
      properties: {
        supported: { type: 'boolean' },
        understood: { type: 'array', items: { type: 'string' } },
        missed: { type: 'array', items: { type: 'string' } },
        misconception: { anyOf: [{ type: 'string' }, { type: 'null' }] },
        encouragement: { type: 'string' },
        blockId: { type: 'string' },
        quote: { type: 'string' },
      },
      required: [
        'supported',
        'understood',
        'missed',
        'misconception',
        'encouragement',
        'blockId',
        'quote',
      ],
      additionalProperties: false,
    },
  },
} as const;

export type TeachBackEvaluation = {
  understood: string[];
  missed: string[];
  misconception: string | null;
  encouragement: string;
  citation: {
    blockId: string;
    quote: string;
    start: number;
    end: number;
  };
};

export type SttResponse = {
  transcript: string;
  languageCode?: string;
  evaluation?: TeachBackEvaluation;
};

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; reason: string };

export function validateTranslateRequest(raw: unknown): ValidationResult<TranslateRequest> {
  const parsed = translateRequestSchema.safeParse(raw);
  if (!parsed.success)
    return { ok: false, reason: 'Provide text up to 2,000 characters and a supported language.' };
  const text = parsed.data.text.trim();
  if (!text) return { ok: false, reason: 'Text to translate cannot be blank.' };
  return { ok: true, value: { ...parsed.data, text } };
}

export function validateTtsRequest(raw: unknown): ValidationResult<TtsRequest> {
  const parsed = ttsRequestSchema.safeParse(raw);
  if (!parsed.success)
    return { ok: false, reason: 'Provide text up to 1,200 characters and a supported voice language.' };
  const text = parsed.data.text.trim();
  if (!text) return { ok: false, reason: 'Text to read aloud cannot be blank.' };
  return { ok: true, value: { ...parsed.data, text } };
}

export function validateVoiceParts(raw: unknown): ValidationResult<z.infer<typeof voicePartsSchema>> {
  const parsed = voicePartsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: 'Invalid source blocks for teach-back.' };
  const parts = parsed.data;
  if (parts.reduce((sum, p) => sum + p.text.length, 0) > maxVoiceInput)
    return { ok: false, reason: 'Choose a shorter passage for teach-back evaluation.' };
  if (parts.some((p) => !p.text.trim()))
    return { ok: false, reason: 'Every source block must contain text.' };
  if (new Set(parts.map((p) => p.id)).size !== parts.length)
    return { ok: false, reason: 'Duplicate source block IDs are not allowed.' };
  return { ok: true, value: parts };
}

export type VerifyTeachBackOutcome =
  | { ok: true; supported: false }
  | { ok: true; supported: true; evaluation: TeachBackEvaluation }
  | { ok: false; reason: string };

export function verifyTeachBackPayload(
  parts: Fragment[],
  raw: unknown,
): VerifyTeachBackOutcome {
  const parsed = teachBackModelOutputSchema.safeParse(raw);
  if (!parsed.success)
    return { ok: false, reason: 'Teach-back evaluation did not match the schema.' };
  const data = parsed.data;
  if (!data.supported) return { ok: true, supported: false };

  const encouragement = data.encouragement.trim();
  if (!encouragement) return { ok: false, reason: 'Encouragement cannot be blank.' };

  const hit = verifyQuote(parts, data.blockId, data.quote);
  if (!hit) return { ok: false, reason: 'Unverified quote in teach-back evaluation.' };

  return {
    ok: true,
    supported: true,
    evaluation: {
      understood: data.understood.map((s) => s.trim()).filter(Boolean),
      missed: data.missed.map((s) => s.trim()).filter(Boolean),
      misconception: data.misconception === null ? null : data.misconception.trim() || null,
      encouragement,
      citation: hit,
    },
  };
}
