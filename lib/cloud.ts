import type { LessonLanguage, LessonMode, LessonResponse } from './lesson';
import type {
  AdaptRequest,
  AdaptResponse,
  QuizCount,
  QuizLanguage,
  QuizResponse,
} from './quiz';
import type {
  ShortLanguage,
  SttResponse,
  TranslateResponse,
  TtsResponse,
  VoiceLanguage,
} from './voice';

export type Availability = { error?: string; model: string; maxBytes: number; hosted?: boolean };

export async function availability(signal: AbortSignal): Promise<Availability> {
  const response = await fetch('/api/availability', { signal, cache: 'no-store' });
  if (!response.ok) throw Error('Could not check Sarvam availability.');
  return response.json();
}

export async function post(
  path: string,
  body: FormData | string,
  signal: AbortSignal,
  key?: string,
) {
  const headers = new Headers({ 'x-pustakflow': '1' });
  if (key) headers.set('x-request-id', key);
  if (typeof body === 'string') headers.set('content-type', 'application/json');
  const response = await fetch('/api/' + path, { method: 'POST', headers, body, signal });
  const payload = await response.json();
  if (!response.ok)
    throw Object.assign(Error(payload.error || 'Request failed.'), { status: response.status });
  return payload;
}

export async function postLesson(
  args: {
    parts: { id: string; text: string }[];
    mode: LessonMode;
    language: LessonLanguage;
  },
  signal: AbortSignal,
): Promise<LessonResponse> {
  return post('lesson', JSON.stringify(args), signal);
}

export async function postQuiz(
  args: {
    parts: { id: string; text: string }[];
    language: QuizLanguage;
    count: QuizCount;
  },
  signal: AbortSignal,
): Promise<QuizResponse> {
  return post('quiz', JSON.stringify(args), signal);
}

export async function postAdapt(
  args: AdaptRequest,
  signal: AbortSignal,
): Promise<AdaptResponse> {
  return post('adapt', JSON.stringify(args), signal);
}

export async function postTranslate(
  args: {
    text: string;
    target: ShortLanguage;
    source?: ShortLanguage;
  },
  signal: AbortSignal,
): Promise<TranslateResponse> {
  return post('translate', JSON.stringify(args), signal);
}

export async function postTts(
  args: {
    text: string;
    language: VoiceLanguage;
    speaker?: string;
  },
  signal: AbortSignal,
): Promise<TtsResponse> {
  return post('tts', JSON.stringify(args), signal);
}

export async function postTeachBack(
  args: {
    audio: Blob;
    language: VoiceLanguage;
    parts: { id: string; text: string }[];
  },
  signal: AbortSignal,
): Promise<SttResponse> {
  const form = new FormData();
  const mime = args.audio.type ? args.audio.type.split(';')[0].trim().toLowerCase() : 'audio/webm';
  const ext =
    mime === 'audio/wav' || mime === 'audio/x-wav' || mime === 'audio/wave'
      ? 'wav'
      : mime === 'audio/mpeg' || mime === 'audio/mp3'
        ? 'mp3'
        : mime === 'audio/ogg'
          ? 'ogg'
          : mime === 'audio/mp4' || mime === 'audio/m4a'
            ? 'm4a'
            : 'webm';
  form.append('audio', new Blob([args.audio], { type: mime }), `teach-back.${ext}`);
  form.set('language', args.language);
  form.set('mode', 'teach_back');
  form.set('parts', JSON.stringify(args.parts));
  return post('stt', form, signal);
}
