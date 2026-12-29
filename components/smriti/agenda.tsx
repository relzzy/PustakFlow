import Link from 'next/link';
import { smritiExtraCopy, type SmritiExtraCopyKey } from '@/lib/interface-copy/smriti-extra-copy';
import { useInterfaceLocale } from '@/lib/interface-copy/use-locale';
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
const headingKeys: Record<StudyIntent, SmritiExtraCopyKey> = {
  today: 'agenda.heading.today',
  tomorrow: 'agenda.heading.tomorrow',
  next: 'agenda.heading.next',
  week: 'agenda.heading.week',
  weak: 'agenda.heading.weak',
  exam: 'agenda.heading.exam',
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
  const { locale } = useInterfaceLocale();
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
        {smritiExtraCopy(locale, 'agenda.readError')}{' '}
        <Link href="/study-plan" onClick={close}>
          {smritiExtraCopy(locale, 'agenda.checkPlanLink')}
        </Link>
      </p>
    );
  if (!state || !hydrated) return <p role="status">{smritiExtraCopy(locale, 'agenda.checking')}</p>;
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
    <section className={s.agenda} lang={locale}>
      <h3>{smritiExtraCopy(locale, headingKeys[intent])}</h3>
      {intent === 'exam' ? (
        <p>
          {effectiveExamDate}
          {countdown !== null &&
            (countdown < 0
              ? smritiExtraCopy(locale, 'agenda.datePassed')
              : countdown === 0
                ? smritiExtraCopy(locale, 'agenda.today')
                : countdown === 1
                  ? smritiExtraCopy(locale, 'agenda.tomorrow')
                  : smritiExtraCopy(locale, 'agenda.daysLeft', { count: countdown }))}
          {schedule.emergencyActive ? smritiExtraCopy(locale, 'agenda.emergencySprint') : ''}
        </p>
      ) : selectionExhausted ? (
        <p>{smritiExtraCopy(locale, 'agenda.selectionExhausted')}</p>
      ) : !entries.length ? (
        <p>{smritiExtraCopy(locale, 'agenda.noEntries')}</p>
      ) : intent === 'weak' ? (
        <>
          {scheduledWeakTopics.length === 0 ? (
            <p>{smritiExtraCopy(locale, 'agenda.noWeak')}</p>
          ) : (
            scheduledWeakTopics.map((t, i) => (
              <p key={i}>
                {smritiExtraCopy(locale, 'agenda.weakAccuracy', {
                  concept: t.concept,
                  accuracy: Math.round(t.accuracy * 100),
                })}
                <br />
                <small>{entries.find((e) => e.id === t.docId)?.title}</small>
              </p>
            ))
          )}
        </>
      ) : intent === 'week' ? (
        plan.days.slice(0, 7).map((d) => (
          <p key={d.date}>
            {smritiExtraCopy(locale, 'agenda.weekLine', {
              date: d.date,
              study: d.totalStudyMinutes,
              breaks: d.breakMinutes,
            })}
          </p>
        ))
      ) : !day ? (
        <p>{smritiExtraCopy(locale, 'agenda.noBlocks')}</p>
      ) : (
        <>
          <p>
            {smritiExtraCopy(locale, 'agenda.daySummary', {
              remaining,
              breaks: day.breakMinutes,
            })}
          </p>
          {intent === 'next' && !next ? <p>{smritiExtraCopy(locale, 'agenda.noMoreTasks')}</p> : null}
          {(intent === 'next' ? (next ? [next] : []) : blocks).map((b) => {
            const done = completedSet.has(b.id);
            const inner = (
              <>
                <span>
                  {b.kind === 'break' ? (
                    <Coffee size={15} />
                  ) : done ? (
                    <Check aria-label={smritiExtraCopy(locale, 'agenda.completed')} size={16} />
                  ) : null}{' '}
                  {b.label}
                  <small>{b.detail}</small>
                </span>
                <b>{smritiExtraCopy(locale, 'agenda.minutesShort', { min: b.minutes })}</b>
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
        {smritiExtraCopy(locale, 'agenda.openPlan')} <ArrowUpRight size={16} />
      </Link>
      {state.due > 0 && (
        <Link className={s.link} href="/today" onClick={close}>
          {smritiExtraCopy(locale, 'agenda.libraryReview', { count: state.due })}{' '}
          <ArrowUpRight size={16} />
        </Link>
      )}
    </section>
  );
}
