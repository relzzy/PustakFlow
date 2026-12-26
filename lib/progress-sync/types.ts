export const PROGRESS_SCHEMA_VERSION = 1 as const;

export const PROGRESS_ALLOWLIST = [
  'schemaVersion',
  'eventId',
  'deviceId',
  'accountId',
  'documentRef',
  'kind',
  'position',
  'dueAt',
  'updatedAt',
  'deleted',
  'relinkOf',
  'approvedFields',
] as const;

export const PROGRESS_FORBIDDEN_FIELDS = [
  'title',
  'bookTitle',
  'documentTitle',
  'content',
  'text',
  'excerpt',
  'filename',
  'fileName',
  'fileHash',
  'hash',
  'audio',
  'audioUrl',
  'transcript',
  'transcriptText',
  'answer',
  'answers',
  'concept',
  'conceptLabel',
  'conceptLabels',
  'prompt',
  'notes',
  'path',
  'url',
  'email',
  'name',
] as const;

export const PROGRESS_MIGRATION_RULES = [
  'v1 is the initial allowlisted schema; unknown schemaVersion values are rejected.',
  'Add new fields only by bumping schemaVersion and extending PROGRESS_ALLOWLIST; never add titles, content, filenames, hashes, audio, transcripts, answers or concept labels.',
  'Server adapters must scope every event by accountId and reject cross-account batches.',
  'Device adapters must keep stable eventId values across retries and retain tombstones permanently.',
  'Relinking is explicit only: never infer a link from filenames, hashes or titles.',
] as const;

export type ProgressField = 'position' | 'dueAt';
export type ProgressEventKind = 'progress' | 'tombstone' | 'relink';

export type ProgressPosition = {
  page?: number;
  offset?: number;
  mode?: 'Original' | 'Reading';
  zoom?: number;
};

export type ProgressEvent = {
  schemaVersion: 1;
  eventId: string;
  deviceId: string;
  accountId: string;
  documentRef: string;
  kind: ProgressEventKind;
  position?: ProgressPosition;
  dueAt?: number | null;
  updatedAt: number;
  deleted?: boolean;
  relinkOf?: string;
  approvedFields: ProgressField[];
};

export type ProgressValidationResult =
  | { ok: true; events: ProgressEvent[] }
  | { ok: false; errors: string[] };

export type ProgressState = {
  documentRef: string;
  position?: ProgressPosition;
  dueAt?: number | null;
  updatedAt: number;
  deleted: boolean;
  lastEventId: string;
  relinkedTo?: string;
};

export type ProgressConflict = {
  documentRef: string;
  eventIds: string[];
  reason: 'duplicate_event_id_mismatch' | 'same_timestamp_conflict';
};

export type ProgressRejection = {
  eventId?: string;
  reason: string;
};

export type ProgressIgnored = {
  eventId: string;
  reason: 'tombstoned' | 'stale_event';
};

export type MergeOptions = {
  accountId: string;
  syncEnabled?: boolean;
};

export type MergeResult = {
  events: ProgressEvent[];
  state: Record<string, ProgressState>;
  forwarded: ProgressEvent[];
  duplicates: string[];
  conflicts: ProgressConflict[];
  rejected: ProgressRejection[];
  ignored: ProgressIgnored[];
  tombstones: string[];
};

export type RelinkInput = {
  availableRefs: string[];
  explicitLinks?: Record<string, string>;
};

export type RelinkRejection = {
  from: string;
  to: string;
  reason: 'self_link' | 'source_not_missing' | 'target_not_available' | 'target_missing';
};

export type RelinkPlan = {
  missingRefs: string[];
  acceptedLinks: Record<string, string>;
  rejectedLinks: RelinkRejection[];
  unresolvedRefs: string[];
  events: ProgressEvent[];
  invalidEvents: Array<{ index: number; errors: string[] }>;
};
