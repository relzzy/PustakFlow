import type {
  SmritiErrorCode,
  SmritiErrorPayload,
  SmritiLevel,
  SmritiTurn,
  SmritiTurnRole,
  SmritiVerifiedCitation,
} from '@/lib/smriti-contract/index';
import type { SmritiCitation, SmritiLanguage, SmritiScope } from './types';

export type SmritiCapabilities = {
  /** Enables sending session-only follow-up questions to the host. */
  followUp: boolean;
  /** Enables explicit microphone start/stop capture for transcript review. */
  voiceInput: boolean;
  /** Enables voice playback for assistant replies. */
  voicePlayback: boolean;
  /** Enables bilingual term display derived from verified results. */
  bilingualTerms: boolean;
  /** Enables opt-in side-by-side comparison of two selected passages. */
  comparison: boolean;
};

export const DEFAULT_SMRITI_CAPABILITIES: Readonly<SmritiCapabilities> = {
  followUp: false,
  voiceInput: false,
  voicePlayback: false,
  bilingualTerms: false,
  comparison: false,
};

export const SMRITI_LEVEL_OPTIONS: ReadonlyArray<{ id: SmritiLevel; labelKey: 'levelSimple' | 'levelStandard' | 'levelDeep' }> = [
  { id: 'simple', labelKey: 'levelSimple' },
  { id: 'standard', labelKey: 'levelStandard' },
  { id: 'deep', labelKey: 'levelDeep' },
];

export type SmritiConversationSourceRole = 'primary' | 'secondary';

export type SmritiConversationTurn = {
  id: string;
  role: SmritiTurnRole;
  text: string;
  language: SmritiLanguage;
  /** Revision and docId stamped when the turn was produced for stale checks. */
  docId: string;
  revision: string;
  status?: 'grounded' | 'insufficient_evidence';
  reason?: string;
  suggestions?: readonly string[];
  citations?: readonly SmritiVerifiedCitation[];
  /** Optional legacy/view citation links when mapped from GuidedSmriti. */
  sourceCitations?: readonly SmritiCitation[];
};

export type SmritiVoiceInputStatus =
  | 'idle'
  | 'requesting'
  | 'recording'
  | 'transcribing'
  | 'review'
  | 'denied'
  | 'error';

export type SmritiVoiceInputState = {
  status: SmritiVoiceInputStatus;
  transcript?: string;
  errorMessage?: string;
  language?: SmritiLanguage;
};

export type SmritiVoicePlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

export type SmritiVoicePlaybackState = {
  status: SmritiVoicePlaybackStatus;
  activeTurnId?: string;
  errorMessage?: string;
};

export type SmritiBilingualTerm = {
  id: string;
  englishTerm: string;
  localizedTerm: string;
  language: SmritiLanguage;
  note?: string;
  citation?: SmritiCitation;
};

export type SmritiComparisonPassageSlot = {
  slot: SmritiConversationSourceRole;
  scope: SmritiScope;
};

export type SmritiComparisonPreview = {
  primary: SmritiScope;
  secondary: SmritiScope;
  confirmed: boolean;
  pending?: boolean;
  error?: SmritiErrorPayload | null;
  summary?: string;
  insufficientEvidence?: boolean;
  primaryCitations?: readonly SmritiCitation[];
  secondaryCitations?: readonly SmritiCitation[];
  /** Snapshot of the scopes used to generate the latest summary (for stale detection). */
  resultPrimary?: SmritiScope;
  resultSecondary?: SmritiScope;
};

export type SmritiConversationSubmitPayload = {
  question: string;
  activeScope: SmritiScope;
  includedTurns: SmritiTurn[];
  includedTurnIds: string[];
  explanationLanguage: SmritiLanguage;
  level: SmritiLevel;
};

export type SmritiConversationComparePayload = {
  primary: SmritiScope;
  secondary: SmritiScope;
  explanationLanguage: SmritiLanguage;
  level: SmritiLevel;
};

export type SmritiConversationError = Pick<SmritiErrorPayload, 'code' | 'message'> & {
  retryable?: boolean;
};

export type SmritiConversationProps = {
  /** Interface language for panel labels, controls, and announcements. */
  uiLanguage: SmritiLanguage;
  /** Explanation language requested for answers, terms, and voice. */
  explanationLanguage: SmritiLanguage;
  /** Reading depth requested for follow-up explanations. */
  level?: SmritiLevel;
  /** Optional capability flags; omitted capabilities default to disabled. */
  capabilities?: Partial<SmritiCapabilities>;
  /** Currently selected passage from the reader awaiting confirmation (never auto-sent). */
  candidateScope?: SmritiScope | null;
  /** Explicitly confirmed passage context currently active in this session. */
  activeScope: SmritiScope | null;
  /** Session-only conversation turns owned and cleared by the host on account/doc reset. */
  turns: readonly SmritiConversationTurn[];
  /** IDs of prior turns explicitly checked by the reader to include in the next request. */
  selectedTurnIds: readonly string[];
  /** Controlled draft question text. */
  draftQuestion: string;
  /** True while a follow-up request is in flight. */
  pending?: boolean;
  /** Structured CHE-26 error for the most recent follow-up attempt. */
  error?: SmritiConversationError | null;
  /** Set true when the reader has opted out of cloud AI for this session. */
  cloudDeclined?: boolean;
  /** Controlled microphone capture and transcript-review state. */
  voiceInput?: SmritiVoiceInputState;
  /** Controlled audio playback state for assistant turns. */
  voicePlayback?: SmritiVoicePlaybackState;
  /** Verified bilingual key terms for the active scope. */
  bilingualTerms?: readonly SmritiBilingualTerm[];
  /** Controlled opt-in two-passage comparison state. */
  comparison?: SmritiComparisonPreview | null;
  /** Optional screen-reader status announcement from the host (e.g. session reset). */
  announcement?: string | null;
  /** Emitted when the reader explicitly changes explanation language. */
  onExplanationLanguageChange?: (language: SmritiLanguage) => void;
  /** Emitted when the reader explicitly changes interface language. */
  onUiLanguageChange?: (language: SmritiLanguage) => void;
  /** Emitted when the reader changes explanation level. */
  onLevelChange?: (level: SmritiLevel) => void;
  /** Emitted when the reader confirms adding the candidate passage to context. */
  onConfirmContext?: (scope: SmritiScope) => void;
  /** Emitted when the reader cancels/dismisses the candidate passage preview. */
  onDismissCandidate?: () => void;
  /** Emitted when the reader removes the active passage context chip. */
  onClearContext?: () => void;
  /** Emitted when the reader toggles whether a prior turn is included. */
  onToggleTurn?: (turnId: string) => void;
  /** Emitted when the reader edits the question composer. */
  onDraftChange: (value: string) => void;
  /** Emitted when the reader explicitly submits a follow-up question. */
  onSubmit: (payload: SmritiConversationSubmitPayload) => void;
  /** Emitted when the reader cancels an in-flight request. */
  onCancel?: () => void;
  /** Emitted when the reader retries a retryable failed request. */
  onRetry?: () => void;
  /** Emitted when the reader requests a fresh session clear (host owns state reset). */
  onResetSession?: () => void;
  /** Emitted when the reader clicks Show source on a citation or term. */
  onShowSource: (citation: SmritiCitation, role?: SmritiConversationSourceRole) => void;
  /** Emitted when the reader clicks Start microphone. */
  onVoiceStart?: (language: SmritiLanguage) => void;
  /** Emitted when the reader clicks Stop microphone. */
  onVoiceStop?: () => void;
  /** Emitted when the reader edits the reviewed transcript before using it. */
  onTranscriptChange?: (transcript: string) => void;
  /** Emitted when the reader accepts the reviewed transcript into the draft composer. */
  onUseTranscript?: (transcript: string) => void;
  /** Emitted when the reader discards the reviewed transcript. */
  onDiscardTranscript?: () => void;
  /** Emitted when the reader starts voice playback for a turn. */
  onPlayTurn?: (turnId: string, text: string, language: SmritiLanguage) => void;
  /** Emitted when the reader pauses voice playback. */
  onPausePlayback?: () => void;
  /** Emitted when the reader stops voice playback. */
  onStopPlayback?: () => void;
  /** Emitted when the reader confirms a fresh preview for two-passage comparison. */
  onConfirmComparisonPreview?: (primary: SmritiScope, secondary: SmritiScope) => void;
  /** Emitted when the reader explicitly runs the two-passage comparison. */
  onCompare?: (payload: SmritiConversationComparePayload) => void;
  /** Emitted when the reader clears or opts out of comparison. */
  onClearComparison?: () => void;
  /** Emitted when the reader chooses to keep reading locally without cloud AI. */
  onDeclineCloud?: () => void;
};

export type SmritiErrorCopyMap = Record<SmritiErrorCode, string>;
