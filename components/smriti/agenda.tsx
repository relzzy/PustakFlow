import Link from 'next/link';
import { rawDaysBetweenIso } from '@/lib/study-plan';
import { ArrowUpRight, Check, Coffee } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { computeScopedSchedule } from '@/lib/integration/adapters';
import { openScopedReviewStore } from '@/lib/integration/review-store';
import { useDocumentPlanMeta, useLocalIsoDay, useStudyPlanPrefs } from '@/lib/study-plan-store';
import { listMastery, type ConceptMastery, type Entry } from '@/lib/repository';
import { dueCards } from '@/lib/recall';
import type { Intent } from '@/lib/smriti-companion/search';
import s from './companion.module.css';

type StudyIntent = Exclude<Intent, 'search' | 'platform'>;
const headings: Record<StudyIntent, string> = {
  today: 'Today’s plan',
  tomorrow: 'Tomorrow’s plan',
  next: 'Up next',
  week: 'The next seven days',
  weak: 'What to revisit',
  exam: 'Exam target',
};

export default function Agenda({
  scope,
  entries,
  intent,
  close,
}: {
  scope: string;
  entries: Entry[];
  intent: StudyIntent;
  close: () => void;
}) {
  const todayIso = useLocalIsoDay();
  const { prefs, hydrated } = useStudyPlanPrefs(scope, todayIso);
  const docMeta = useDocumentPlanMeta(scope, entries);
  const [state, setState] = useState<{ mastery: ConceptMastery[]; due: number } | null>();
  useEffect(() => {
    let live = true;
    const store = openScopedReviewStore(scope);
    Promise.all([listMastery(undefined, scope), store.listAll()])
      .then(([mastery, cards]) => {
        if (live)
          setState({
            mastery,
            due: dueCards(cards, Date.now()).filter((card) =>
              entries.some((e) => e.id === card.documentId),
            ).length,
          });
      })
      .catch(() => {
        if (live) setState(null);
      });
    return () => {
      live = false;
    };
  }, [scope, entries, todayIso]);
  const schedule = useMemo(
    () =>
      computeScopedSchedule({ entries, mastery: state?.mastery ?? [], prefs, todayIso, docMeta }),
    [entries, state, prefs, todayIso, docMeta],
  );
  if (state === null)
    return (
      <p role="alert">
        I couldn’t read your progress.{' '}
        <Link href="/study-plan" onClick={close}>
          Check your plan
        </Link>
      </p>
    );
  if (!state || !hydrated) return <p role="status">Checking your plan…</p>;
  const { plan, completedSet, scheduledWeakTopics, selectionExhausted, effectiveExamDate } =
    schedule;
  const countdown = rawDaysBetweenIso(todayIso, effectiveExamDate);
  const day = plan.days[intent === 'tomorrow' ? 1 : 0];
  const blocks = day?.blocks ?? [];
  const next = blocks.find((b) => b.kind !== 'break' && !completedSet.has(b.id));
  const remaining = blocks
    .filter((b) => b.kind !== 'break' && !completedSet.has(b.id))
    .reduce((sum, b) => sum + b.minutes, 0);
  return (
    <section className={s.agenda}>
      <h3>{headings[intent]}</h3>
      {intent === 'exam' ? (
        <p>
          {effectiveExamDate}
          {countdown !== null &&
            (countdown < 0
              ? ' · Date passed'
              : countdown === 0
                ? ' · Today'
                : countdown === 1
                  ? ' · Tomorrow'
                  : ' · ' + countdown + ' days left')}
          {schedule.emergencyActive ? ' · Emergency sprint' : ''}
        </p>
      ) : selectionExhausted ? (
        <p>Choose a document for your plan. The previous selection is no longer available.</p>
      ) : !entries.length ? (
        <p>Add a book or paste notes to start a study plan.</p>
      ) : intent === 'weak' ? (
        <>
          {scheduledWeakTopics.length === 0 ? (
            <p>
              No weak topics in your selected documents yet. Try a quiz to check your understanding.
            </p>
          ) : (
            scheduledWeakTopics.map((t, i) => (
              <p key={i}>
                {t.concept} · {Math.round(t.accuracy * 100)}% correct
                <br />
                <small>{entries.find((e) => e.id === t.docId)?.title}</small>
              </p>
            ))
          )}
        </>
      ) : intent === 'week' ? (
        plan.days.slice(0, 7).map((d) => (
          <p key={d.date}>
            {d.date} · {d.totalStudyMinutes} min study · {d.breakMinutes} min breaks
          </p>
        ))
      ) : !day ? (
        <p>No blocks scheduled for that day.</p>
      ) : (
        <>
          <p>
            {remaining} min of study left · {day.breakMinutes} min in breaks planned
          </p>
          {intent === 'next' && !next ? <p>No more tasks scheduled today.</p> : null}
          {(intent === 'next' ? (next ? [next] : []) : blocks).map((b) => {
            const done = completedSet.has(b.id);
            const inner = (
              <>
                <span>
                  {b.kind === 'break' ? (
                    <Coffee size={15} />
                  ) : done ? (
                    <Check aria-label="Completed" size={16} />
                  ) : null}{' '}
                  {b.label}
                  <small>{b.detail}</small>
                </span>
                <b>{b.minutes}m</b>
              </>
            );
            return b.href ? (
              <Link key={b.id} className={s.row} href={b.href} onClick={close}>
                {inner}
              </Link>
            ) : (
              <div key={b.id} className={s.row}>
                {inner}
              </div>
            );
          })}
        </>
      )}
      <Link className={s.link} href="/study-plan" onClick={close}>
        Open study plan <ArrowUpRight size={16} />
      </Link>
      {state.due > 0 && (
        <Link className={s.link} href="/today" onClick={close}>
          Library review · {state.due} due <ArrowUpRight size={16} />
        </Link>
      )}
    </section>
  );
}
