'use client';
import { useCallback, useEffect, useState, useRef } from 'react';
import { BookOpenText } from 'lucide-react';
import { type Passage, cacheKey, verifyQuote } from '@/lib/explanation';
import { lessonCacheKey, resolveLessonResponse } from '@/lib/lesson';
import {
  availability,
  post,
  postLesson,
  postTeachBack,
  postTranslate,
  postTts,
} from '@/lib/cloud';
import { answer, cachedLesson, type Answer } from '@/lib/repository';
import type { Citation } from '@/lib/source';
import { Button } from './ui';
import { ShowSource } from './show-source';
import { LessonPanel, type LessonCacheLookup, type LessonRequestHandler } from './lesson/lesson-panel';
import { QuizPanel } from './quiz/quiz-panel';
import { clipTranslateText } from './quiz/mastery';
import { ReadAloud } from './voice/read-aloud';
import { TeachBackCard } from './voice/teach-back';
import {
  VOICE_LANGUAGES,
  toVoiceLang,
  type ShortLangCode,
  type TeachBackHandler,
  type TtsHandler,
} from './voice/types';

export function Study({
  passage: p,
  jump,
  requestLesson,
}: {
  passage: Passage;
  jump: (c: Citation) => void;
  requestLesson?: LessonRequestHandler;
}) {
  const [tab, setTab] = useState<'explain' | 'lesson' | 'quiz'>('explain');
  const [result, setResult] = useState<Answer>(),
    [key, setKey] = useState(''),
    [model, setModel] = useState('');
  const [busy, pending] = useState(false),
    [message, fail] = useState(''),
    [blocked, disable] = useState('');
  const [explainLang, setExplainLang] = useState<ShortLangCode>('en');
  const [translations, setTranslations] = useState<Partial<Record<ShortLangCode, string>>>({});
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState('');
  const current = useRef<AbortController | null>(null);
  const translateAbort = useRef<AbortController | null>(null);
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
      setTranslations({});
      setExplainLang('en');
      setTranslateError('');
      disable(config.error ?? '');
    }
    check().catch(() => {
      if (!signal.aborted) fail('Could not check the saved explanation or server settings.');
    });
    return () => {
      controller.abort();
      current.current?.abort();
      translateAbort.current?.abort();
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
      setTranslations({});
      setExplainLang('en');
      setTranslateError('');
    } catch (e) {
      if (!job.signal.aborted)
        fail(e instanceof Error ? e.message : 'Unable to get an explanation.');
    } finally {
      if (current.current === job) pending(false);
    }
  }

  async function switchExplainLanguage(target: ShortLangCode) {
    if (!result || translating) return;
    setTranslateError('');
    if (target === 'en' || translations[target]) {
      setExplainLang(target);
      return;
    }
    translateAbort.current?.abort();
    const job = new AbortController();
    translateAbort.current = job;
    setTranslating(true);
    try {
      const res = await postTranslate(
        { text: clipTranslateText(result.explanation), target, source: 'en' },
        job.signal,
      );
      job.signal.throwIfAborted();
      setTranslations((prev) => ({ ...prev, [target]: res.translatedText }));
      setExplainLang(target);
    } catch (e) {
      if (!job.signal.aborted) {
        setTranslateError(e instanceof Error ? e.message : 'Could not translate this explanation.');
      }
    } finally {
      if (translateAbort.current === job) setTranslating(false);
    }
  }

  const handleSpeak: TtsHandler = useCallback(async ({ text, language, signal }) => {
    return postTts({ text, language }, signal);
  }, []);

  const handleTeachBack: TeachBackHandler = useCallback(
    async ({ audio, language, signal }) => {
      const res = await postTeachBack(
        {
          audio,
          language,
          parts: p.parts.map(({ id, text }) => ({ id, text })),
        },
        signal,
      );
      if (!res.evaluation) {
        throw Error('Teach-back evaluation was unavailable. Try again.');
      }
      const hit = verifyQuote(p.parts, res.evaluation.citation.blockId, res.evaluation.citation.quote);
      if (!hit) {
        throw Error('Could not verify the teach-back citation against your passage.');
      }
      return {
        transcript: res.transcript,
        languageCode: res.languageCode,
        evaluation: { ...res.evaluation, citation: hit },
      };
    },
    [p.parts],
  );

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

  const shownExplanation =
    result && explainLang !== 'en' && translations[explainLang]
      ? translations[explainLang]!
      : result?.explanation ?? '';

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
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'quiz'}
          onClick={() => setTab('quiz')}
        >
          Quiz
        </button>
      </div>

      {tab === 'lesson' ? (
        <LessonPanel
          passage={p}
          jump={jump}
          requestLesson={requestLesson ?? defaultRequestLesson}
          loadCachedLesson={requestLesson ? undefined : loadCachedLesson}
          onSpeak={blocked ? undefined : handleSpeak}
        />
      ) : tab === 'quiz' ? (
        <QuizPanel
          passage={p}
          blocked={blocked}
          jump={jump}
          onSpeak={blocked ? undefined : handleSpeak}
        />
      ) : p.error ? (
        <p>{p.error}</p>
      ) : result ? (
        <div className="explain-view">
          <h3>Explanation</h3>
          <div className="segments lang-strip" role="group" aria-label="Explanation language">
            {VOICE_LANGUAGES.map((lang) => (
              <button
                key={lang.short}
                type="button"
                aria-pressed={explainLang === lang.short}
                disabled={translating || (!!blocked && lang.short !== 'en')}
                onClick={() => switchExplainLanguage(lang.short)}
              >
                {lang.label}
              </button>
            ))}
          </div>
          {translating && (
            <p className="lesson-hint" role="status">
              Translating via Sarvam…
            </p>
          )}
          {translateError && <p role="alert">{translateError}</p>}

          <div dir="auto" className="explanation">
            {shownExplanation}
          </div>

          <ReadAloud
            text={shownExplanation}
            language={toVoiceLang(explainLang)}
            onSpeak={blocked ? undefined : handleSpeak}
          />

          <span className="source-label">{location}</span>
          <blockquote dir="auto">{result.quote}</blockquote>
          <ShowSource source={{ ...result, page: p.page, revision: p.revision }} jump={jump} />
          <p className="disclosure">
            The quote matches the source. Check the explanation for accuracy.
          </p>

          <TeachBackCard
            language={toVoiceLang(explainLang)}
            page={p.page}
            revision={p.revision}
            jump={jump}
            onEvaluate={blocked ? undefined : handleTeachBack}
          />
        </div>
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
          {!blocked && (
            <TeachBackCard
              language={toVoiceLang(explainLang)}
              page={p.page}
              revision={p.revision}
              jump={jump}
              onEvaluate={handleTeachBack}
            />
          )}
        </>
      )}
    </section>
  );
}
