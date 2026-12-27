export const MIN_HOURS_PER_DAY = 0.5;
export const MAX_HOURS_PER_DAY = 12;
export const HOURS_PER_DAY_STEP = 0.5;
export const DEFAULT_HOURS_PER_DAY = 2;
export const MAX_HORIZON_DAYS = 30;
export const PDF_MINUTES_PER_PAGE = 2;
export const WORDS_PER_MINUTE = 220;
export const DEFAULT_UNMEASURED_MINUTES = 180;
export const SEMANTIC_ID_PREFIX = 'sp2|';

export type ParagraphSpan = {
  /** 1-based paragraph number matching ParagraphPicker numbering. */
  index: number;
  start: number;
  end: number;
  words: number;
};

export type PlanDocumentInput = {
  id: string;
  title: string;
  kind: 'PDF' | 'TXT' | 'Notes';
  pageCount?: number;
  currentPage?: number;
  wordCount?: number;
  charCount?: number;
  paragraphCount?: number;
  estimatedMinutes?: number;
  currentOffset?: number;
  contentRevision?: string;
  /** Optional lightweight paragraph boundaries (numeric offsets only, never text). */
  paragraphSpans?: ParagraphSpan[];
};

export type WeakTopicInput = {
  docId: string;
  concept: string;
  accuracy: number; // 0..1 derived from real quiz attempts only
};

export type StudyBlockKind = 'reading' | 'review' | 'recall' | 'break';

export type StudyActivity =
  | 'first-read'
  | 'reread'
  | 'weak-review'
  | 'rapid-recap'
  | 'recall'
  | 'break';

export type StudyTarget =
  | {
      kind: 'pdf-pages';
      startPage: number;
      endPage: number;
      revision: string;
    }
  | {
      kind: 'text-range';
      startOffset: number;
      endOffset: number;
      startParagraph: number;
      endParagraph: number;
      revision: string;
    }
  | {
      kind: 'concept';
      concept: string;
      revision: string;
    }
  | {
      kind: 'recall';
      scope: 'doc' | 'weak-concepts';
      startPage?: number;
      endPage?: number;
      startOffset?: number;
      endOffset?: number;
      startParagraph?: number;
      endParagraph?: number;
      revision: string;
    };

export type StudyBlock = {
  id: string;
  dayIndex: number;
  date: string; // YYYY-MM-DD (local calendar day)
  label: string;
  docId?: string;
  docTitle?: string;
  kind: StudyBlockKind;
  activity?: StudyActivity;
  target?: StudyTarget;
  href?: string;
  minutes: number;
  detail: string;
  priority: 'high' | 'normal';
  estimated?: boolean;
};

export type StudyDay = {
  dayIndex: number;
  date: string;
  focusMinutes: number;
  recallMinutes: number;
  breakMinutes: number;
  /** Study minutes excluding breaks (focus + recall). */
  totalStudyMinutes: number;
  /** All scheduled minutes including breaks (focus + recall + break). */
  totalScheduledMinutes: number;
  /** Unused daily budget once useful work runs out or cannot fit. */
  unallocatedMinutes: number;
  blocks: StudyBlock[];
};

export type HoursValidationResult =
  | { ok: true; value: number }
  | { ok: false; error: string };

export type StudyPlanInput = {
  documents: PlanDocumentInput[];
  weakTopics?: WeakTopicInput[];
  startDate: string; // YYYY-MM-DD (local calendar day)
  examDate: string; // YYYY-MM-DD (regular target exam date)
  hoursPerDay: number;
  examTomorrow: boolean;
};

export type StudyPlanResult = {
  days: StudyDay[];
  totalDays: number;
  windowStartDate: string;
  windowEndDate: string;
  /** Effective exam target date (tomorrow when emergency sprint is active). */
  examDate: string;
  /** Regular saved exam date before any emergency override. */
  regularExamDate: string;
  /** Full days from startDate until effective examDate (0 for same-day exam). */
  daysUntilExam: number;
  isSameDayExam: boolean;
  isHorizonCapped: boolean;
  dailyBudgetMinutes: number;
  hoursValid: boolean;
  hoursError?: string;
  focusDocCount: number;
  totalFocusMinutes: number;
  totalRecallMinutes: number;
  totalBreakMinutes: number;
  /** Study minutes excluding breaks across the visible window. */
  totalStudyMinutes: number;
  /** Total scheduled minutes including breaks across the visible window. */
  totalScheduledMinutes: number;
  /** Unallocated minutes across the visible window. */
  totalUnallocatedMinutes: number;
  /** Distinct (docId, normalized concept) weak concepts actually scheduled in this plan. */
  scheduledWeakConceptCount: number;
  /** Unique keys for scheduled weak concepts. */
  scheduledWeakConceptKeys: string[];
  estimatedTotalWorkMinutes: number;
  remainingFirstReadMinutes: number;
  hasEstimatedDurations: boolean;
  emergency: boolean;
};

export function validateHoursPerDay(raw: unknown): HoursValidationResult {
  if (raw === null || raw === undefined) {
    return {
      ok: false,
      error: `Enter hours between ${MIN_HOURS_PER_DAY} and ${MAX_HOURS_PER_DAY} in ${HOURS_PER_DAY_STEP}-hour steps.`,
    };
  }
  let num: number;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) {
      return {
        ok: false,
        error: `Enter hours between ${MIN_HOURS_PER_DAY} and ${MAX_HOURS_PER_DAY} in ${HOURS_PER_DAY_STEP}-hour steps.`,
      };
    }
    num = Number(trimmed);
  } else if (typeof raw === 'number') {
    num = raw;
  } else {
    return {
      ok: false,
      error: `Enter hours between ${MIN_HOURS_PER_DAY} and ${MAX_HOURS_PER_DAY} in ${HOURS_PER_DAY_STEP}-hour steps.`,
    };
  }

  if (!Number.isFinite(num)) {
    return {
      ok: false,
      error: `Enter a valid number between ${MIN_HOURS_PER_DAY} and ${MAX_HOURS_PER_DAY}.`,
    };
  }
  if (num < MIN_HOURS_PER_DAY || num > MAX_HOURS_PER_DAY) {
    return {
      ok: false,
      error: `Choose between ${MIN_HOURS_PER_DAY} and ${MAX_HOURS_PER_DAY} hours per day.`,
    };
  }
  const scaled = num / HOURS_PER_DAY_STEP;
  if (Math.abs(scaled - Math.round(scaled)) > 1e-9) {
    return {
      ok: false,
      error: `Use ${HOURS_PER_DAY_STEP}-hour steps (for example 1, 1.5, 2, or 2.5).`,
    };
  }
  const normalized = Math.round(scaled) * HOURS_PER_DAY_STEP;
  return { ok: true, value: normalized };
}

export function isSemanticWorkId(id: string): boolean {
  return typeof id === 'string' && id.startsWith(SEMANTIC_ID_PREFIX);
}

function encodeIdPart(value: string): string {
  return encodeURIComponent(value.trim());
}

export function normalizeConceptKey(concept: string): string {
  return concept.trim().toLowerCase().replace(/\s+/g, ' ');
}

function targetIdPart(target?: StudyTarget): string {
  if (!target) return 'none';
  switch (target.kind) {
    case 'pdf-pages':
      return `p:${target.startPage}-${target.endPage}`;
    case 'text-range':
      return `t:${target.startParagraph}-${target.endParagraph}@${target.startOffset}-${target.endOffset}`;
    case 'concept':
      return `k:${encodeIdPart(normalizeConceptKey(target.concept))}`;
    case 'recall': {
      const range =
        target.startPage !== undefined && target.endPage !== undefined
          ? `p:${target.startPage}-${target.endPage}`
          : target.startOffset !== undefined && target.endOffset !== undefined
            ? `t:${target.startParagraph ?? 0}-${target.endParagraph ?? 0}@${target.startOffset}-${target.endOffset}`
            : 'all';
      return `rc:${target.scope}:${range}`;
    }
  }
}

export function buildSemanticBlockId(args: {
  date: string;
  activity: StudyActivity;
  docId?: string;
  target?: StudyTarget;
  minutes: number;
  occurrence: number;
}): string {
  if (args.activity === 'break') {
    return `${SEMANTIC_ID_PREFIX}${args.date}|break|m:${args.minutes}|n:${args.occurrence}`;
  }
  const rev = args.target?.revision ? encodeIdPart(args.target.revision) : 'default';
  const doc = args.docId ? encodeIdPart(args.docId) : 'none';
  return `${SEMANTIC_ID_PREFIX}${args.date}|${args.activity}|${doc}|${targetIdPart(args.target)}|r:${rev}|m:${args.minutes}|n:${args.occurrence}`;
}

export function parseIsoDay(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return undefined;
  }
  return date;
}

/** Formats a UTC calendar date as YYYY-MM-DD (used for UTC-constructed day math). */
export function formatIsoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Formats a Date's local calendar day as YYYY-MM-DD (safe across timezones like Asia/Kolkata). */
export function localIsoDay(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Milliseconds until the next local midnight (+250ms buffer to avoid firing a tick early). */
export function msUntilNextLocalMidnight(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 250);
  return Math.max(1000, next.getTime() - now.getTime());
}

export function addDaysIso(start: string, days: number): string {
  const base = parseIsoDay(start) ?? new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()));
  const next = new Date(base.getTime() + days * 86_400_000);
  return formatIsoDay(next);
}

/**
 * Raw signed day difference `end - start`. Returns `null` if either date is invalid.
 */
export function rawDaysBetweenIso(start: string, end: string): number | null {
  const a = parseIsoDay(start);
  const b = parseIsoDay(end);
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function daysBetweenIso(start: string, end: string): number {
  const diff = rawDaysBetweenIso(start, end);
  if (diff === null) return 1;
  return Math.max(1, diff);
}

export function buildStudyBlockHref(docId: string, target?: StudyTarget): string {
  const base = `/read/${encodeURIComponent(docId)}`;
  if (!target) return base;
  const params = new URLSearchParams();
  if (target.kind === 'pdf-pages') {
    params.set('page', String(target.startPage));
    if (target.endPage > target.startPage) params.set('endPage', String(target.endPage));
    params.set('from', 'plan');
  } else if (target.kind === 'text-range') {
    params.set('start', String(target.startOffset));
    params.set('end', String(target.endOffset));
    if (target.startParagraph > 0) params.set('pStart', String(target.startParagraph));
    if (target.endParagraph > 0) params.set('pEnd', String(target.endParagraph));
    params.set('from', 'plan');
  } else if (target.kind === 'recall') {
    if (target.startPage !== undefined) {
      params.set('page', String(target.startPage));
      if (target.endPage !== undefined && target.endPage > target.startPage) {
        params.set('endPage', String(target.endPage));
      }
      params.set('from', 'plan');
    } else if (target.startOffset !== undefined && target.endOffset !== undefined) {
      params.set('start', String(target.startOffset));
      params.set('end', String(target.endOffset));
      if (target.startParagraph && target.startParagraph > 0) {
        params.set('pStart', String(target.startParagraph));
      }
      if (target.endParagraph && target.endParagraph > 0) {
        params.set('pEnd', String(target.endParagraph));
      }
      params.set('from', 'plan');
    }
  } else {
    params.set('from', 'plan');
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export type ParsedPlanDestination =
  | { kind: 'none' }
  | { kind: 'pdf-page'; startPage: number; endPage: number }
  | { kind: 'text-offset'; startOffset: number; endOffset: number; startParagraph?: number; endParagraph?: number }
  | { kind: 'invalid' };

/**
 * Strictly validates numeric study-plan destination query params.
 * Never accepts document text or arbitrary strings.
 */
export function parsePlanDestinationParams(
  params: { get(name: string): string | null },
): ParsedPlanDestination {
  const pageRaw = params.get('page');
  const endPageRaw = params.get('endPage');
  const startRaw = params.get('start');
  const endRaw = params.get('end');
  const pStartRaw = params.get('pStart');
  const pEndRaw = params.get('pEnd');

  if (pageRaw !== null) {
    const startPage = Number(pageRaw);
    const endPage = endPageRaw !== null ? Number(endPageRaw) : startPage;
    if (
      !Number.isInteger(startPage) ||
      startPage < 1 ||
      !Number.isInteger(endPage) ||
      endPage < startPage
    ) {
      return { kind: 'invalid' };
    }
    return { kind: 'pdf-page', startPage, endPage };
  }

  if (startRaw !== null) {
    const startOffset = Number(startRaw);
    const endOffset = endRaw !== null ? Number(endRaw) : startOffset;
    if (
      !Number.isInteger(startOffset) ||
      startOffset < 0 ||
      !Number.isInteger(endOffset) ||
      endOffset < startOffset
    ) {
      return { kind: 'invalid' };
    }
    const pStart = pStartRaw !== null ? Number(pStartRaw) : undefined;
    const pEnd = pEndRaw !== null ? Number(pEndRaw) : undefined;
    return {
      kind: 'text-offset',
      startOffset,
      endOffset,
      startParagraph: pStart !== undefined && Number.isInteger(pStart) && pStart > 0 ? pStart : undefined,
      endParagraph: pEnd !== undefined && Number.isInteger(pEnd) && pEnd > 0 ? pEnd : undefined,
    };
  }

  return { kind: 'none' };
}

type DocUnit = {
  docId: string;
  docTitle: string;
  docKind: 'PDF' | 'TXT' | 'Notes';
  revision: string;
  activity: 'weak-review' | 'first-read' | 'reread' | 'rapid-recap';
  label: string;
  priority: 'high' | 'normal';
  remainingMinutes: number;
  totalMinutes: number;
  estimated: boolean;
  // For PDF slicing
  totalPages?: number;
  nextPage?: number;
  minutesPerPage?: number;
  // For text/notes slicing
  totalChars?: number;
  nextOffset?: number;
  paragraphSpans?: ParagraphSpan[];
  concept?: string;
  accuracyPercent?: number;
  // Track completed first-read chunk target for follow-up recall
  lastRange?: StudyTarget;
};

function estimateDocMinutes(doc: PlanDocumentInput): { minutes: number; measured: boolean; minutesPerPage?: number } {
  if (typeof doc.estimatedMinutes === 'number' && Number.isFinite(doc.estimatedMinutes) && doc.estimatedMinutes > 0) {
    return { minutes: Math.max(1, Math.round(doc.estimatedMinutes)), measured: true };
  }
  if (doc.kind === 'PDF' && typeof doc.pageCount === 'number' && Number.isInteger(doc.pageCount) && doc.pageCount > 0) {
    return {
      minutes: doc.pageCount * PDF_MINUTES_PER_PAGE,
      measured: true,
      minutesPerPage: PDF_MINUTES_PER_PAGE,
    };
  }
  if (typeof doc.wordCount === 'number' && Number.isFinite(doc.wordCount) && doc.wordCount > 0) {
    return {
      minutes: Math.max(1, Math.ceil(doc.wordCount / WORDS_PER_MINUTE)),
      measured: true,
    };
  }
  if (typeof doc.charCount === 'number' && Number.isFinite(doc.charCount) && doc.charCount > 0) {
    const approxWords = Math.max(1, Math.round(doc.charCount / 6));
    return {
      minutes: Math.max(1, Math.ceil(approxWords / WORDS_PER_MINUTE)),
      measured: false,
    };
  }
  return { minutes: DEFAULT_UNMEASURED_MINUTES, measured: false };
}

function paragraphForOffset(spans: ParagraphSpan[] | undefined, offset: number, fallbackTotal?: number): number {
  if (spans && spans.length > 0) {
    for (const span of spans) {
      if (offset <= span.end) return span.index;
    }
    return spans[spans.length - 1].index;
  }
  if (fallbackTotal && fallbackTotal > 0) return fallbackTotal;
  return 0;
}

function formatRangeSummary(target: StudyTarget, docKind: 'PDF' | 'TXT' | 'Notes', totalPages?: number): string {
  if (target.kind === 'pdf-pages') {
    const span =
      target.startPage === target.endPage
        ? `Page ${target.startPage}`
        : `Pages ${target.startPage}–${target.endPage}`;
    return totalPages ? `${span} of ${totalPages}` : span;
  }
  if (target.kind === 'text-range') {
    if (target.startParagraph > 0 && target.endParagraph > 0) {
      return target.startParagraph === target.endParagraph
        ? `Paragraph ${target.startParagraph}`
        : `Paragraphs ${target.startParagraph}–${target.endParagraph}`;
    }
    return `${docKind} section`;
  }
  return docKind;
}

// Pure deterministic study-plan generator. Zero LLM calls, zero fake content.
export function buildStudyPlan(input: StudyPlanInput): StudyPlanResult {
  // Deterministic order by document id so library reordering never changes block IDs or ranges.
  const docs = [...input.documents]
    .filter((d) => d.id && d.title.trim())
    .sort((a, b) => a.id.localeCompare(b.id));

  const hoursCheck = validateHoursPerDay(input.hoursPerDay);
  const effectiveHours = hoursCheck.ok ? hoursCheck.value : DEFAULT_HOURS_PER_DAY;
  const dailyBudget = Math.round(effectiveHours * 60);

  const emergency = Boolean(input.examTomorrow);
  const startDate = parseIsoDay(input.startDate) ? input.startDate.trim() : localIsoDay(new Date());
  const regularExamDate = parseIsoDay(input.examDate) ? input.examDate.trim() : startDate;
  const effectiveExamDate = emergency ? addDaysIso(startDate, 1) : regularExamDate;
  const rawDiff = rawDaysBetweenIso(startDate, effectiveExamDate);
  const daysUntilExam = rawDiff === null ? 0 : Math.max(0, rawDiff);
  const isSameDayExam = !emergency && rawDiff !== null && rawDiff <= 0;
  const totalDays = emergency ? 1 : Math.min(MAX_HORIZON_DAYS, Math.max(1, daysUntilExam || 1));
  const isHorizonCapped = !emergency && daysUntilExam > MAX_HORIZON_DAYS;
  const windowStartDate = startDate;
  const windowEndDate = addDaysIso(windowStartDate, totalDays - 1);

  if (docs.length === 0) {
    return {
      days: [],
      totalDays: 0,
      windowStartDate,
      windowEndDate: windowStartDate,
      examDate: effectiveExamDate,
      regularExamDate,
      daysUntilExam,
      isSameDayExam,
      isHorizonCapped: false,
      dailyBudgetMinutes: dailyBudget,
      hoursValid: hoursCheck.ok,
      hoursError: hoursCheck.ok ? undefined : hoursCheck.error,
      focusDocCount: 0,
      totalFocusMinutes: 0,
      totalRecallMinutes: 0,
      totalBreakMinutes: 0,
      totalStudyMinutes: 0,
      totalScheduledMinutes: 0,
      totalUnallocatedMinutes: 0,
      scheduledWeakConceptCount: 0,
      scheduledWeakConceptKeys: [],
      estimatedTotalWorkMinutes: 0,
      remainingFirstReadMinutes: 0,
      hasEstimatedDurations: false,
      emergency,
    };
  }

  const docMap = new Map(docs.map((d) => [d.id, d]));
  const docEstimates = new Map(docs.map((d) => [d.id, estimateDocMinutes(d)]));
  const hasEstimatedDurations = [...docEstimates.values()].some((e) => !e.measured) ||
    docs.some((d) => d.kind === 'PDF');

  const blockLength = emergency ? 35 : 45;
  const breakLength = emergency ? 10 : 15;

  // Build deterministic work queue: weak concepts first, then real document reading/recap.
  const weakUnits: DocUnit[] = [...(input.weakTopics ?? [])]
    .filter((t) => docMap.has(t.docId) && Number.isFinite(t.accuracy) && t.concept.trim().length > 0)
    .sort((a, b) => {
      if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
      const docCmp = a.docId.localeCompare(b.docId);
      if (docCmp !== 0) return docCmp;
      return normalizeConceptKey(a.concept).localeCompare(normalizeConceptKey(b.concept));
    })
    .map((topic) => {
      const doc = docMap.get(topic.docId)!;
      const pct = Math.max(0, Math.min(100, Math.round(topic.accuracy * 100)));
      const est = Math.min(emergency ? 30 : 25, Math.max(15, docEstimates.get(doc.id)!.minutes));
      return {
        docId: doc.id,
        docTitle: doc.title,
        docKind: doc.kind,
        revision: doc.contentRevision ?? 'default',
        activity: 'weak-review',
        label: `Revise: ${topic.concept.trim()}`,
        priority: 'high',
        remainingMinutes: est,
        totalMinutes: est,
        estimated: true,
        concept: topic.concept.trim(),
        accuracyPercent: pct,
      };
    });

  // Deduplicate weak units with same (docId, normalizedConcept).
  const seenWeak = new Set<string>();
  const uniqueWeakUnits = weakUnits.filter((unit) => {
    const key = `${unit.docId}::${normalizeConceptKey(unit.concept!)}`;
    if (seenWeak.has(key)) return false;
    seenWeak.add(key);
    return true;
  });

  // First-pass reading units (or rapid-recap in emergency mode).
  const readUnits: DocUnit[] = docs.map((doc) => {
    const est = docEstimates.get(doc.id)!;
    const isPdf = doc.kind === 'PDF' && typeof doc.pageCount === 'number' && doc.pageCount > 0;
    const revision = doc.contentRevision ?? (isPdf ? `pages-${doc.pageCount}` : doc.charCount ? `len-${doc.charCount}` : 'default');
    const minutes = emergency ? est.minutes : est.minutes;
    return {
      docId: doc.id,
      docTitle: doc.title,
      docKind: doc.kind,
      revision,
      activity: emergency ? 'rapid-recap' : 'first-read',
      label: emergency ? `Rapid recap: ${doc.title}` : `Study: ${doc.title}`,
      priority: emergency ? 'high' : 'normal',
      remainingMinutes: minutes,
      totalMinutes: minutes,
      estimated: !est.measured || isPdf,
      totalPages: isPdf ? doc.pageCount : undefined,
      nextPage: isPdf ? 1 : undefined,
      minutesPerPage: est.minutesPerPage,
      totalChars: doc.charCount,
      nextOffset: doc.charCount ? 0 : undefined,
      paragraphSpans: doc.paragraphSpans,
    };
  });

  // Purposeful bounded reread units: at most one short review pass per document that finishes
  // first reading, so we never infinitely repeat a 123-min note into 595 min of focused reading.
  const rereadBudgetPerDoc = new Map<string, number>();
  if (!emergency) {
    for (const doc of docs) {
      const est = docEstimates.get(doc.id)!;
      // Only offer a bounded reread when there is enough substance (>= 15 min) and multiple days.
      if (est.minutes >= 15 && totalDays >= 2) {
        rereadBudgetPerDoc.set(doc.id, Math.min(45, Math.max(15, Math.round(est.minutes * 0.25))));
      }
    }
  }

  const totalEstimatedFirstRead = readUnits.reduce((sum, u) => sum + u.totalMinutes, 0);
  const totalEstimatedWeak = uniqueWeakUnits.reduce((sum, u) => sum + u.totalMinutes, 0);
  const estimatedTotalWorkMinutes = totalEstimatedFirstRead + totalEstimatedWeak;

  const days: StudyDay[] = [];
  let totalFocusMinutes = 0;
  let totalRecallMinutes = 0;
  let totalBreakMinutes = 0;
  let totalUnallocatedMinutes = 0;
  const scheduledWeakKeys = new Set<string>();
  const completedDocs = new Map<string, { title: string; kind: 'PDF' | 'TXT' | 'Notes'; revision: string; lastTarget?: StudyTarget }>();

  for (let dayIndex = 0; dayIndex < totalDays; dayIndex++) {
    const date = addDaysIso(startDate, dayIndex);
    const blocks: StudyBlock[] = [];
    const occurrenceCounts = new Map<string, number>();
    let remaining = dailyBudget;
    let focusToday = 0;
    let recallToday = 0;
    let breakToday = 0;
    let lastStudyRef: { docId: string; docTitle: string; revision: string; target?: StudyTarget } | undefined;

    function nextOccurrence(baseKey: string): number {
      const next = (occurrenceCounts.get(baseKey) ?? 0) + 1;
      occurrenceCounts.set(baseKey, next);
      return next;
    }

    function pushBlock(spec: {
      activity: StudyActivity;
      kind: StudyBlockKind;
      docId?: string;
      docTitle?: string;
      target?: StudyTarget;
      label: string;
      detail: string;
      minutes: number;
      priority: 'high' | 'normal';
      estimated?: boolean;
    }) {
      const tempId = buildSemanticBlockId({
        date,
        activity: spec.activity,
        docId: spec.docId,
        target: spec.target,
        minutes: spec.minutes,
        occurrence: 1,
      });
      const occ = nextOccurrence(tempId);
      const id =
        occ === 1
          ? tempId
          : buildSemanticBlockId({
              date,
              activity: spec.activity,
              docId: spec.docId,
              target: spec.target,
              minutes: spec.minutes,
              occurrence: occ,
            });
      const href = spec.docId && spec.kind !== 'break' ? buildStudyBlockHref(spec.docId, spec.target) : undefined;
      blocks.push({
        id,
        dayIndex,
        date,
        label: spec.label,
        docId: spec.docId,
        docTitle: spec.docTitle,
        kind: spec.kind,
        activity: spec.activity,
        target: spec.target,
        href,
        minutes: spec.minutes,
        detail: spec.detail,
        priority: spec.priority,
        estimated: spec.estimated,
      });
    }

    // Reserve a short active-recall block at the end of days >= 60 min when useful work exists.
    const hasPendingWork =
      uniqueWeakUnits.some((u) => u.remainingMinutes > 0) ||
      readUnits.some((u) => u.remainingMinutes > 0);
    const hasAnyRecallCandidate = hasPendingWork || completedDocs.size > 0;
    // Only reserve recall when there is enough material to warrant a >= 20 min recall session.
    const totalRemainingPlusDone =
      uniqueWeakUnits.reduce((s, u) => s + u.remainingMinutes, 0) +
      readUnits.reduce((s, u) => s + u.remainingMinutes, 0);
    const canReserveRecall =
      dailyBudget >= 60 &&
      hasAnyRecallCandidate &&
      (totalRemainingPlusDone >= 15 || (completedDocs.size > 0 && dayIndex < 3));

    const reserveRecall = canReserveRecall ? (emergency ? 25 : 20) : 0;
    remaining -= reserveRecall;

    function pickNextWorkUnit(): DocUnit | undefined {
      const weak = uniqueWeakUnits.find((u) => u.remainingMinutes > 0);
      if (weak) return weak;
      const read = readUnits.find((u) => u.remainingMinutes > 0);
      if (read) return read;
      // Bounded reread pass: only if budget remains after finishing first-read, never infinite loops.
      if (!emergency) {
        for (const doc of docs) {
          const left = rereadBudgetPerDoc.get(doc.id) ?? 0;
          if (left >= 15) {
            const est = docEstimates.get(doc.id)!;
            const isPdf = doc.kind === 'PDF' && typeof doc.pageCount === 'number' && doc.pageCount > 0;
            const revision = doc.contentRevision ?? (isPdf ? `pages-${doc.pageCount}` : doc.charCount ? `len-${doc.charCount}` : 'default');
            rereadBudgetPerDoc.set(doc.id, 0);
            return {
              docId: doc.id,
              docTitle: doc.title,
              docKind: doc.kind,
              revision,
              activity: 'reread',
              label: `Reread & consolidate: ${doc.title}`,
              priority: 'normal',
              remainingMinutes: left,
              totalMinutes: left,
              estimated: true,
              totalPages: isPdf ? doc.pageCount : undefined,
              nextPage: isPdf ? 1 : undefined,
              minutesPerPage: est.minutesPerPage,
              totalChars: doc.charCount,
              nextOffset: doc.charCount ? 0 : undefined,
              paragraphSpans: doc.paragraphSpans,
            };
          }
        }
      }
      return undefined;
    }

    while (remaining > 0) {
      const unit = pickNextWorkUnit();
      if (!unit) break;

      // For normal chunks, avoid tiny orphan slivers unless that's all that remains in the unit.
      const minFit = Math.min(unit.remainingMinutes, 15);
      if (remaining < minFit) break;

      const duration = Math.min(blockLength, remaining, unit.remainingMinutes);
      let target: StudyTarget;
      let detail: string;
      let kind: StudyBlockKind;

      if (unit.activity === 'weak-review') {
        kind = 'review';
        target = { kind: 'concept', concept: unit.concept!, revision: unit.revision };
        detail = `${unit.docTitle} · ${unit.accuracyPercent}% quiz accuracy · weak-concept review`;
        scheduledWeakKeys.add(`${unit.docId}::${normalizeConceptKey(unit.concept!)}`);
      } else if (unit.totalPages && unit.nextPage !== undefined && unit.minutesPerPage) {
        kind = unit.activity === 'rapid-recap' ? 'review' : 'reading';
        const isLastSlice = duration >= unit.remainingMinutes;
        const pageAdvance = isLastSlice
          ? unit.totalPages - unit.nextPage + 1
          : Math.max(1, Math.min(unit.totalPages - unit.nextPage + 1, Math.round(duration / unit.minutesPerPage)));
        const startPage = unit.nextPage;
        const endPage = isLastSlice ? unit.totalPages : Math.min(unit.totalPages, startPage + pageAdvance - 1);
        unit.nextPage = endPage + 1;
        target = { kind: 'pdf-pages', startPage, endPage, revision: unit.revision };
        const rangeLabel = formatRangeSummary(target, unit.docKind, unit.totalPages);
        const remainingAfter = Math.max(0, unit.remainingMinutes - duration);
        const phase =
          unit.activity === 'rapid-recap'
            ? 'rapid recap'
            : unit.activity === 'reread'
              ? 'purposeful reread'
              : 'first reading';
        detail = `${rangeLabel} · ${phase}${remainingAfter > 0 ? ` · ~${remainingAfter} min left` : ' · finishes doc'} (est.)`;
      } else if (unit.totalChars && unit.nextOffset !== undefined) {
        kind = unit.activity === 'rapid-recap' ? 'review' : 'reading';
        const isLastSlice = duration >= unit.remainingMinutes;
        const ratio = unit.remainingMinutes > 0 ? duration / unit.remainingMinutes : 1;
        const startOffset = unit.nextOffset;
        let endOffset = isLastSlice
          ? unit.totalChars
          : Math.min(unit.totalChars, startOffset + Math.max(1, Math.round((unit.totalChars - startOffset) * ratio)));
        // Snap endOffset cleanly to paragraph boundary when spans are available.
        if (!isLastSlice && unit.paragraphSpans && unit.paragraphSpans.length > 0) {
          const snap = unit.paragraphSpans.find((s) => s.end >= endOffset);
          if (snap && snap.end > startOffset) endOffset = snap.end;
        }
        const startParagraph = paragraphForOffset(unit.paragraphSpans, startOffset);
        const endParagraph = paragraphForOffset(unit.paragraphSpans, Math.max(startOffset, endOffset - 1), unit.paragraphSpans?.length);
        unit.nextOffset = endOffset;
        target = {
          kind: 'text-range',
          startOffset,
          endOffset,
          startParagraph,
          endParagraph,
          revision: unit.revision,
        };
        const rangeLabel = formatRangeSummary(target, unit.docKind);
        const remainingAfter = Math.max(0, unit.remainingMinutes - duration);
        const phase =
          unit.activity === 'rapid-recap'
            ? 'rapid recap'
            : unit.activity === 'reread'
              ? 'purposeful reread'
              : 'first reading';
        detail = `${rangeLabel} · ${phase}${remainingAfter > 0 ? ` · ~${remainingAfter} min left` : ' · finishes doc'}${unit.estimated ? ' (est.)' : ''}`;
      } else {
        kind = unit.activity === 'rapid-recap' ? 'review' : 'reading';
        target = {
          kind: 'text-range',
          startOffset: 0,
          endOffset: 0,
          startParagraph: 0,
          endParagraph: 0,
          revision: unit.revision,
        };
        const remainingAfter = Math.max(0, unit.remainingMinutes - duration);
        const phase =
          unit.activity === 'rapid-recap'
            ? 'rapid recap'
            : unit.activity === 'reread'
              ? 'purposeful reread'
              : 'focused reading';
        detail = `${unit.docKind} · ${phase}${remainingAfter > 0 ? ` · ~${remainingAfter} min left` : ''}${unit.estimated ? ' (length est.)' : ''}`;
      }

      pushBlock({
        activity: unit.activity,
        kind,
        docId: unit.docId,
        docTitle: unit.docTitle,
        target,
        label: unit.label,
        detail,
        minutes: duration,
        priority: unit.priority,
        estimated: unit.estimated,
      });

      unit.remainingMinutes = Math.max(0, unit.remainingMinutes - duration);
      remaining -= duration;
      focusToday += duration;
      lastStudyRef = { docId: unit.docId, docTitle: unit.docTitle, revision: unit.revision, target };
      if (unit.activity !== 'weak-review' && unit.remainingMinutes === 0) {
        completedDocs.set(unit.docId, {
          title: unit.docTitle,
          kind: unit.docKind,
          revision: unit.revision,
          lastTarget: target,
        });
      }

      // Only add a break if there is STILL more useful work that fits after the break!
      const hasMoreWorkAfterBreak =
        uniqueWeakUnits.some((u) => u.remainingMinutes > 0) ||
        readUnits.some((u) => u.remainingMinutes > 0);
      if (hasMoreWorkAfterBreak && remaining >= breakLength + 20) {
        pushBlock({
          activity: 'break',
          kind: 'break',
          label: 'Short break',
          detail: 'Step away from the screen before the next block.',
          minutes: breakLength,
          priority: 'normal',
        });
        remaining -= breakLength;
        breakToday += breakLength;
      }
    }

    if (reserveRecall > 0) {
      const recallDoc =
        lastStudyRef ??
        (() => {
          const fallbackDoc = docs[dayIndex % docs.length];
          const doneMeta = completedDocs.get(fallbackDoc.id);
          return {
            docId: fallbackDoc.id,
            docTitle: fallbackDoc.title,
            revision: doneMeta?.revision ?? fallbackDoc.contentRevision ?? 'default',
            target: doneMeta?.lastTarget,
          };
        })();

      // Only schedule recall if we actually studied today OR are reviewing a completed doc.
      const shouldRecall = focusToday > 0 || completedDocs.has(recallDoc.docId);
      if (shouldRecall) {
        const recallTarget: StudyTarget = {
          kind: 'recall',
          scope: 'doc',
          ...(recallDoc.target?.kind === 'pdf-pages'
            ? { startPage: recallDoc.target.startPage, endPage: recallDoc.target.endPage }
            : recallDoc.target?.kind === 'text-range' && recallDoc.target.endOffset > 0
              ? {
                  startOffset: recallDoc.target.startOffset,
                  endOffset: recallDoc.target.endOffset,
                  startParagraph: recallDoc.target.startParagraph,
                  endParagraph: recallDoc.target.endParagraph,
                }
              : {}),
          revision: recallDoc.revision,
        };
        pushBlock({
          activity: 'recall',
          kind: 'recall',
          docId: recallDoc.docId,
          docTitle: recallDoc.docTitle,
          target: recallTarget,
          label: emergency ? 'Final self-test & key formulas' : 'Active recall check',
          detail: `Summarize key ideas from ${recallDoc.docTitle} without looking.`,
          minutes: reserveRecall,
          priority: emergency ? 'high' : 'normal',
        });
        recallToday += reserveRecall;
      } else {
        remaining += reserveRecall;
      }
    }

    const studyToday = focusToday + recallToday;
    const scheduledToday = studyToday + breakToday;
    const unallocatedToday = Math.max(0, dailyBudget - scheduledToday);

    totalFocusMinutes += focusToday;
    totalRecallMinutes += recallToday;
    totalBreakMinutes += breakToday;
    totalUnallocatedMinutes += unallocatedToday;

    days.push({
      dayIndex,
      date,
      focusMinutes: focusToday,
      recallMinutes: recallToday,
      breakMinutes: breakToday,
      totalStudyMinutes: studyToday,
      totalScheduledMinutes: scheduledToday,
      unallocatedMinutes: unallocatedToday,
      blocks,
    });
  }

  const remainingFirstReadMinutes = readUnits.reduce((sum, u) => sum + u.remainingMinutes, 0);
  const totalStudyMinutes = totalFocusMinutes + totalRecallMinutes;
  const totalScheduledMinutes = totalStudyMinutes + totalBreakMinutes;

  return {
    days,
    totalDays,
    windowStartDate,
    windowEndDate,
    examDate: effectiveExamDate,
    regularExamDate,
    daysUntilExam,
    isSameDayExam,
    isHorizonCapped,
    dailyBudgetMinutes: dailyBudget,
    hoursValid: hoursCheck.ok,
    hoursError: hoursCheck.ok ? undefined : hoursCheck.error,
    focusDocCount: docs.length,
    totalFocusMinutes,
    totalRecallMinutes,
    totalBreakMinutes,
    totalStudyMinutes,
    totalScheduledMinutes,
    totalUnallocatedMinutes,
    scheduledWeakConceptCount: scheduledWeakKeys.size,
    scheduledWeakConceptKeys: [...scheduledWeakKeys],
    estimatedTotalWorkMinutes,
    remainingFirstReadMinutes,
    hasEstimatedDurations,
    emergency,
  };
}
