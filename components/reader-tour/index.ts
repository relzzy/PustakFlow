export { ReaderTour, type ReaderTourProps } from './reader-tour';
export {
  TOUR_VERSION,
  TOUR_STEPS,
  INITIAL_TOUR_CHECKPOINT,
  advanceTour,
  normalizeCheckpoint,
  stepIndex,
  type TourCheckpoint,
  type TourEvent,
  type TourLanguage,
  type TourStatus,
  type TourStepId,
} from '@/lib/reader-tour/steps';
export {
  TOUR_COPY,
  getTourCopy,
  type TourLocaleCopy,
  type TourStepCopy,
} from '@/lib/reader-tour/copy';
export {
  TOUR_HOST_ANCHORS,
  LOCAL_FINISH_ANCHOR,
  type TourHostAnchor,
} from '@/lib/reader-tour/anchors';
