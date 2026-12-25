'use client';
import { useCallback, useEffect, useState, useRef } from 'react';
import { BookOpenText } from 'lucide-react';
import { type Passage, cacheKey, verifyQuote } from '@/lib/explanation';
import { lessonCacheKey, resolveLessonResponse } from '@/lib/lesson';
import { availability, post, postLesson } from '@/lib/cloud';
import { answer, cachedLesson, type Answer } from '@/lib/repository';
import type { Citation } from '@/lib/source';
import { Button } from './ui';
import { ShowSource } from './show-source';
import { LessonPanel, type LessonCacheLookup, type LessonRequestHandler } from './lesson/lesson-panel';

export function Study({
  passage: p,
  jump,
  requestLesson,
}: {
  passage: Passage;
  jump: (c: Citation) => void;
  requestLesson?: LessonRequestHandler;
}) {
  const [tab, setTab] = useState<'explain' | 'lesson'>('explain');
  const [result, setResult] = useState<Answer>(),
    [key, setKey] = useState(''),
    [model, setModel] = useState('');
  const [busy, pending] = useState(false),
    [message, fail] = useState(''),
    [blocked, disable] = useState('');
  const current = useRef<AbortController | null>(null);
  const page = p.page ?? 0;
  useEffect(() => {
    if (p.error) return;
    const controller = new AbortController();
    const signal = controller.signal;
    async function check() {
      const config = await availability(signal);
      const hash = await cacheKey(p, config.model);
      const saved = await answer(p.doc, page, hash, p.revision);
      if (signal.aborted) return;
      setKey(hash);
      setModel(config.model);
      setResult(saved);
      disable(config.error ?? '');
    }
    check().catch(() => {
      if (!signal.aborted) fail('Could not check the saved explanation or server settings.');
    });
    return () => {
      controller.abort();
      current.current?.abort();
    };
  }, [p, page]);
  function cancel() {
    current.current?.abort();
    pending(false);
  }
  async function explain() {
    if (!key || busy || blocked) return;
    const job = new AbortController();
    current.current = job;
    pending(true);
    fail('');
    try {
      const data = await post(
        'explain',
        JSON.stringify({ parts: p.parts.map(({ text, id }) => ({ text, id })) }),
        job.signal,
      );
      job.signal.throwIfAborted();
      const hit = verifyQuote(p.parts, data.blockId, data.quote);
      if (!hit || !data.explanation?.trim() || data.model !== model)
        throw Error('Unable to verify this answer against your passage.');
      const value = { ...hit, explanation: data.explanation };
      const stored = await answer(p.doc, page, key, p.revision, value);
      job.signal.throwIfAborted();
      if (!stored) throw Error('The source has changed or was removed. Reopen it to continue.');
      setResult(stored);
    } catch (e) {
      if (!job.signal.aborted)
        fail(e instanceof Error ? e.message : 'Unable to get an explanation.');
    } finally {
      if (current.current === job) pending(false);
    }
  }
  const label = p.selection
    ? 'Explain selection'
    : p.page
      ? 'Explain this page'
      : 'Explain this section';
  const location =
    (p.page ? 'Page ' + p.page : 'Notes') +
    (p.revision.startsWith('ocr-')
      ? ' · Sarvam extraction'
      : p.revision === 'local-1' || !p.page
        ? ''
        : ' · Corrected text');
  const loadCachedLesson: LessonCacheLookup = useCallback(
    async ({ passage, mode, language, signal }) => {
      if (!model) return;
      const hash = await lessonCacheKey(passage, mode, language, model);
      const saved = await cachedLesson(passage.doc, passage.page ?? 0, hash, passage.revision);
      if (signal.aborted || !saved) return;
      const checked = resolveLessonResponse(passage.parts, { lesson: saved.lesson });
      return checked.ok ? checked.value : undefined;
    },
    [model],
  );
  const defaultRequestLesson: LessonRequestHandler = async ({
    passage,
    mode,
    language,
    signal,
  }) => {
    const config = model && !blocked ? { model, error: '' } : await availability(signal);
    if (config.error) throw Error(config.error);
    const activeModel = config.model;
    const hash = await lessonCacheKey(passage, mode, language, activeModel);
    const saved = await cachedLesson(passage.doc, passage.page ?? 0, hash, passage.revision);
    if (saved) return { supported: true, lesson: saved.lesson };

    const data = await postLesson(
      {
        parts: passage.parts.map(({ text, id }) => ({ text, id })),
        mode,
        language,
      },
      signal,
    );
    signal.throwIfAborted();
    if (data.model !== activeModel)
      throw Error('Lesson model did not match the server configuration.');
    const checked = resolveLessonResponse(passage.parts, { lesson: data.lesson });
    if (!checked.ok) throw Error('Unable to verify this lesson against your passage.');
    await cachedLesson(passage.doc, passage.page ?? 0, hash, passage.revision, {
      lesson: checked.value,
      model: data.model,
      mode: data.mode,
      language: data.language,
      revision: passage.revision,
      createdAt: Date.now(),
    });
    return { supported: true, lesson: checked.value };
  };
  return (
    <section className="study-content">
      <div className="segments study-tabs" role="tablist" aria-label="Study tools">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'explain'}
          onClick={() => setTab('explain')}
        >
          Explain
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'lesson'}
          onClick={() => setTab('lesson')}
        >
          Visual lesson
        </button>
      </div>
      {tab === 'lesson' ? (
        <LessonPanel
          passage={p}
          jump={jump}
          requestLesson={requestLesson ?? defaultRequestLesson}
          loadCachedLesson={requestLesson ? undefined : loadCachedLesson}
        />
      ) : p.error ? (
        <p>{p.error}</p>
      ) : result ? (
        <>
          <h3>Explanation</h3>
          <div dir="auto" className="explanation">
            {result.explanation}
          </div>
          <span className="source-label">{location}</span>
          <blockquote dir="auto">{result.quote}</blockquote>
          <ShowSource source={{ ...result, page: p.page, revision: p.revision }} jump={jump} />
          <p className="disclosure">
            The quote matches the source. Check the explanation for accuracy.
          </p>
        </>
      ) : (
        <>
          <span className="source-label">
            {location}
            {p.truncated ? ' · Shortened preview' : ''}
          </span>
          <blockquote dir="auto">{p.parts.map((part) => part.text).join('\n\n')}</blockquote>
          <p className="disclosure">
            Only the text shown above and its block IDs will be sent to Sarvam when you request an
            explanation.
          </p>
          {busy ? (
            <div role="status">
              Requesting explanation…{' '}
              <Button variant="quiet" onClick={cancel}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button onClick={explain} disabled={!key || !!blocked}>
              <BookOpenText />
              {label}
            </Button>
          )}
          {(blocked || message) && <p role="alert">{blocked || message}</p>}
        </>
      )}
    </section>
  );
}
