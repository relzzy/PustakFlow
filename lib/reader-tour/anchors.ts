import type { TourEvent, TourStepId } from './steps';

export type TourHostAnchor = {
  step: Exclude<TourStepId, 'complete'>;
  event: TourEvent;
  hostFile: string;
  anchorSelector: string;
  triggerDescription: string;
};

/**
 * Integration contract mapping each tutorial step to the live PR #12 reader
 * components. Owned by CHE-18 during final wiring; no reader edits in CHE-14.
 */
export const TOUR_HOST_ANCHORS: readonly TourHostAnchor[] = [
  {
    step: 'import',
    event: 'imported',
    hostFile: 'components/add-document.tsx',
    anchorSelector: '[data-tour-anchor="add-document"]',
    triggerDescription: 'Emit when a real document is imported or pasted and opens in the reader.',
  },
  {
    step: 'select',
    event: 'selected',
    hostFile: 'components/reader-toolbar.tsx & components/paragraph-picker.tsx',
    anchorSelector: '[data-tour-anchor="reader-study"]',
    triggerDescription: 'Emit when capture(source) returns a valid Passage or ParagraphPicker confirms blocks.',
  },
  {
    step: 'preview',
    event: 'previewed',
    hostFile: 'components/lesson/lesson-panel.tsx',
    anchorSelector: '[data-tour-anchor="lesson-preview"]',
    triggerDescription: 'Emit when the user opens Visual lesson preview (or explicitly confirms the excerpt).',
  },
  {
    step: 'source',
    event: 'sourceShown',
    hostFile: 'components/show-source.tsx & components/study.tsx',
    anchorSelector: '[data-tour-anchor="show-source"]',
    triggerDescription: 'Emit when Show source jumps back to the verified citation line in the reader.',
  },
  {
    step: 'quiz',
    event: 'answered',
    hostFile: 'components/quiz/quiz-panel.tsx',
    anchorSelector: '[data-tour-anchor="study-quiz"]',
    triggerDescription: 'Emit when the reader submits a real answer to one quiz question.',
  },
] as const;

export const LOCAL_FINISH_ANCHOR = {
  event: 'bookmarked' as const,
  hostFile: 'components/reader-toolbar.tsx (Ribbon)',
  anchorSelector: '[data-tour-anchor="reader-bookmark"]',
  triggerDescription: 'Emit when the reader places a bookmark — finishes the tour locally if cloud AI is declined.',
};
