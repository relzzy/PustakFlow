'use client';
import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, Network } from 'lucide-react';
import type { Passage } from '@/lib/explanation';
import {
  lessonLanguages,
  lessonModes,
  resolveLessonResponse,
  type LessonLanguage,
  type LessonMode,
  type VerifiedLesson,
} from '@/lib/lesson';
import type { Citation } from '@/lib/source';
import { Button } from '../ui';
import type { TtsHandler } from '../voice/types';
import { LessonView } from './lesson-view';

export type LessonRequestHandler = (args: {
  passage: Passage;
  mode: LessonMode;
  language: LessonLanguage;
  signal: AbortSignal;
}) => Promise<{ supported: false } | { supported: true; lesson: VerifiedLesson }>;

export type LessonCacheLookup = (args: {
  passage: Passage;
  mode: LessonMode;
  language: LessonLanguage;
  signal: AbortSignal;
}) => Promise<VerifiedLesson | undefined>;

const modeNames: Record<LessonMode, string> = {
  visual: 'Visual',
  simplified: 'Simple',
  exam: 'Exam',
};

const languageNames: Record<LessonLanguage, string> = {
  en: 'English',
  kn: 'ಕನ್ನಡ',
  hi: 'हिन्दी',
};

export function LessonPanel({
  passage: p,
  jump,
  requestLesson,
  loadCachedLesson,
  unavailable,
  onSpeak,
}: {
  passage: Passage;
  jump: (citation: Citation) => void;
  requestLesson?: LessonRequestHandler;
  unavailable?: string;
  loadCachedLesson?: LessonCacheLookup;
  onSpeak?: TtsHandler;
}) {
  const [mode, setMode] = useState<LessonMode>('visual');
  const [language, setLanguage] = useState<LessonLanguage>('en');
  const [lesson, setLesson] = useState<VerifiedLesson>();
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [message, setMessage] = useState('');
  const panel = useRef<HTMLElement>(null);
  const current = useRef<AbortController | null>(null);

  useEffect(() => () => current.current?.abort(), []);

  useEffect(() => {
    if (!loadCachedLesson || p.error) return;
    const controller = new AbortController();
    loadCachedLesson({ passage: p, mode, language, signal: controller.signal })
      .then((cached) => {
        if (!controller.signal.aborted && cached && !current.current) setLesson(cached);
      })
      .catch(() => {
        /* Cache hydration is best-effort only. */
      });
    return () => controller.abort();
  }, [loadCachedLesson, p, mode, language]);

  const location =
    (p.page ? 'Page ' + p.page : 'Notes') +
    (p.revision.startsWith('ocr-')
      ? ' · Sarvam extraction'
      : p.revision === 'local-1' || !p.page
        ? ''
        : ' · Corrected text');

  function cancel() {
    current.current?.abort();
    setBusy(false);
  }

  function changeMode(next: LessonMode) {
    current.current = null;
    setMode(next);
    setLesson(undefined);
    setMessage('');
  }

  function changeLanguage(next: LessonLanguage) {
    current.current = null;
    setLanguage(next);
    setLesson(undefined);
    setMessage('');
  }

  async function generate() {
    if (!requestLesson || busy || p.error || unavailable) return;
    const job = new AbortController();
    current.current = job;
    setBusy(true);
    setMessage('');
    try {
      const result = await requestLesson({ passage: p, mode, language, signal: job.signal });
      job.signal.throwIfAborted();
      if (!result.supported) {
        setMessage(
          'This passage has insufficient detail for a visual lesson. Select a longer section.',
        );
        return;
      }
      const checked = resolveLessonResponse(p.parts, { lesson: result.lesson });
      if (!checked.ok) {
        setMessage('Could not verify every diagram step against your source passage.');
        return;
      }
      setLesson(checked.value);
      panel.current?.closest('.study-drawer')?.scrollTo({ top: 0 });
    } catch (e) {
      if (!job.signal.aborted)
        setMessage(e instanceof Error ? e.message : 'Unable to generate an interactive lesson.');
    } finally {
      if (current.current === job) setBusy(false);
    }
  }

  if (p.error) return <p>{p.error}</p>;
  const preview = p.parts.map((part) => part.text).join('\n\n');

  return (
    <section ref={panel} className="lesson-panel">
      {lesson ? (
        <>
          <LessonView
            lesson={lesson}
            page={p.page}
            revision={p.revision}
            mode={mode}
            language={language}
            jump={jump}
            onSpeak={onSpeak}
          />
          <div className="lesson-actions">
            <Button variant="quiet" onClick={() => setLesson(undefined)}>
              Choose another style
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="diagram-preview">
            <div className="preview-heading">
              <span className="source-label">
                {location} · {p.parts.reduce((n, part) => n + part.text.length, 0)} characters
              </span>
              {(preview.length > 80 || preview.includes('\n')) && (
                <button aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
                  {showAll ? 'Collapse' : 'Show all'}
                </button>
              )}
            </div>
            <blockquote className={showAll ? 'show-all' : ''} dir="auto" tabIndex={0}>
              {preview}
            </blockquote>
          </div>
          <div className="diagram-settings">
            <label>
              Lesson style
              <select
                aria-label="Lesson style"
                disabled={busy}
                value={mode}
                onChange={(e) => changeMode(e.target.value as LessonMode)}
              >
                {lessonModes.map((value) => (
                  <option key={value} value={value}>
                    {modeNames[value]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Language
              <select
                aria-label="Language"
                disabled={busy}
                value={language}
                onChange={(e) => changeLanguage(e.target.value as LessonLanguage)}
              >
                {lessonLanguages.map((value) => (
                  <option key={value} value={value}>
                    {languageNames[value]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="disclosure">
            Send only this text and its block IDs to Sarvam for a flowchart or concept map.
          </p>
          {busy ? (
            <div className="diagram-loading" role="status">
              <LoaderCircle /> Building diagram…
              <Button variant="quiet" onClick={cancel}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              className="generate-diagram"
              onClick={generate}
              disabled={!requestLesson || !!unavailable}
            >
              <Network />
              {message ? 'Try again' : 'Create diagram'}
            </Button>
          )}
          {unavailable && <p role="alert">{unavailable}</p>}
          {message && <p role="alert">{message}</p>}
        </>
      )}
    </section>
  );
}
