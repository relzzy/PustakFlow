export type ReviewResult = 'correct' | 'incorrect';
export type ReviewAttemptKind = 'immediate' | 'delayed';
export type ReviewStage = 0 | 1 | 2 | 3;

export type ReviewEvidence = {
  blockId: string;
  quote: string;
  start: number;
  end: number;
};

export type ReviewQuestionInput = {
  questionId: string;
  prompt: string;
  answer: string;
  evidence: ReviewEvidence;
  documentId: string;
  page: number;
  revision: string;
};

export type ReviewAttempt = {
  id: string;
  at: number;
  result: ReviewResult;
  kind: ReviewAttemptKind;
};

export type ReviewCard = {
  id: string;
  questionId: string;
  prompt: string;
  answer: string;
  evidence: ReviewEvidence;
  documentId: string;
  page: number;
  revision: string;
  /** UTC epoch milliseconds. Fixed 24-hour intervals keep due dates stable across timezone changes. */
  dueAt: number;
  createdAt: number;
  updatedAt: number;
  /** Last unaided delayed result. Immediate retries do not change this field. */
  lastResult: ReviewResult | null;
  attemptIds: string[];
  attempts: ReviewAttempt[];
  stage: ReviewStage;
  lapses: number;
  immediateRetries: number;
  delayedAttempts: number;
  correctDelayed: number;
};

export type RecallStats = {
  totalCards: number;
  dueCards: number;
  newCards: number;
  reviewedCards: number;
  lapsedCards: number;
  /** Total delayed attempts; use this as the denominator for delayed recall counts. */
  delayedAttempts: number;
  delayedCorrect: number;
  /** Cards whose first unaided delayed attempt was correct. */
  firstDelayedCorrect: number;
  immediateRetries: number;
  immediateCorrect: number;
};

export type ReviewStorage = {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
};

export type ReviewStoreOptions = {
  namespace: string;
  memoryOnly?: boolean;
  clock?: () => number;
  storage?: ReviewStorage;
};

export type SaveReviewOptions = {
  now?: number;
};

export type GradeReviewOptions = {
  at?: number;
  attemptId?: string;
  mode?: ReviewAttemptKind;
};

export type InvalidateFilter = {
  documentId: string;
  page?: number;
  /** When provided, only cards from older revisions are invalidated. */
  revision?: string;
};

/**
 * Clock rules:
 * - All timestamps are UTC epoch milliseconds from the injected clock.
 * - New cards are due after 1 fixed 24-hour day.
 * - Delayed successes advance 1 → 3 → 7 → 7 days; a miss returns to 1 day.
 * - Grading before dueAt is an immediate retry and does not change the schedule.
 * - Grading at or after dueAt is the unaided delayed answer.
 */
export type ReviewStore = {
  readonly namespace: string;
  readonly memoryOnly: boolean;
  save(input: ReviewQuestionInput, options?: SaveReviewOptions): Promise<ReviewCard>;
  get(cardId: string): Promise<ReviewCard | undefined>;
  listAll(): Promise<ReviewCard[]>;
  listDue(now?: number): Promise<ReviewCard[]>;
  grade(cardId: string, result: ReviewResult, options?: GradeReviewOptions): Promise<ReviewCard>;
  invalidate(filter: InvalidateFilter): Promise<number>;
  remove(cardId: string): Promise<boolean>;
  clear(): Promise<void>;
  stats(now?: number): Promise<RecallStats>;
};
