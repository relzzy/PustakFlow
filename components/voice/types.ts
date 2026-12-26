export type VoiceLangCode =
  | 'en-IN'
  | 'kn-IN'
  | 'hi-IN'
  | 'ta-IN'
  | 'te-IN'
  | 'ml-IN'
  | 'bn-IN'
  | 'mr-IN'
  | 'gu-IN'
  | 'pa-IN'
  | 'od-IN';
export type ShortLangCode = 'en' | 'kn' | 'hi' | 'ta' | 'te' | 'ml' | 'bn' | 'mr' | 'gu' | 'pa' | 'od';

export const VOICE_LANGUAGES: { code: VoiceLangCode; short: ShortLangCode; label: string }[] = [
  { code: 'en-IN', short: 'en', label: 'English' },
  { code: 'kn-IN', short: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'hi-IN', short: 'hi', label: 'हिन्दी' },
  { code: 'ta-IN', short: 'ta', label: 'தமிழ்' },
  { code: 'te-IN', short: 'te', label: 'తెలుగు' },
  { code: 'ml-IN', short: 'ml', label: 'മലയാളം' },
  { code: 'bn-IN', short: 'bn', label: 'বাংলা' },
  { code: 'mr-IN', short: 'mr', label: 'मराठी' },
  { code: 'gu-IN', short: 'gu', label: 'ગુજરાતી' },
  { code: 'pa-IN', short: 'pa', label: 'ਪੰਜਾਬੀ' },
  { code: 'od-IN', short: 'od', label: 'ଓଡ଼ିଆ' },
];

export const MAX_TRANSLATE_CHARS = 2000;
export const MAX_TTS_CHARS = 1200;
export const MAX_STT_SECONDS = 30;
export const MAX_STT_BYTES = 2 * 1024 * 1024;

export type TtsResult = { audioBase64: string; mimeType: string };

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

export type TeachBackResult = {
  transcript: string;
  languageCode?: string;
  evaluation: TeachBackEvaluation;
};

export type TtsHandler = (args: {
  text: string;
  language: VoiceLangCode;
  signal: AbortSignal;
}) => Promise<TtsResult>;

export type TeachBackHandler = (args: {
  audio: Blob;
  language: VoiceLangCode;
  signal: AbortSignal;
}) => Promise<TeachBackResult>;

export function toVoiceLang(code: ShortLangCode): VoiceLangCode {
  return `${code}-IN` as VoiceLangCode;
}

export function clampTtsText(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= MAX_TTS_CHARS) return trimmed;
  const slice = trimmed.slice(0, MAX_TTS_CHARS);
  const lastSpace = slice.lastIndexOf(' ');
  return (lastSpace > MAX_TTS_CHARS * 0.7 ? slice.slice(0, lastSpace) : slice).trim();
}
