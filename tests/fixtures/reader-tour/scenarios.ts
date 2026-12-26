import type { TourEvent } from '../../../lib/reader-tour/steps';

export const FULL_COMPLETION_EVENTS: TourEvent[] = [
  'imported',
  'selected',
  'previewed',
  'sourceShown',
  'answered',
];

export const DECLINED_CLOUD_EVENTS: TourEvent[] = [
  'imported',
  'selected',
  'bookmarked',
];
