'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, HelpCircle, Lightbulb, RotateCcw, Sparkles, XCircle } from 'lucide-react';
import type { Passage } from '@/lib/explanation';
import {
  QUIZ_LANGUAGE_LABELS,
  quizCounts,
  quizLanguages,
  resolveAdaptResponse,
  resolveQuizResponse,
  type QuizCount,
  type QuizLanguage,
  type VerifiedAdaptation,
  type VerifiedQuizQuestion,
} from '@/lib/quiz';
import { postAdapt, postQuiz } from '@/lib/cloud';
import {
  listMastery,
  recordAttempt,
  saveAdaptNote,
  type ConceptMastery,
} from '@/lib/repository';
import type { Citation } from '@/lib/source';
import { Button } from '../ui';
import { ShowSource } from '../show-source';
import { ReadAloud } from '../voice/read-aloud';
import { toVoiceLang, type TtsHandler } from '../voice/types';
import { getScopeSignal } from '@/lib/auth/scope';
import {
  openScopedReviewStore,
  saveQuizQuestionForReview,
} from '@/lib/integration/review-store';
import { summarizeMastery } from './mastery';
import { pageCopy, usePageLocale, type PageCopyKey } from '@/lib/interface-copy/page-copy';

const languageNames: Record<QuizLanguage, string> = QUIZ_LANGUAGE_LABELS;

const statusLabelKeys: Record<'weak' | 'revising' | 'strong', PageCopyKey> = {
  weak: 'quiz.statusWeak',
  revising: 'quiz.statusRevising',
  strong: 'quiz.statusStrong',
};

export function QuizPanel({
  passage: p,
  blocked,
  jump,
  onSpeak,
  onAnswered,
}: {
  passage: Passage;
  blocked?: string;
  jump: (c: Citation) => void;
  onSpeak?: TtsHandler;
  onAnswered?: () => void;
}) {
  const locale = usePageLocale();
  const [languageOverride, setLanguageOverride] = useState<QuizLanguage | null>(null);
  const language: QuizLanguage = languageOverride ?? locale;
  const [count, setCount] = useState<QuizCount>(3);
  const [questions, setQuestions] = useState<VerifiedQuizQuestion[]>();
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [adaptations, setAdaptations] = useState<Record<string, VerifiedAdaptation>>({});
  const [adaptingId, setAdaptingId] = useState<string>('');
  const [adaptError, setAdaptError] = useState<Record<string, string>>({});
  const [savedReviewIds, setSavedReviewIds] = useState<Record<string, 'saved' | 'error'>>({});
  const [mastery, setMastery] = useState<ConceptMastery[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const adaptAbortRef = useRef<AbortController | null>(null);

  const refreshMastery = useCallback(async () => {
    try {
      setMastery(await listMastery(p.doc));
    } catch {
      /* Mastery is optional if storage is blocked. */
    }
  }, [p.doc]);

  useEffect(() => {
    let live = true;
    listMastery(p.doc)
      .then((records) => {
        if (live) setMastery(records);
      })
      .catch(() => {});
    return () => {
      live = false;
      abortRef.current?.abort();
      adaptAbortRef.current?.abort();
    };
  }, [p.doc]);

  const chips = useMemo(() => summarizeMastery(mastery), [mastery]);

  const location =
    (p.page ? pageCopy('common.pageLabel', locale, { page: p.page }) : pageCopy('common.notesLabel', locale)) +
    (p.revision.startsWith('ocr-')
      ? ' · ' + pageCopy('common.extractedText', locale)
      : p.revision === 'local-1' || !p.page
        ? ''
        : ' · ' + pageCopy('common.correctedText', locale));

  async function startQuiz() {
    if (busy || blocked || p.error) return;
    const job = new AbortController();
    abortRef.current = job;
    setBusy(true);
    setMessage('');
    setAnswers({});
    setAdaptations({});
    setAdaptError({});

    try {
      const data = await postQuiz(
        {
          parts: p.parts.map(({ id, text }) => ({ id, text })),
          language,
          count,
        },
        job.signal,
      );
      job.signal.throwIfAborted();
      const checked = resolveQuizResponse(p.parts, { questions: data.questions });
      if (!checked.ok) {
        setMessage('Could not verify every quiz citation against your passage.');
        return;
      }
      setQuestions(checked.value);
    } catch (e) {
      if (!job.signal.aborted) {
        setMessage(e instanceof Error ? e.message : 'Unable to generate a quiz right now.');
      }
    } finally {
      if (abortRef.current === job) setBusy(false);
    }
  }

  async function chooseOption(q: VerifiedQuizQuestion, optionIndex: number) {
    if (Object.hasOwn(answers, q.id)) return;
    setAnswers((prev) => ({ ...prev, [q.id]: optionIndex }));
    const correct = optionIndex === q.correctIndex;
    try {
      await recordAttempt(p.doc, {
        id: crypto.randomUUID(),
        page: p.page ?? 0,
        concept: q.concept,
        questionId: q.id,
        correct,
        chosenIndex: optionIndex,
        ts: Date.now(),
      });
      await refreshMastery();
      onAnswered?.();
    } catch {
      /* Keep quiz interactive even if browser storage is restricted. */
    }
  }

  async function saveForTomorrow(q: VerifiedQuizQuestion) {
    try {
      const store = openScopedReviewStore(getScopeSignal());
      await saveQuizQuestionForReview(store, {
        documentId: p.doc,
        page: p.page ?? 0,
        revision: p.revision,
        questionId: q.id,
        prompt: q.prompt,
        answer: q.options[q.correctIndex],
        evidence: {
          blockId: q.citation.blockId,
          quote: q.citation.quote,
          start: q.citation.start,
          end: q.citation.end,
        },
      });
      setSavedReviewIds((prev) => ({ ...prev, [q.id]: 'saved' }));
    } catch {
      setSavedReviewIds((prev) => ({ ...prev, [q.id]: 'error' }));
    }
  }

  async function requestAdapt(q: VerifiedQuizQuestion) {
    const chosenIndex = answers[q.id];
    if (chosenIndex === undefined || chosenIndex === q.correctIndex || adaptingId) return;
    adaptAbortRef.current?.abort();
    const job = new AbortController();
    adaptAbortRef.current = job;
    setAdaptingId(q.id);
    setAdaptError((prev) => ({ ...prev, [q.id]: '' }));

    try {
      const data = await postAdapt(
        {
          parts: p.parts.map(({ id, text }) => ({ id, text })),
          concept: q.concept,
          questionPrompt: q.prompt,
          chosenOption: q.options[chosenIndex],
          correctOption: q.options[q.correctIndex],
          language,
        },
        job.signal,
      );
      job.signal.throwIfAborted();
      const checked = resolveAdaptResponse(p.parts, { adaptation: data.adaptation });
      if (!checked.ok) {
        setAdaptError((prev) => ({
          ...prev,
          [q.id]: 'Could not verify the adaptive explanation against your source.',
        }));
        return;
      }
      setAdaptations((prev) => ({ ...prev, [q.id]: checked.value }));
      await saveAdaptNote(p.doc, q.concept, {
        simpleExplanation: checked.value.simpleExplanation,
        analogy: checked.value.analogy,
        takeaway: checked.value.takeaway,
        quote: checked.value.citation.quote,
        blockId: checked.value.citation.blockId,
        page: p.page,
        revision: p.revision,
      }).catch(() => {});
      await refreshMastery();
    } catch (e) {
      if (!job.signal.aborted) {
        setAdaptError((prev) => ({
          ...prev,
          [q.id]: e instanceof Error ? e.message : 'Unable to adapt this section right now.',
        }));
      }
    } finally {
      if (adaptAbortRef.current === job) setAdaptingId('');
    }
  }

  function resetQuiz() {
    abortRef.current?.abort();
    adaptAbortRef.current?.abort();
    setQuestions(undefined);
    setAnswers({});
    setAdaptations({});
    setAdaptError({});
    setMessage('');
  }

  if (p.error) return <p>{p.error}</p>;

  const answeredCount = questions ? Object.keys(answers).length : 0;
  const correctCount = questions
    ? questions.filter((q) => answers[q.id] === q.correctIndex).length
    : 0;

  return (
    <section className="quiz-panel">
      {chips.length > 0 && (
        <div className="mastery-strip" aria-label={pageCopy('quiz.masteryLabel', locale)}>
          <span className="source-label">{pageCopy('quiz.masteryLabel', locale)}</span>
          <div className="mastery-chips">
            {chips.map((chip) => (
              <span key={chip.concept} className={`mastery-chip ${chip.status}`} dir="auto">
                {chip.concept} · {Math.round(chip.accuracy * 100)}% ({pageCopy(statusLabelKeys[chip.status], locale)})
              </span>
            ))}
          </div>
        </div>
      )}

      {!questions ? (
        <>
          <div className="lesson-controls">
            <fieldset>
              <legend>{pageCopy('quiz.questions', locale)}</legend>
              <div className="segments" role="group" aria-label={pageCopy('quiz.questions', locale)}>
                {quizCounts.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={count === value}
                    onClick={() => setCount(value)}
                  >
                    {pageCopy('quiz.qsShort', locale, { count: value })}
                  </button>
                ))}
              </div>
            </fieldset>
            <label>
              {pageCopy('common.language', locale)}
              <select
                aria-label={pageCopy('common.language', locale)}
                disabled={busy}
                value={language}
                onChange={(e) => setLanguageOverride(e.target.value as QuizLanguage)}
              >
                {quizLanguages.map((value) => (
                  <option key={value} value={value}>
                    {languageNames[value]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <span className="source-label">
            {location}
            {p.truncated ? ' · ' + pageCopy('quiz.shortPreview', locale) : ''}
          </span>
          <blockquote dir="auto">{p.parts.map((part) => part.text).join('\n\n')}</blockquote>
          <p className="disclosure">{pageCopy('quiz.disclosure', locale)}</p>

          {busy ? (
            <div role="status">
              {pageCopy('quiz.creating', locale)}{' '}
              <Button
                variant="quiet"
                onClick={() => {
                  abortRef.current?.abort();
                  setBusy(false);
                }}
              >
                {pageCopy('common.cancel', locale)}
              </Button>
            </div>
          ) : (
            <Button onClick={startQuiz} disabled={!!blocked}>
              <HelpCircle />
              {pageCopy('quiz.generate', locale)}
            </Button>
          )}
          {(blocked || message) && <p role="alert">{blocked || message}</p>}
        </>
      ) : (
        <div className="quiz-list">
          <div className="quiz-score-bar" role="status">
            <span>
              {answeredCount === questions.length
                ? pageCopy('quiz.score', locale, { correct: correctCount, total: questions.length })
                : pageCopy('quiz.answered', locale, { done: answeredCount, total: questions.length })}
            </span>
            <Button variant="quiet" onClick={resetQuiz}>
              <RotateCcw size={16} />
              {pageCopy('quiz.newQuiz', locale)}
            </Button>
          </div>

          {questions.map((q, index) => {
            const chosen = answers[q.id];
            const answered = chosen !== undefined;
            const isCorrect = chosen === q.correctIndex;
            const adaptation = adaptations[q.id];
            const isAdapting = adaptingId === q.id;

            return (
              <article key={q.id} className="quiz-card">
                <div className="quiz-card-head">
                  <span className="lesson-meta">
                    <span>
                      Q{index + 1} · {q.concept}
                    </span>
                  </span>
                </div>
                <h4 dir="auto">{q.prompt}</h4>

                <div className="quiz-options">
                  {q.options.map((opt, optIdx) => {
                    const selected = chosen === optIdx;
                    const right = optIdx === q.correctIndex;
                    const stateClass = !answered
                      ? ''
                      : right
                        ? ' correct'
                        : selected
                          ? ' wrong'
                          : '';
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        dir="auto"
                        disabled={answered}
                        className={'quiz-option' + stateClass}
                        onClick={() => chooseOption(q, optIdx)}
                      >
                        <span className="quiz-option-text">{opt}</span>
                        {answered && right && <CheckCircle2 size={18} aria-label="Correct" />}
                        {answered && selected && !right && (
                          <XCircle size={18} aria-label="Incorrect" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {answered && (
                  <div className={'quiz-feedback ' + (isCorrect ? 'good' : 'missed')}>
                    <p dir="auto">
                      <strong>
                        {isCorrect
                          ? pageCopy('quiz.correct', locale)
                          : pageCopy('quiz.incorrect', locale)}
                      </strong>{' '}
                      {q.explanation}
                    </p>
                    <div className="lesson-cite">
                      <blockquote dir="auto">{q.citation.quote}</blockquote>
                      <ShowSource
                        source={{
                          quote: q.citation.quote,
                          start: q.citation.start,
                          end: q.citation.end,
                          page: p.page,
                          revision: p.revision,
                        }}
                        jump={jump}
                      />
                    </div>

                    {!isCorrect && !adaptation && (
                      <div className="adapt-cta">
                        <Button
                          variant="danger"
                          onClick={() => requestAdapt(q)}
                          disabled={!!adaptingId || !!blocked}
                        >
                          <Sparkles size={17} />
                          {isAdapting
                            ? pageCopy('quiz.adapting', locale)
                            : pageCopy('quiz.adaptCta', locale)}
                        </Button>
                        {adaptError[q.id] && <p role="alert">{adaptError[q.id]}</p>}
                      </div>
                    )}

                    {adaptation && (
                      <div
                        className="adapt-card"
                        role="region"
                        aria-label={pageCopy('quiz.tailored', locale)}
                      >
                        <div className="adapt-head">
                          <Lightbulb size={17} aria-hidden="true" />
                          <strong>{pageCopy('quiz.tailored', locale)}</strong>
                        </div>
                        <p dir="auto">{adaptation.simpleExplanation}</p>
                        <p className="adapt-analogy" dir="auto">
                          <strong>{pageCopy('quiz.analogy', locale)}</strong> {adaptation.analogy}
                        </p>
                        <p className="adapt-takeaway" dir="auto">
                          <strong>{pageCopy('quiz.takeaway', locale)}</strong> {adaptation.takeaway}
                        </p>
                        {onSpeak && (
                          <ReadAloud
                            text={`${adaptation.simpleExplanation} ${adaptation.analogy} ${adaptation.takeaway}`}
                            language={toVoiceLang(language)}
                            onSpeak={onSpeak}
                          />
                        )}
                        <div className="lesson-cite">
                          <blockquote dir="auto">{adaptation.citation.quote}</blockquote>
                          <ShowSource
                            source={{
                              quote: adaptation.citation.quote,
                              start: adaptation.citation.start,
                              end: adaptation.citation.end,
                              page: p.page,
                              revision: p.revision,
                            }}
                            jump={jump}
                          />
                        </div>
                      </div>
                    )}

                    <div className="adapt-cta">
                      <Button
                        variant="outline"
                        disabled={savedReviewIds[q.id] === 'saved'}
                        onClick={() => void saveForTomorrow(q)}
                      >
                        {savedReviewIds[q.id] === 'saved'
                          ? pageCopy('quiz.savedTomorrow', locale)
                          : pageCopy('quiz.reviewTomorrow', locale)}
                      </Button>
                      {savedReviewIds[q.id] === 'error' && (
                        <p role="alert">Could not save this review card right now.</p>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
