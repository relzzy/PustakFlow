import type { LearningPath } from '../learning-paths';

export type RoomAccessState =
  | 'available'
  | 'joined'
  | 'invite-required'
  | 'revoked'
  | 'banned'
  | 'inaccessible';

export type RoomThreadSummary = {
  threadId: string;
  title: string;
  subject?: string;
  chapter?: string;
  language?: string;
  semester?: number;
  stream?: string;
  examYear?: number;
  aliases?: readonly string[];
};

export type EligibleRoomSummary = {
  roomId: string;
  title: string;
  subject?: string;
  topicSummary?: string;
  eligibilityLabel?: string;
  eligible: boolean;
  joined?: boolean;
  accessState?: RoomAccessState;
  inviteRequired?: boolean;
  language?: string;
  languages?: readonly string[];
  semester?: number;
  stream?: string;
  examYear?: number;
  board?: string;
  state?: string;
  classLevel?: string;
  exam?: string;
  aliases?: readonly string[];
  threads?: readonly RoomThreadSummary[];
  memberCount?: number;
  activity?: 'active' | 'quiet';
};

export type RoomFilters = {
  query?: string;
  language?: string;
  semester?: number | string;
  stream?: string;
  examYear?: number | string;
};

export type RankRoomsInput = {
  rooms: readonly EligibleRoomSummary[];
  paths: readonly LearningPath[];
  filters?: RoomFilters;
};

export type MatchReasonKind = 'path' | 'subject' | 'thread' | 'filter' | 'query' | 'role';

export type MatchReason = {
  kind: MatchReasonKind;
  label: string;
  score: number;
  pathIndex?: number;
  threadId?: string;
};

export type RankedThread = {
  thread: RoomThreadSummary;
  score: number;
  reasons: MatchReason[];
};

export type RankedRoom = {
  room: EligibleRoomSummary;
  score: number;
  reasons: MatchReason[];
  matchedPathIndexes: number[];
  matchedThreads: RankedThread[];
  quiet: boolean;
  interestRecommended: boolean;
};

export type InterestIntent = {
  topicKey: string;
  label: string;
  pathIndex: number;
  reason: string;
};

export type ExcludedRoom = {
  roomId: string;
  reason:
    | 'not_eligible'
    | 'revoked'
    | 'banned'
    | 'inaccessible'
    | 'filter_mismatch'
    | 'query_mismatch';
};

export type RoomRanking = {
  matches: RankedRoom[];
  alternatives: RankedRoom[];
  excluded: ExcludedRoom[];
  interest: InterestIntent[];
};
