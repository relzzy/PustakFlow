'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  BookOpenText,
  GraduationCap,
  ListChecks,
  LoaderCircle,
  Network,
} from 'lucide-react';
import { availability, postLesson, postTts } from '@/lib/cloud';
import {
  lessonCacheKey,
  resolveLessonResponse,
  type LessonLanguage,
  type LessonMode,
} from '@/lib/lesson';
import { cachedLesson, type Entry } from '@/lib/repository';
import type { Citation } from '@/lib/source';
import {
  WHOLE_DOC_PAGES_PER_BATCH,
  actionLabel,
  actionToLessonMode,
  loadWholeDocPassage,
  nextBatchCtaLabel,
  resolveCitationPage,
  type WholeDocAction,
  type WholeDocPageRange,
  type WholeDocPassageResult,
} from '@/lib/whole-doc-study';
import {
  LessonPanel,
  type LessonCacheLookup,
  type LessonRequestHandler,
} from './lesson/lesson-panel';
import { QuizPanel } from './quiz/quiz-panel';
import type { TtsHandler } from './voice/types';
import { Modal } from './ui';

const ACTIONS: readonly { id: WholeDocAction; label: string; icon: typeof Network }[] = [
  { id: 'visual', label: 'Visual', icon: Network },
  { id: 'explanation', label: 'Explanation', icon: BookOpenText },
  { id: 'exam', label: 'Exam ready', icon: GraduationCap },
  { id: 'quiz', label: 'Quiz', icon: ListChecks },
];

export function WholeDocumentStudyModal({
  entry,
  pdfDoc,
  initialAction,
  open,
  onClose,
  onJumpToCitation,
}: {
  entry: Entry;
  pdfDoc?: PDFDocumentProxy;
  initialAction: WholeDocAction;
  open: boolean;
  onClose: () => void;
  onJumpToCitation?: (citation: Citation) => void;
}) {
  const router = useRouter();
  const [action, setAction] = useState<WholeDocAction>(initialAction);
  const [range, setRange] = useState<{ startPage: number; endPage?: number }>({
    startPage: 1,
    endPage: undefined,
  });
  const [retryCount, setRetryCount] = useState(0);
  const [prevKey, setPrevKey] = useState(`${entry.id}:${initialAction}`);
  const modalKey = `${entry.id}:${initialAction}`;
  if (prevKey !== modalKey) {
    setPrevKey(modalKey);
    setAction(initialAction);
    setRange({ startPage: 1, endPage: undefined });
  }
  const [loaded, setLoaded] = useState<WholeDocPassageResult>();
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [loadError, setLoadError] = useState('');
  const [config, setConfig] = useState<{ model: string; error: string }>({
    model: '',
    error: '',
  });

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const signal = controller.signal;

    let live = true;
    void Promise.resolve().then(async () => {
      if (!live) return;
      setLoaded(undefined);
      setLoadError('');
      setProgress(undefined);
      try {
        const [docResult, avail] = await Promise.all([
          loadWholeDocPassage({
            entry,
            pdfDoc,
            startPage: range.startPage,
            endPage: range.endPage,
            signal,
            onProgress: (done, total) => {
              if (!signal.aborted) setProgress({ done, total });
            },
          }),
          availability(signal).catch(() => ({
            model: '',
            error: 'Study assistant is temporarily unavailable. Check your connection.',
            maxBytes: 0,
          })),
        ]);
        if (signal.aborted) return;
        setLoaded(docResult);
        setConfig({ model: avail.model, error: avail.error ?? '' });
      } catch (err) {
        if (!signal.aborted) {
          setLoadError(
            err instanceof Error ? err.message : 'Could not read this document.',
          );
        }
      }
    });

    return () => {
      live = false;
      controller.abort();
    };
  }, [open, entry, pdfDoc, range.startPage, range.endPage, retryCount]);

  const selectRange = useCallback((next: WholeDocPageRange) => {
    setRange({ startPage: next.startPage, endPage: next.endPage });
    const drawer = document.querySelector('.study-drawer');
    if (drawer) drawer.scrollTop = 0;
  }, []);

  const handleJump = useCallback(
    (citation: Citation) => {
      const targetPage = resolveCitationPage(loaded, citation.quote, citation.page);
      if (onJumpToCitation) {
        onJumpToCitation({ ...citation, page: targetPage });
        onClose();
        return;
      }
      onClose();
      router.push(
        `/read/${encodeURIComponent(entry.id)}?page=${targetPage}&from=study`,
      );
    },
    [loaded, onJumpToCitation, onClose, router, entry.id],
  );

  const handleSpeak: TtsHandler = useCallback(async ({ text, language, signal }) => {
    return postTts({ text, language }, signal);
  }, []);

  const loadCachedLesson: LessonCacheLookup = useCallback(
    async ({ passage, mode, language, signal }) => {
      if (!config.model) return undefined;
      const hash = await lessonCacheKey(passage, mode, language, config.model);
      const saved = await cachedLesson(passage.doc, passage.page ?? 0, hash, passage.revision);
      if (signal.aborted || !saved) return undefined;
      const checked = resolveLessonResponse(passage.parts, { lesson: saved.lesson });
      return checked.ok ? checked.value : undefined;
    },
    [config.model],
  );

  const requestLesson: LessonRequestHandler = useCallback(
    async ({
      passage,
      mode,
      language,
      signal,
    }: {
      passage: WholeDocPassageResult['passage'];
      mode: LessonMode;
      language: LessonLanguage;
      signal: AbortSignal;
    }) => {
      const activeConfig =
        config.model && !config.error ? config : await availability(signal);
      if (activeConfig.error) throw Error(activeConfig.error);
      const activeModel = activeConfig.model;
      const hash = await lessonCacheKey(passage, mode, language, activeModel);
      const saved = await cachedLesson(passage.doc, passage.page ?? 0, hash, passage.revision);
      signal.throwIfAborted();
      if (saved) {
        const verified = resolveLessonResponse(passage.parts, { lesson: saved.lesson });
        if (verified.ok) return { supported: true, lesson: verified.value };
      }

      const data = await postLesson(
        {
          parts: passage.parts.map(({ text, id }) => ({ text, id })),
          mode,
          language,
        },
        signal,
      );
      signal.throwIfAborted();
      if (data.model !== activeModel || data.mode !== mode || data.language !== language) {
        throw Error('Lesson model did not match the server configuration.');
      }
      const checked = resolveLessonResponse(passage.parts, { lesson: data.lesson });
      if (!checked.ok) throw Error('Unable to verify this result against your document.');
      await cachedLesson(passage.doc, passage.page ?? 0, hash, passage.revision, {
        lesson: checked.value,
        model: data.model,
        mode: data.mode,
        language: data.language,
        revision: passage.revision,
        createdAt: Date.now(),
      });
      return { supported: true, lesson: checked.value };
    },
    [config],
  );

  const coverageSummary = loaded
    ? entry.kind === 'PDF'
      ? loaded.passage.truncated
        ? `Pages ${loaded.startPage}–${loaded.endPage} of ${loaded.totalPages} (fitted ${loaded.pagesCovered.length} pages · ${loaded.sampledChars.toLocaleString()} / ${loaded.totalChars.toLocaleString()} chars)`
        : loaded.totalPages <= WHOLE_DOC_PAGES_PER_BATCH
          ? `All ${loaded.totalPages} ${loaded.totalPages === 1 ? 'page' : 'pages'} included (${loaded.sampledChars.toLocaleString()} chars)`
          : `Pages ${loaded.startPage}–${loaded.endPage} of ${loaded.totalPages} included · Batch ${loaded.batchIndex + 1} of ${loaded.ranges.length} (${loaded.sampledChars.toLocaleString()} chars)`
      : loaded.passage.truncated
        ? `Sections ${loaded.startPage}–${loaded.endPage} of ${loaded.totalPages} (${loaded.sampledChars.toLocaleString()} / ${loaded.totalChars.toLocaleString()} chars)`
        : `Full document included (${loaded.sampledChars.toLocaleString()} chars)`
    : '';

  return (
    <Modal
      open={open}
      close={onClose}
      title={`${actionLabel(action)} · ${entry.title}`}
      variant="drawer study-drawer"
    >
      <section className="study-content whole-doc-study">
        <div className="segments study-tabs" role="group" aria-label="Whole-document study tools">
          {ACTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={action === item.id}
                onClick={() => setAction(item.id)}
              >
                <Icon aria-hidden="true" /> {item.label}
              </button>
            );
          })}
        </div>

        {loadError ? (
          <div className="whole-doc-error" role="alert">
            <p>{loadError}</p>
            <button
              type="button"
              className="button outline"
              onClick={() => setRetryCount((c) => c + 1)}
            >
              Retry
            </button>
          </div>
        ) : !loaded ? (
          <div className="diagram-loading" role="status">
            <LoaderCircle aria-hidden="true" />
            <span>
              {progress && progress.total > 1
                ? `Preparing document (${progress.done} of ${progress.total} pages)…`
                : 'Preparing document…'}
            </span>
          </div>
        ) : (
          <>
            <p className="whole-doc-coverage" role="status">
              <strong>{entry.kind === 'PDF' ? 'PDF batch:' : 'Document:'}</strong> {coverageSummary}
            </p>
            {loaded.ranges.length > 1 && (
              <div className="whole-doc-batches" role="group" aria-label="Page batches">
                {loaded.ranges.map((r) => (
                  <button
                    key={r.batchIndex}
                    type="button"
                    className="whole-doc-batch-pill"
                    aria-pressed={r.startPage === loaded.startPage && r.endPage === loaded.endPage}
                    onClick={() => selectRange(r)}
                  >
                    {entry.kind === 'PDF' ? `Pages ${r.label}` : `Part ${r.batchIndex + 1}`}
                  </button>
                ))}
              </div>
            )}
            {action === 'quiz' ? (
              <QuizPanel
                key={`whole-quiz-${loaded.startPage}-${loaded.endPage}`}
                passage={loaded.passage}
                blocked={config.error}
                jump={handleJump}
                onSpeak={config.error ? undefined : handleSpeak}
              />
            ) : (
              <LessonPanel
                key={`whole-${action}-${loaded.startPage}-${loaded.endPage}`}
                passage={loaded.passage}
                initialMode={actionToLessonMode(action)}
                jump={handleJump}
                requestLesson={requestLesson}
                loadCachedLesson={config.model ? loadCachedLesson : undefined}
                unavailable={config.error}
                onSpeak={config.error ? undefined : handleSpeak}
              />
            )}
            {(loaded.prevRange || loaded.nextRange) && (
              <nav className="whole-doc-pager" aria-label="More document pages">
                {loaded.prevRange && (
                  <button
                    type="button"
                    className="button"
                    onClick={() => selectRange(loaded.prevRange!)}
                  >
                    ← Previous pages ({loaded.prevRange.startPage}–{loaded.prevRange.endPage})
                  </button>
                )}
                {loaded.nextRange && (
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => selectRange(loaded.nextRange!)}
                  >
                    {nextBatchCtaLabel(action, loaded.nextRange)} →
                  </button>
                )}
              </nav>
            )}
          </>
        )}
      </section>
    </Modal>
  );
}
