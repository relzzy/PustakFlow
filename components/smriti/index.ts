export { GuidedSmriti } from './guided-smriti';
export {
  SMRITI_ACTIONS,
  SMRITI_LANGUAGE_LABELS,
  type GuidedSmritiProps,
  type SmritiAction,
  type SmritiCitation,
  type SmritiCorrection,
  type SmritiLanguage,
  type SmritiResult,
  type SmritiReviewState,
  type SmritiScope,
} from '@/lib/smriti-view/types';
export {
  MIN_UNAMBIGUOUS_EXCERPT_CHARS,
  canSaveReview,
  isResultFresh,
  needsExpansionPreview,
  selectDisplayResult,
  validCitations,
} from '@/lib/smriti-view/guards';
