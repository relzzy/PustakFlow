import type { LessonLanguage, LessonMode, LessonResponse } from './lesson';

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
