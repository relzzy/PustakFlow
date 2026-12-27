import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChevronRight,
  ListRestart,
  MessagesSquare,
  Search,
  Square,
  Target,
} from 'lucide-react';
import { useSession } from '@/lib/session';
import { getScopeSignal, type AccountPreferences } from '@/lib/auth';
import { describePath } from '@/lib/learning-paths/path';
import {
  DEFAULT_PLATFORM_FLAGS,
  type PlatformFeatureFlags,
} from '@/lib/platform/catalog';
import {
  approvedPassage,
  citationsMatch,
  questionIntent,
  sourceHref,
  type Intent,
  type Match,
} from '@/lib/smriti-companion/search';
import { passageStillCurrent, searchLibrary } from '@/lib/smriti-companion/library';
import {
  SMRITI_CONTRACT_VERSION,
  SMRITI_MAX_QUESTION_CHARS,
  validateSmritiResponse,
  type SmritiGroundedResponse,
  type SmritiTurn,
} from '@/lib/smriti-contract';
import Agenda from './agenda';
import PlatformAssistant from './platform-assistant';
import s from './companion.module.css';

type Props = {
  scope: string;
  member?: { account: string; preferences: AccountPreferences };
  canSignIn?: boolean;
  path: string;
  close: () => void;
};
type Exchange = { question: string; answer: SmritiGroundedResponse };
type Results = { matches: Match[]; incomplete: boolean };
const languages = { en: 'English', kn: 'ಕನ್ನಡ', hi: 'हिन्दी' };
const shortCuts = [
  { key: 'next', label: 'What should I study next?', icon: BookOpen },
  { key: 'today', label: 'Show today’s plan', icon: CalendarDays },
  { key: 'weak', label: 'What should I revise?', icon: Target },
] as const;

function failed(status: number) {
  if (status === 401) return 'Your sign-in changed. Reopen Smriti after signing in again.';
  if (status === 429) return 'The request limit was reached. Try again later.';
  if (status === 503) return 'AI answers are unavailable. You can still open the source.';
  if (status === 422)
    return 'I couldn’t verify the answer against this passage. Try another source.';
  return 'I couldn’t get a verified answer. Check your connection and try again.';
}

export default function Workspace(props: Props) {
  const { entries, ready, unavailable } = useSession();
  if (!ready)
    return (
      <p role="status" className={s.empty}>
        Opening your library…
      </p>
    );
  if (unavailable && !entries.length)
    return (
      <p className={s.empty}>Your local library is unavailable. Check browser storage access.</p>
    );
  // A deleted or replaced document invalidates even an already displayed answer.
  return <Session {...props} key={JSON.stringify(entries.map((e) => [e.id, e.hash]))} />;
}

function Session({ scope, member, canSignIn, path, close }: Props) {
  const preferences = member?.preferences;
  const [guestLanguage, setGuestLanguage] = useState<keyof typeof languages>('en');
  const language = preferences?.language ?? guestLanguage;
  const signIn = canSignIn && (
    <Link className={s.link} href={'/auth?next=' + encodeURIComponent(path)} onClick={close}>
      Sign in for personal study guidance <ArrowUpRight size={15} />
    </Link>
  );
  const { entries } = useSession();
  const current = entries.find((e) => path === '/read/' + encodeURIComponent(e.id));
  const [filter, setFilter] = useState(current?.id ?? '');
  const [pathId, setPathId] = useState(preferences?.paths[0]?.id ?? '');
  const track = preferences?.paths.find((p) => p.id === pathId);
  const trackLabel = track ? describePath(track) : '';
  const [enabled, setEnabled] = useState<boolean>();
  const [platformFlags, setPlatformFlags] = useState<PlatformFeatureFlags>(DEFAULT_PLATFORM_FLAGS);
  const [draft, setDraft] = useState('');
  const [question, setQuestion] = useState('');
  const [intent, setIntent] = useState<Intent>();
  const [results, setResults] = useState<Results>();
  const [index, select] = useState(0);
  const selected = results?.matches[index];
  const [turns, setTurns] = useState<Exchange[]>([]);
  const [busy, setBusy] = useState<'search' | 'ask'>();
  const [error, setError] = useState('');
  const [share, setShare] = useState(false);
  const [fresh, setFresh] = useState(false);
  const task = useRef<AbortController | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/smriti', { signal: controller.signal, cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        setEnabled(data.enabled === true);
        if (data.features && typeof data.features === 'object') {
          setPlatformFlags({ ...DEFAULT_PLATFORM_FLAGS, ...data.features });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setEnabled(false);
      });
    return () => {
      controller.abort();
      task.current?.abort();
    };
  }, []);
  useEffect(() => {
    const box = scroll.current;
    if (box) box.scrollTop = turns.length || error ? box.scrollHeight : 0;
  }, [intent, results, turns, error, question]);
  function stop() {
    task.current?.abort();
    task.current = null;
    setBusy(undefined);
  }
  function reset() {
    stop();
    setError('');
    setResults(undefined);
    select(0);
    setQuestion('');
    setIntent(undefined);
    setTurns([]);
    setShare(false);
    setFresh(false);
  }
  function start(kind: 'search' | 'ask') {
    stop();
    const controller = new AbortController();
    task.current = controller;
    setBusy(kind);
    setError('');
    return controller;
  }
  function active(controller: AbortController) {
    return !controller.signal.aborted && getScopeSignal() === scope && controller === task.current;
  }
  async function submit(q: string, mode: Intent = questionIntent(q)) {
    if (!q || busy) return;
    if (mode === 'search' && selected && turns.length && !fresh) {
      await ask(q);
      return;
    }
    reset();
    setIntent(mode);
    setQuestion(q);
    setDraft('');
    if (mode !== 'search') return;
    const controller = start('search');
    try {
      const result = await searchLibrary(
        entries.filter((e) => !filter || filter === e.id),
        scope,
        q,
        controller.signal,
      );
      if (active(controller)) setResults(result);
    } catch {
      if (active(controller)) setError('Could not search the library. Please try again.');
    } finally {
      if (active(controller)) setBusy(undefined);
    }
  }
  async function ask(q: string) {
    if (!selected || busy || !enabled || !q) return;
    const controller = start('ask');
    const timeout = setTimeout(() => {
      if (active(controller)) {
        stop();
        setError('That took too long. Try again.');
      }
    }, 35000);
    try {
      if (!(await passageStillCurrent(selected, scope))) {
        if (active(controller)) {
          reset();
          setDraft(q);
          setError('The source changed. Search again to review the latest version.');
        }
        return;
      }
      if (!active(controller)) return;
      const passage = approvedPassage(selected);
      const history: SmritiTurn[] = turns.slice(-2).flatMap<SmritiTurn>((t) => [
        { role: 'user', text: t.question },
        { role: 'assistant', text: t.answer.answer.slice(0, 600) },
      ]);
      const response = await fetch('/api/smriti', {
        method: 'POST',
        credentials: member ? 'same-origin' : 'omit',
        headers: {
          'Content-Type': 'application/json',
          'x-pustakflow': '1',
          ...(member ? { 'x-smriti-account': member.account } : {}),
        },
        signal: controller.signal,
        body: JSON.stringify({
          version: SMRITI_CONTRACT_VERSION,
          confirmed: true,
          question: q,
          language,
          level: 'standard',
          passage,
          ...(member && {
            turns: history,
            preferences: {
              memoryPaused: true,
              ...(share && trackLabel ? { goals: [trackLabel.slice(0, 120)] } : {}),
            },
          }),
        }),
      });
      if (!active(controller)) return;
      if (!response.ok) {
        await response.body?.cancel();
        const retry = Number(response.headers.get('Retry-After'));
        setError(
          response.status === 429 && retry > 0
            ? `Question limit reached. Try again in about ${Math.ceil(retry / 60)} min. You can still search your documents.`
            : failed(response.status),
        );
        return;
      }
      const parsed = validateSmritiResponse(await response.json());
      if (!active(controller)) return;
      if (!parsed.ok || 'error' in parsed.value) {
        setError(failed(422));
        return;
      }
      const answer = parsed.value;
      if (answer.status === 'insufficient_evidence') {
        setError(
          'This passage doesn’t contain enough evidence. Try a different match or a more specific question.',
        );
        return;
      }
      const currentSource = await passageStillCurrent(selected, scope);
      if (!active(controller)) return;
      if (!currentSource || !citationsMatch(passage, answer.citations)) {
        setError(failed(422));
        return;
      }
      setTurns((prev) => [...prev, { question: q, answer }].slice(-6));
      setDraft('');
    } catch {
      if (active(controller)) setError(failed(500));
    } finally {
      clearTimeout(timeout);
      if (active(controller)) setBusy(undefined);
    }
  }

  const follow = !!selected && turns.length > 0 && !fresh;
  return (
    <>
      <div ref={scroll} className={s.body}>
        {!intent ? (
          <div className={s.intro}>
            {preferences ? (
              <>
                <h3>
                  {preferences.displayName
                    ? 'Hi, ' + preferences.displayName + '.'
                    : 'How can I help?'}
                </h3>
                {trackLabel ? (
                  <p className={s.path}>{trackLabel}</p>
                ) : (
                  <Link className={s.link} onClick={close} href="/profile">
                    Choose a learning path <ArrowUpRight size={15} />
                  </Link>
                )}
                {preferences.paths.length > 1 && (
                  <select
                    className={s.select}
                    aria-label="Learning path"
                    value={pathId}
                    onChange={(e) => setPathId(e.target.value)}
                  >
                    {preferences.paths.map((p) => (
                      <option key={p.id} value={p.id}>
                        {describePath(p)}
                      </option>
                    ))}
                  </select>
                )}
                <p>Ask about a passage or pick up where you left off.</p>
              </>
            ) : (
              <>
                <h3>Ask about your documents</h3>
                <p>
                  I’ll find a passage on this device. Review it before sending, then tap the quote
                  in my answer to see it in your document.
                </p>
                <p>Guests can ask up to 5 questions an hour on this network.</p>
                <label>
                  Answer language
                  <select
                    className={s.select}
                    value={guestLanguage}
                    onChange={(e) => setGuestLanguage(e.target.value as keyof typeof languages)}
                  >
                    {Object.entries(languages).map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                {signIn}
              </>
            )}
            <div className={s.choices}>
              {member &&
                shortCuts.map(({ key, label, icon: Icon }) => (
                  <button key={key} onClick={() => void submit(label, key)}>
                    <Icon size={18} />
                    {label}
                    <ChevronRight size={15} />
                  </button>
                ))}
              {entries.length > 0 && (
                <button
                  onClick={() => {
                    setFilter('');
                    input.current?.focus();
                  }}
                >
                  <Search size={18} />
                  Search my library
                  <ChevronRight size={15} />
                </button>
              )}
              <button
                onClick={() =>
                  void submit('Where is the live chat and what features are enabled?', 'platform')
                }
              >
                <MessagesSquare size={18} />
                Live Rooms &amp; platform status
                <ChevronRight size={15} />
              </button>
            </div>
            {!entries.length && (
              <Link href="/" onClick={close} className={s.link}>
                Import your first document <ArrowUpRight size={16} />
              </Link>
            )}
          </div>
        ) : (
          <>
            <button
              className={s.link}
              onClick={() => {
                reset();
                setDraft('');
              }}
            >
              <ListRestart size={17} /> Start over
            </button>
            {!turns.length && <p className={s.question}>{question}</p>}
            {intent === 'platform' ? (
              <PlatformAssistant
                question={question}
                scope={scope}
                path={path}
                entries={entries}
                member={member}
                language={language}
                onGuestLanguageChange={setGuestLanguage}
                flags={platformFlags}
                aiEnabled={enabled}
                close={close}
              />
            ) : (
              <>
                {!member && intent !== 'search' && (
                  <div className={s.empty}>
                    <p>
                      Guest answers use only your documents. Personal plans and reviews require an
                      account.
                    </p>
                    {signIn}
                  </div>
                )}
                {member && intent !== 'search' ? (
                  <Agenda intent={intent} scope={scope} entries={entries} close={close} />
                ) : null}
              </>
            )}
            {results && (
              <>
                {results.incomplete && (
                  <p className={s.notice}>
                    Some pages were unavailable. Open the PDF in the reader to finish extracting
                    text.
                  </p>
                )}
                {!selected ? (
                  <div className={s.empty}>
                    <p>
                      {entries.length
                        ? 'I couldn’t find those words. Try a key term in the language of the source.'
                        : 'Import a document to search it here.'}
                    </p>
                    <Link href="/" className={s.link} onClick={close}>
                      Open library <ArrowUpRight size={15} />
                    </Link>
                  </div>
                ) : (
                  <>
                    {turns.length === 0 && (
                      <>
                        <p className={s.kicker}>
                          On this device · {results.matches.length}{' '}
                          {results.matches.length === 1 ? 'match' : 'matches'}
                        </p>
                        {results.matches.length > 1 && (
                          <select
                            className={s.select}
                            aria-label="Matching passage"
                            value={index}
                            onChange={(e) => {
                              select(Number(e.target.value));
                              setError('');
                            }}
                            disabled={!!busy}
                          >
                            {results.matches.map((hit, i) => (
                              <option key={i} value={i}>
                                {i + 1}. {hit.title}{' '}
                                {hit.page
                                  ? ' · p. ' + hit.page
                                  : ' · ' + hit.text.trim().slice(0, 35)}
                              </option>
                            ))}
                          </select>
                        )}
                      </>
                    )}
                    <article className={s.source}>
                      <Link href={sourceHref(selected)} onClick={close} className={s.link}>
                        <BookOpen size={16} />
                        {selected.title}
                        {selected.page ? ' · p. ' + selected.page : ''}
                        <ArrowUpRight size={16} />
                      </Link>
                      {!turns.length ? (
                        <blockquote dir="auto">{selected.text}</blockquote>
                      ) : (
                        <details>
                          <summary>Approved passage</summary>
                          <blockquote dir="auto">{selected.text}</blockquote>
                        </details>
                      )}
                    </article>
                    {!turns.length && !enabled && (
                      <p className={s.notice}>
                        {enabled === false
                          ? 'AI answers are off here. You can still search and open your sources.'
                          : 'Checking AI availability…'}
                      </p>
                    )}
                    {turns.map((turn, i) => (
                      <article key={i} className={s.exchange}>
                        <p className={s.question}>{turn.question}</p>
                        <p lang={language} dir="auto">
                          {turn.answer.answer}
                        </p>
                        {turn.answer.citations.map((citation, n) => (
                          <Link
                            key={n}
                            href={sourceHref(selected, citation)}
                            onClick={close}
                            className={s.quote}
                          >
                            <q dir="auto">{citation.quote}</q>
                            <small>
                              Open source {selected.page ? '· p. ' + selected.page : ''} ↗
                            </small>
                          </Link>
                        ))}
                      </article>
                    ))}
                  </>
                )}
              </>
            )}
          </>
        )}
        <div role="status">
          {busy && (
            <p className={s.notice}>
              {busy === 'search' ? 'Searching this device…' : 'Checking the source…'}
            </p>
          )}
          {error && <p className={s.notice}>{error}</p>}
        </div>
      </div>
      {selected && !turns.length && enabled ? (
        <section className={s.footer} aria-label="Review before sending">
          {trackLabel && (
            <label className={s.check}>
              <input
                type="checkbox"
                checked={share}
                disabled={!!busy}
                onChange={(e) => setShare(e.target.checked)}
              />
              Tailor the explanation to {trackLabel.slice(0, 120)}
            </label>
          )}
          <small>
            Send the question and this passage{share ? ' with your path' : ''} to Sarvam. Answer in{' '}
            {languages[language]}.
          </small>
          <div className={s.actions}>
            <button
              className={s.link}
              onClick={() => {
                reset();
                setDraft(question);
                requestAnimationFrame(() => input.current?.focus());
              }}
            >
              Edit question
            </button>
            {busy ? (
              <button className={s.primary} onClick={stop}>
                Stop
              </button>
            ) : (
              <button className={s.primary} onClick={() => void ask(question)}>
                Ask Smriti <ArrowUpRight size={16} />
              </button>
            )}
          </div>
        </section>
      ) : (
        <form
          className={s.footer}
          onSubmit={(e) => {
            e.preventDefault();
            void submit(draft.trim());
          }}
        >
          {turns.length > 0 && (
            <button
              type="button"
              className={s.link}
              disabled={!!busy}
              onClick={() => setFresh(!fresh)}
            >
              {fresh ? 'Return to this passage' : 'Search a new passage'}
            </button>
          )}
          {!follow && entries.length > 0 && (
            <select
              disabled={!!busy}
              aria-label="Search in"
              className={s.filter}
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                reset();
              }}
            >
              <option value="">All documents</option>
              {entries.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
          )}
          <div className={s.composer}>
            <textarea
              ref={input}
              rows={2}
              disabled={!!busy}
              maxLength={SMRITI_MAX_QUESTION_CHARS}
              placeholder={
                follow
                  ? 'Ask about this passage…'
                  : member
                    ? 'Ask about books, Rooms, or settings…'
                    : 'Ask about docs, Rooms, or settings…'
              }
              aria-label="Question for Smriti"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            {busy ? (
              <button type="button" key="stop" onClick={stop} aria-label="Stop">
                <Square size={16} />
              </button>
            ) : (
              <button
                type="submit"
                key="send"
                aria-label={follow ? 'Send follow-up' : 'Ask question'}
                disabled={!draft.trim()}
              >
                <ArrowUp size={21} />
              </button>
            )}
          </div>
          <small>
            {!member
              ? follow
                ? 'Sarvam receives only this question and the approved passage.'
                : 'Search stays on this device. No profile or plan is used.'
              : follow
                ? 'Sarvam receives this passage, your question' +
                  (share ? ', your path' : '') +
                  ' and up to two previous exchanges.'
                : 'Plan and search stay on this device.'}
          </small>
        </form>
      )}
    </>
  );
}
