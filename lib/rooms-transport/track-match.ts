import {
  canonicalizePath,
  describePath,
  pathFlags,
  type LearningPath,
} from '@/lib/learning-paths';
import { rankRooms, type EligibleRoomSummary } from '@/lib/room-directory';

export type TrackAudience = 'adult_room' | 'school_cohort';

export type TrackRoomDescriptor = {
  trackKey: string;
  label: string;
  audience: TrackAudience;
  eligibleForAdultRooms: boolean;
  requiresSchoolCohortGate: boolean;
  role: string;
  steps: string[];
};

/**
 * Produces a deterministic, canonical track key from a user's learning path.
 * Never embeds free-text user names, emails, or document data.
 */
export function buildTrackKey(path: LearningPath): string {
  const canonical = canonicalizePath(path);
  const role = canonical.role.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  const steps = canonical.steps
    .map((s) => s.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_'))
    .filter(Boolean);
  return [role, ...steps].join(':').slice(0, 160);
}

const SCHOOL_COHORT_STEP_RE = /^(student_school|board_|class_\d+|school_)/i;

/**
 * Classifies a learning path strictly into adult room vs isolated school cohort.
 * Minor/school tracks (e.g. CBSE Class 10, ICSE 9, State K-12, parent_guardian)
 * NEVER pool into verified-adult rooms even if an individual catalog node omits `gated`.
 */
export function classifyTrackAudience(path: LearningPath): TrackAudience {
  const canonical = canonicalizePath(path);
  const flags = pathFlags(canonical);
  if (flags.gated || flags.familyGuided) return 'school_cohort';
  if (canonical.role === 'parent_guardian') return 'school_cohort';
  if (canonical.steps.some((step) => SCHOOL_COHORT_STEP_RE.test(step))) {
    return 'school_cohort';
  }
  return 'adult_room';
}

export function resolveTrackRoomDescriptor(path: LearningPath): TrackRoomDescriptor {
  const canonical = canonicalizePath(path);
  const audience = classifyTrackAudience(canonical);
  return {
    trackKey: buildTrackKey(canonical),
    label: describePath(canonical) || canonical.role,
    audience,
    eligibleForAdultRooms: audience === 'adult_room',
    requiresSchoolCohortGate: audience === 'school_cohort',
    role: canonical.role,
    steps: [...canonical.steps],
  };
}

export type TrackMatchedRoom<
  T extends EligibleRoomSummary = EligibleRoomSummary,
> = T & {
  trackKey?: string | null;
  audience?: TrackAudience;
  exactTrackMatch: boolean;
  matchReason?: string;
};

/**
 * Matches eligible rooms against a user's saved learning paths.
 * Strictly respects audience isolation: `school_cohort` tracks never match `adult_room`s.
 */
export function matchRoomsForTracks<
  T extends EligibleRoomSummary & {
    trackKey?: string | null;
    audience?: TrackAudience;
  },
>(args: {
  rooms: readonly T[];
  paths: readonly LearningPath[];
}): {
  descriptors: TrackRoomDescriptor[];
  matched: TrackMatchedRoom<T>[];
  schoolCohortTracks: TrackRoomDescriptor[];
} {
  const descriptors = args.paths
    .filter((p) => p.role.trim().length > 0)
    .map(resolveTrackRoomDescriptor);

  const adultDescriptors = descriptors.filter((d) => d.audience === 'adult_room');
  const schoolCohortTracks = descriptors.filter((d) => d.audience === 'school_cohort');
  const adultKeys = new Set(adultDescriptors.map((d) => d.trackKey));

  const adultRooms = args.rooms.filter((r) => (r.audience ?? 'adult_room') === 'adult_room');
  const exactMap = new Map<string, string>();
  for (const room of adultRooms) {
    if (room.trackKey && adultKeys.has(room.trackKey)) {
      const desc = adultDescriptors.find((d) => d.trackKey === room.trackKey);
      exactMap.set(room.roomId, desc?.label ?? room.title);
    }
  }

  const ranked = rankRooms({
    rooms: adultRooms,
    paths: adultDescriptors.map(({ role, steps }) => ({ role, steps })),
  });

  const rankedIds = new Set(ranked.matches.map((m) => m.room.roomId));
  const matched: TrackMatchedRoom<T>[] = [];

  for (const room of adultRooms) {
    if (!room.eligible && !room.joined) continue;
    if (exactMap.has(room.roomId)) {
      matched.push({
        ...room,
        exactTrackMatch: true,
        matchReason: `Matches your track: ${exactMap.get(room.roomId)}`,
      });
    } else if (rankedIds.has(room.roomId)) {
      const entry = ranked.matches.find((m) => m.room.roomId === room.roomId);
      matched.push({
        ...room,
        exactTrackMatch: false,
        matchReason: entry?.reasons[0]?.label,
      });
    }
  }

  matched.sort((a, b) => {
    if (a.exactTrackMatch !== b.exactTrackMatch) return a.exactTrackMatch ? -1 : 1;
    if (Boolean(a.joined) !== Boolean(b.joined)) return a.joined ? -1 : 1;
    return a.title.localeCompare(b.title);
  });

  return { descriptors, matched, schoolCohortTracks };
}
