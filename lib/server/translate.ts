import 'server-only';
import { z } from 'zod';
import { maxTranslateChars, toSarvamLanguage, type ShortLanguage } from '../voice';
import { charge, Problem, sarvam } from './sarvam';

const translateApiResponse = z.object({
  translated_text: z.string().trim().min(1),
  source_language_code: z.string().optional(),
});

export async function translateText(
  input: string,
  source: ShortLanguage,
  target: ShortLanguage,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (!input.trim() || input.length > maxTranslateChars)
    throw new Problem('Invalid translation length.');
  charge(1);
  const body = JSON.stringify({
    input,
    source_language_code: toSarvamLanguage(source),
    target_language_code: toSarvamLanguage(target),
    model: 'sarvam-translate:v1',
    mode: 'formal',
    numerals_format: 'international',
  });
  const res = await sarvam('translate', signal, body, undefined, 131072);
  const parsed = translateApiResponse.safeParse(res);
  if (!parsed.success) throw new Problem('Sarvam did not return a usable translation.', 502);
  return parsed.data.translated_text;
}
