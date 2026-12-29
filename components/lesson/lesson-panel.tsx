'use client';
import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, Network } from 'lucide-react';
import type { Passage } from '@/lib/explanation';
import {
  LESSON_LANGUAGE_LABELS,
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
import { pageCopy, usePageLocale, type PageCopyKey } from '@/lib/interface-copy/page-copy';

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

const modeNameKeys: Record<LessonMode, PageCopyKey> = {
  visual: 'study.visual',
  simplified: 'study.explanation',
  exam: 'study.examReady',
};

const modeCtaKeys: Record<LessonMode, PageCopyKey> = {
  visual: 'lesson.createVisual',
  simplified: 'lesson.createExplanation',
  exam: 'lesson.createExam',
};

const modeLoadingKeys: Record<LessonMode, PageCopyKey> = {
  visual: 'lesson.loadingVisual',
  simplified: 'lesson.loadingExplanation',
  exam: 'lesson.loadingExam',
};

const languageNames: Record<LessonLanguage, string> = LESSON_LANGUAGE_LABELS;

export function LessonPanel({
  passage: p,
  jump,
  requestLesson,
  loadCachedLesson,
  unavailable,
  onSpeak,
  initialMode = 'visual',
}: {
  passage: Passage;
  jump: (citation: Citation) => void;
  requestLesson?: LessonRequestHandler;
  unavailable?: string;
  loadCachedLesson?: LessonCacheLookup;
  onSpeak?: TtsHandler;
  initialMode?: LessonMode;
}) {
  const locale = usePageLocale();
  const [mode, setMode] = useState<LessonMode>(initialMode);
  const [languageOverride, setLanguageOverride] = useState<LessonLanguage | null>(null);
  const language: LessonLanguage = languageOverride ?? locale;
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
    (p.page ? pageCopy('common.pageLabel', locale, { page: p.page }) : pageCopy('common.notesLabel', locale)) +
    (p.revision.startsWith('ocr-')
      ? ' · ' + pageCopy('common.extractedText', locale)
      : p.revision === 'local-1' || !p.page
        ? ''
        : ' · ' + pageCopy('common.correctedText', locale));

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
    setLanguageOverride(next);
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
              {pageCopy('lesson.chooseAnother', locale)}
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="diagram-preview">
            <div className="preview-heading">
              <span className="source-label">
                {location} · {pageCopy('common.characters', locale, {
                  count: p.parts.reduce((n, part) => n + part.text.length, 0),
                })}
              </span>
              {(preview.length > 80 || preview.includes('\n')) && (
                <button aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
                  {showAll ? pageCopy('lesson.collapse', locale) : pageCopy('lesson.showAll', locale)}
                </button>
              )}
            </div>
            <blockquote className={showAll ? 'show-all' : ''} dir="auto" tabIndex={0}>
              {preview}
            </blockquote>
          </div>
          <div className="diagram-settings">
            <label>
              {pageCopy('lesson.style', locale)}
              <select
                aria-label={pageCopy('lesson.style', locale)}
                disabled={busy}
                value={mode}
                onChange={(e) => changeMode(e.target.value as LessonMode)}
              >
                {lessonModes.map((value) => (
                  <option key={value} value={value}>
                    {pageCopy(modeNameKeys[value], locale)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {pageCopy('common.language', locale)}
              <select
                aria-label={pageCopy('common.language', locale)}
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
            {mode === 'exam'
              ? pageCopy('lesson.descExam', locale)
              : mode === 'simplified'
                ? pageCopy('lesson.descSimplified', locale)
                : pageCopy('lesson.descVisual', locale)}
          </p>
          {busy ? (
            <div className="diagram-loading" role="status">
              <LoaderCircle /> {pageCopy(modeLoadingKeys[mode], locale)}
              <Button variant="quiet" onClick={cancel}>
                {pageCopy('common.cancel', locale)}
              </Button>
            </div>
          ) : (
            <Button
              className="generate-diagram"
              onClick={generate}
              disabled={!requestLesson || !!unavailable}
            >
              <Network />
              {message ? pageCopy('common.tryAgain', locale) : pageCopy(modeCtaKeys[mode], locale)}
            </Button>
          )}
          {unavailable && <p role="alert">{unavailable}</p>}
          {message && <p role="alert">{message}</p>}
        </>
      )}
    </section>
  );
}
