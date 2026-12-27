import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTrackKey,
  classifyTrackAudience,
  matchRoomsForTracks,
  resolveTrackRoomDescriptor,
} from '../lib/rooms-transport';

test('classifyTrackAudience routes minor/school tracks to isolated school_cohort', () => {
  const cbse10 = {
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_10', 'subject_science'],
  };
  assert.equal(classifyTrackAudience(cbse10), 'school_cohort');
  const desc = resolveTrackRoomDescriptor(cbse10);
  assert.equal(desc.requiresSchoolCohortGate, true);
  assert.equal(desc.eligibleForAdultRooms, false);
  assert.match(desc.trackKey, /^student:student_school:board_cbse:class_10/);
});

test('matchRoomsForTracks prioritizes exact track matches and never pools school cohorts into adult rooms', () => {
  const adultTrack = {
    role: 'working_professional',
    steps: ['prof_engineering', 'prof_software'],
  };
  const schoolTrack = {
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_10'],
  };
  const adultKey = buildTrackKey(adultTrack);
  const schoolKey = buildTrackKey(schoolTrack);

  const rooms = [
    {
      roomId: 'r-other',
      title: 'General Reading Circle',
      eligible: true,
      accessState: 'available' as const,
      audience: 'adult_room' as const,
      trackKey: 'independent_reader',
    },
    {
      roomId: 'r-exact',
      title: 'Software Engineering Study Group',
      eligible: true,
      accessState: 'available' as const,
      audience: 'adult_room' as const,
      trackKey: adultKey,
    },
    {
      roomId: 'r-school',
      title: 'CBSE Class 10 Cohort',
      eligible: true,
      accessState: 'available' as const,
      audience: 'school_cohort' as const,
      trackKey: schoolKey,
    },
    {
      roomId: 'r-ineligible',
      title: 'Locked Track',
      eligible: false,
      accessState: 'inaccessible' as const,
      audience: 'adult_room' as const,
      trackKey: adultKey,
    },
  ];

  const result = matchRoomsForTracks({
    rooms,
    paths: [adultTrack, schoolTrack],
  });

  // School cohort track is surfaced separately and its room NEVER enters adult matches.
  assert.equal(result.schoolCohortTracks.length, 1);
  assert.equal(result.matched.some((r) => r.roomId === 'r-school'), false);
  assert.equal(result.matched.some((r) => r.roomId === 'r-ineligible'), false);
  assert.equal(result.matched[0]?.roomId, 'r-exact');
  assert.equal(result.matched[0]?.exactTrackMatch, true);
});
