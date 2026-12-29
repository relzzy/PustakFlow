export type TourLanguage =
  | 'en'
  | 'hi'
  | 'bn'
  | 'ta'
  | 'te'
  | 'kn'
  | 'ml'
  | 'mr'
  | 'gu'
  | 'pa'
  | 'od';

export type TourStatus = 'active' | 'skipped' | 'complete';

export type TourStepId = 'import' | 'select' | 'preview' | 'source' | 'quiz' | 'complete';

export type TourEvent =
  | 'imported'
  | 'selected'
  | 'previewed'
  | 'sourceShown'
  | 'answered'
  | 'bookmarked'
  | 'skip'
  | 'back'
  | 'replay';

export type TourCheckpoint = {
  version: number;
  step: string;
  status: TourStatus;
};

export const TOUR_VERSION = 1;

export const TOUR_STEPS: readonly Exclude<TourStepId, 'complete'>[] = [
  'import',
  'select',
  'preview',
  'source',
  'quiz',
] as const;

export const INITIAL_TOUR_CHECKPOINT: TourCheckpoint = {
  version: TOUR_VERSION,
  step: 'import',
  status: 'active',
};

const VALID_STEP_SET = new Set<string>(['import', 'select', 'preview', 'source', 'quiz', 'complete']);

export function normalizeCheckpoint(checkpoint: TourCheckpoint): TourCheckpoint {
  if (!checkpoint || checkpoint.version !== TOUR_VERSION || !VALID_STEP_SET.has(checkpoint.step)) {
    return { ...INITIAL_TOUR_CHECKPOINT };
  }
  const status: TourStatus =
    checkpoint.status === 'complete' || checkpoint.status === 'skipped'
      ? checkpoint.status
      : 'active';
  if (checkpoint.step === 'complete') {
    return { version: TOUR_VERSION, step: 'complete', status: status === 'skipped' ? 'skipped' : 'complete' };
  }
  return { version: TOUR_VERSION, step: checkpoint.step, status };
}

/**
 * Pure deterministic tutorial state machine.
 * Advances strictly on real completion events (no timers, no fake "Next").
 * A reader who declines cloud processing can finish locally via `'bookmarked'`.
 */
export function advanceTour(checkpoint: TourCheckpoint, event: TourEvent): TourCheckpoint {
  const current = normalizeCheckpoint(checkpoint);

  if (event === 'replay') {
    return { version: TOUR_VERSION, step: 'import', status: 'active' };
  }

  if (event === 'skip') {
    if (current.status === 'complete') return current;
    return { ...current, status: 'skipped' };
  }

  if (event === 'back') {
    if (current.status === 'complete') {
      return { version: TOUR_VERSION, step: 'quiz', status: 'active' };
    }
    const idx = TOUR_STEPS.indexOf(current.step as Exclude<TourStepId, 'complete'>);
    if (idx <= 0) {
      return { version: TOUR_VERSION, step: 'import', status: 'active' };
    }
    return { version: TOUR_VERSION, step: TOUR_STEPS[idx - 1], status: 'active' };
  }

  // Only real active steps advance on completion events.
  if (current.status !== 'active') {
    return current;
  }

  // Local-only finish: declining cloud processing still completes cleanly once bookmarked.
  if (
    event === 'bookmarked' &&
    (current.step === 'select' ||
      current.step === 'preview' ||
      current.step === 'source' ||
      current.step === 'quiz')
  ) {
    return { version: TOUR_VERSION, step: 'complete', status: 'complete' };
  }

  switch (current.step) {
    case 'import':
      return event === 'imported'
        ? { version: TOUR_VERSION, step: 'select', status: 'active' }
        : current;
    case 'select':
      return event === 'selected'
        ? { version: TOUR_VERSION, step: 'preview', status: 'active' }
        : current;
    case 'preview':
      return event === 'previewed'
        ? { version: TOUR_VERSION, step: 'source', status: 'active' }
        : current;
    case 'source':
      return event === 'sourceShown'
        ? { version: TOUR_VERSION, step: 'quiz', status: 'active' }
        : current;
    case 'quiz':
      return event === 'answered'
        ? { version: TOUR_VERSION, step: 'complete', status: 'complete' }
        : current;
    default:
      return current;
  }
}

export function stepIndex(step: string): number {
  const idx = TOUR_STEPS.indexOf(step as Exclude<TourStepId, 'complete'>);
  return idx >= 0 ? idx + 1 : TOUR_STEPS.length;
}
