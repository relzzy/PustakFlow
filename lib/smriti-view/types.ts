export type SmritiAction = 'explain' | 'diagram' | 'quiz' | 'translate' | 'listen';

export type SmritiLanguage =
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

export type SmritiScope = {
  docId: string;
  label: string;
  excerpt: string;
  revision: string;
  page?: number;
  start?: number;
  end?: number;
  ambiguous?: boolean;
  tooShort?: boolean;
};

export type SmritiCitation = {
  blockId: string;
  quote: string;
  start: number;
  end: number;
  page?: number;
};

export type SmritiCorrection = {
  missedPrompt: string;
  simpleExplanation: string;
  analogy: string;
  takeaway: string;
};

export type SmritiResult = {
  id: string;
  docId: string;
  revision: string;
  action: SmritiAction;
  language: SmritiLanguage;
  title: string;
  summary: string;
  listSteps?: string[];
  citations: SmritiCitation[];
  insufficientEvidence?: boolean;
  correction?: SmritiCorrection;
};

export type SmritiReviewState = 'idle' | 'saving' | 'saved' | 'error';

export type GuidedSmritiProps = {
  scope: SmritiScope | null;
  language: SmritiLanguage;
  result: SmritiResult | null;
  lastSuccessfulResult?: SmritiResult | null;
  pending?: boolean;
  error?: string | null;
  reviewState?: SmritiReviewState;
  reviewError?: string | null;
  cloudDeclined?: boolean;
  onAction: (action: SmritiAction, scope: SmritiScope) => void;
  onShowSource: (citation: SmritiCitation) => void;
  onRetry: () => void;
  onSaveReview: (scope: SmritiScope, result: SmritiResult) => void;
  onCancel?: () => void;
  onRequestExpandedPreview?: (scope: SmritiScope) => void;
  onDeclineCloud?: () => void;
};

export const SMRITI_ACTIONS: ReadonlyArray<{ id: SmritiAction; label: string }> = [
  { id: 'explain', label: 'Explain' },
  { id: 'diagram', label: 'Diagram' },
  { id: 'quiz', label: 'Quiz' },
  { id: 'translate', label: 'Translate' },
  { id: 'listen', label: 'Listen' },
];

export const SMRITI_LANGUAGE_LABELS: Record<SmritiLanguage, string> = {
  en: 'English',
  hi: 'हिन्दी',
  bn: 'বাংলা',
  ta: 'தமிழ்',
  te: 'తెలుగు',
  kn: 'ಕನ್ನಡ',
  ml: 'മലയാളം',
  mr: 'मराठी',
  gu: 'ગુજરાતી',
  pa: 'ਪੰਜਾਬੀ',
  od: 'ଓଡ଼ିଆ',
};
