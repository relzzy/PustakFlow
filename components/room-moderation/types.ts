import type {
  ModerationAccessState,
  ModerationActionIntent,
  ModerationActionType,
  ModerationAuditEntry,
  ModerationBusyState,
  ModerationCapabilities,
  ModerationCase,
  ModerationCaseStatus,
  ModerationLocale,
  ModerationReasonCode,
  ModerationSeverity,
  ReporterFeedbackTemplate,
  ReporterFeedbackTemplateId,
  CoverageChecklistItem,
  DurationPreset,
  FormattedCaseMeta,
  ModerationQueueFilters,
} from '@/lib/room-moderation';

export type {
  ModerationAccessState,
  ModerationActionIntent,
  ModerationActionType,
  ModerationAuditEntry,
  ModerationBusyState,
  ModerationCapabilities,
  ModerationCase,
  ModerationCaseStatus,
  ModerationLocale,
  ModerationReasonCode,
  ModerationSeverity,
  ReporterFeedbackTemplate,
  ReporterFeedbackTemplateId,
  CoverageChecklistItem,
  DurationPreset,
  FormattedCaseMeta,
  ModerationQueueFilters,
};

export type ModerationProps = {
  /** Changes when the signed-in moderator account changes; resets all drafts, confirmations, and revealed excerpts. */
  scopeKey?: string;
  /** Server-derived access state for the moderation workspace. */
  access: ModerationAccessState;
  /** Explicit server-supplied capabilities (fail-closed; omitted/false disables the capability). */
  capabilities?: Partial<ModerationCapabilities>;
  /** Moderation queue items authorized for this session. */
  cases: readonly ModerationCase[];
  /** Currently selected case ID. */
  selectedCaseId?: string;
  /** Case IDs whose server version is known to be stale and must be refreshed before mutation. */
  staleCaseIds?: readonly string[];
  /** In-flight flags keyed per case and action to prevent duplicate submissions. */
  busy?: ModerationBusyState;
  /** Optional accessible status announcement supplied by the controller. */
  statusMessage?: string;
  /** Optional accessible error message supplied by the controller. */
  errorMessage?: string;
  /** Preferred label locale for multilingual reason codes. */
  locale?: ModerationLocale;
  /** Optional explicit clock timestamp (ISO-8601 UTC or epoch ms). */
  now?: string | number;
  /** Optional deterministic clientActionId factory. */
  createClientActionId?: () => string;
  onSelectCase: (caseId: string) => void;
  onAction: (intent: ModerationActionIntent) => void;
  onRefreshCase?: (caseId: string) => void;
  onRefreshQueue?: () => void;
};
