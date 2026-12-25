export type PlanDocumentInput = {
  id: string;
  title: string;
  kind: 'PDF' | 'TXT' | 'Notes';
  pageCount?: number;
  currentPage?: number;
};

export type WeakTopicInput = {
  docId: string;
  concept: string;
  accuracy: number; // 0..1 derived from real quiz attempts only
};

export type StudyBlockKind = 'reading' | 'review' | 'recall' | 'break';

export type StudyBlock = {
  id: string;
  dayIndex: number;
  date: string; // YYYY-MM-DD
  label: string;
  docId?: string;
  docTitle?: string;
  kind: StudyBlockKind;
  minutes: number;
  detail: string;
  priority: 'high' | 'normal';
};

export type StudyDay = {
  dayIndex: number;
  date: string;
  totalStudyMinutes: number;
  blocks: StudyBlock[];
};

export type StudyPlanInput = {
  documents: PlanDocumentInput[];
  weakTopics?: WeakTopicInput[];
  startDate: string; // YYYY-MM-DD
  examDate: string; // YYYY-MM-DD
  hoursPerDay: number;
  examTomorrow: boolean;
};

export type StudyPlanResult = {
  days: StudyDay[];
  totalDays: number;
  totalStudyMinutes: number;
  focusDocCount: number;
  emergency: boolean;
};

function parseIsoDay(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(date.getTime())) return;
  return date;
}

export function formatIsoDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function addDaysIso(start: string, days: number) {
  const base = parseIsoDay(start) ?? new Date();
  const next = new Date(base.getTime() + days * 86_400_000);
  return formatIsoDay(next);
}

export function daysBetweenIso(start: string, end: string) {
  const a = parseIsoDay(start);
  const b = parseIsoDay(end);
  if (!a || !b) return 1;
  return Math.max(1, Math.round((b.getTime() - a.getTime()) / 86_400_000));
}

function clampHours(hours: number) {
  if (!Number.isFinite(hours)) return 2;
  return Math.min(12, Math.max(0.5, Math.round(hours * 2) / 2));
}

type QueueItem = {
  docId: string;
  docTitle: string;
  kind: 'reading' | 'review';
  label: string;
  detail: string;
  priority: 'high' | 'normal';
  sortKey: number;
};

function buildQueue(
  documents: PlanDocumentInput[],
  weakTopics: WeakTopicInput[],
  emergency: boolean,
): QueueItem[] {
  const docMap = new Map(documents.map((d) => [d.id, d]));
  const items: QueueItem[] = [];

  // Weak concepts derived from real quiz attempts come first.
  const sortedWeak = [...weakTopics]
    .filter((t) => docMap.has(t.docId) && Number.isFinite(t.accuracy))
    .sort((a, b) => a.accuracy - b.accuracy);

  for (const topic of sortedWeak) {
    const doc = docMap.get(topic.docId)!;
    const pct = Math.max(0, Math.min(100, Math.round(topic.accuracy * 100)));
    items.push({
      docId: doc.id,
      docTitle: doc.title,
      kind: 'review',
      label: `Revise: ${topic.concept}`,
      detail: `${doc.title} · ${pct}% quiz accuracy`,
      priority: 'high',
      sortKey: topic.accuracy,
    });
  }

  // Real library documents fill reading sessions (remaining pages prioritized when known).
  for (const doc of documents) {
    const hasPages = typeof doc.pageCount === 'number' && doc.pageCount > 0;
    const current =
      hasPages && typeof doc.currentPage === 'number'
        ? Math.min(doc.pageCount!, Math.max(1, doc.currentPage))
        : 1;
    const remaining = hasPages ? Math.max(0, doc.pageCount! - current + 1) : 0;
    const detail = hasPages
      ? remaining > 0
        ? `Page ${current} of ${doc.pageCount} (${remaining} left)`
        : `${doc.pageCount} pages · full revision`
      : `${doc.kind} · focused reading`;
    items.push({
      docId: doc.id,
      docTitle: doc.title,
      kind: emergency ? 'review' : 'reading',
      label: emergency ? `Rapid recap: ${doc.title}` : `Study: ${doc.title}`,
      detail,
      priority: emergency || (hasPages && remaining > 0) ? 'high' : 'normal',
      sortKey: 1 + (hasPages ? 0 : 0.2),
    });
  }

  return items;
}

// Pure deterministic study-plan generator. Zero LLM calls, zero fake content.
export function buildStudyPlan(input: StudyPlanInput): StudyPlanResult {
  const docs = input.documents.filter((d) => d.id && d.title.trim());
  if (docs.length === 0) {
    return {
      days: [],
      totalDays: 0,
      totalStudyMinutes: 0,
      focusDocCount: 0,
      emergency: input.examTomorrow,
    };
  }

  const emergency = input.examTomorrow;
  const totalDays = emergency ? 1 : Math.min(30, daysBetweenIso(input.startDate, input.examDate));
  const dailyBudget = Math.round(clampHours(input.hoursPerDay) * 60);
  const blockLength = emergency ? 35 : 45;
  const breakLength = emergency ? 10 : 15;
  const queue = buildQueue(docs, input.weakTopics ?? [], emergency);

  const days: StudyDay[] = [];
  let cursor = 0;
  let totalStudyMinutes = 0;

  for (let dayIndex = 0; dayIndex < totalDays; dayIndex++) {
    const date = addDaysIso(input.startDate, dayIndex);
    const blocks: StudyBlock[] = [];
    let remaining = dailyBudget;
    let studyToday = 0;
    let seq = 0;

    // Reserve a short active-recall block at the end of days >= 60 minutes.
    const reserveRecall = dailyBudget >= 60 ? (emergency ? 25 : 20) : 0;
    remaining -= reserveRecall;

    while (remaining >= 20) {
      const item = queue[cursor % queue.length];
      cursor++;
      const duration = Math.min(blockLength, remaining);
      blocks.push({
        id: `${date}-b${seq++}-${item.docId}`,
        dayIndex,
        date,
        label: item.label,
        docId: item.docId,
        docTitle: item.docTitle,
        kind: item.kind,
        minutes: duration,
        detail: item.detail,
        priority: item.priority,
      });
      remaining -= duration;
      studyToday += duration;

      if (remaining >= breakLength + 20) {
        blocks.push({
          id: `${date}-r${seq++}`,
          dayIndex,
          date,
          label: 'Short break',
          kind: 'break',
          minutes: breakLength,
          detail: 'Step away from the screen before the next block.',
          priority: 'normal',
        });
        remaining -= breakLength;
      }
    }

    if (reserveRecall > 0) {
      const recallTarget = queue[(cursor - 1 + queue.length) % queue.length];
      blocks.push({
        id: `${date}-recall`,
        dayIndex,
        date,
        label: emergency ? 'Final self-test & key formulas' : 'Active recall check',
        docId: recallTarget.docId,
        docTitle: recallTarget.docTitle,
        kind: 'recall',
        minutes: reserveRecall,
        detail: `Summarize key ideas from ${recallTarget.docTitle} without looking.`,
        priority: emergency ? 'high' : 'normal',
      });
      studyToday += reserveRecall;
    }

    totalStudyMinutes += studyToday;
    days.push({ dayIndex, date, totalStudyMinutes: studyToday, blocks });
  }

  return {
    days,
    totalDays,
    totalStudyMinutes,
    focusDocCount: docs.length,
    emergency,
  };
}
