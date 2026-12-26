import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankRooms, type EligibleRoomSummary } from '../lib/room-directory/index';
import type { LearningPath } from '../lib/learning-paths/index';

function room(overrides: Partial<EligibleRoomSummary> & { roomId: string; title: string }): EligibleRoomSummary {
  return {
    eligible: true,
    accessState: 'available',
    ...overrides,
  };
}

const karnatakaScience: LearningPath = {
  role: 'student',
  steps: ['student_school', 'board_state', 'state_karnataka', 'class_10', 'subject_science'],
};
const cbse7: LearningPath = {
  role: 'student',
  steps: ['student_school', 'board_cbse', 'class_7', 'subject_science'],
};
const icse9: LearningPath = {
  role: 'student',
  steps: ['student_school', 'board_cisce', 'class_9', 'subject_science'],
};
const btechCseSem3: LearningPath = {
  role: 'student',
  steps: ['student_college', 'college_ug', 'ug_be_btech', 'branch_cse', 'term_semester_3'],
};
const gateCse: LearningPath = {
  role: 'exam_aspirant',
  steps: ['exam_family_engineering', 'exam_gate', 'paper_computer_science_it', 'year_next_year'],
};

test('ranks Karnataka Class 10 Science and explains room and thread matches', () => {
  const rooms = [
    room({
      roomId: 'room-karnataka-10-science',
      title: 'Karnataka Class 10 Science',
      subject: 'Science',
      state: 'Karnataka',
      classLevel: '10',
      board: 'State',
      language: 'English',
      memberCount: 18,
      activity: 'active',
      threads: [
        {
          threadId: 'thread-electricity',
          title: 'Electricity',
          subject: 'Science',
          chapter: 'Electricity',
        },
      ],
    }),
  ];
  const ranking = rankRooms({ rooms, paths: [karnatakaScience] });
  assert.equal(ranking.matches.length, 1);
  const match = ranking.matches[0];
  assert.equal(match.room.roomId, 'room-karnataka-10-science');
  assert.deepEqual(match.matchedPathIndexes, [0]);
  assert.ok(match.score > 0);
  assert.ok(match.reasons.some((reason) => /Matches saved path/.test(reason.label)));
  assert.ok(match.reasons.some((reason) => /Matches subject: science/i.test(reason.label)));
  assert.ok(match.reasons.some((reason) => /karnataka/i.test(reason.label)));
  assert.ok(match.reasons.some((reason) => /Matches thread: Electricity/.test(reason.label)));
  assert.equal(match.matchedThreads[0].thread.threadId, 'thread-electricity');
  assert.equal(match.quiet, false);
  assert.equal(match.interestRecommended, false);
});

test('ranks CBSE 7, ICSE 9 and BTech CSE semester 3 rooms', () => {
  const rooms = [
    room({
      roomId: 'room-cbse-7',
      title: 'CBSE Class 7 Science',
      board: 'CBSE',
      classLevel: '7',
      subject: 'Science',
      memberCount: 12,
    }),
    room({
      roomId: 'room-icse-9',
      title: 'ICSE Class 9 Science',
      board: 'CISCE',
      classLevel: '9',
      subject: 'Science',
      aliases: ['ICSE'],
      memberCount: 10,
    }),
    room({
      roomId: 'room-btech-cse-3',
      title: 'BTech CSE Semester 3',
      subject: 'Computer Science',
      stream: 'Engineering',
      semester: 3,
      memberCount: 20,
      threads: [
        {
          threadId: 'thread-os',
          title: 'Operating Systems',
          subject: 'Computer Science',
          semester: 3,
        },
      ],
    }),
  ];

  const cbse = rankRooms({ rooms, paths: [cbse7] });
  assert.equal(cbse.matches[0].room.roomId, 'room-cbse-7');

  const icse = rankRooms({ rooms, paths: [icse9] });
  assert.equal(icse.matches[0].room.roomId, 'room-icse-9');

  const btech = rankRooms({ rooms, paths: [btechCseSem3] });
  assert.equal(btech.matches[0].room.roomId, 'room-btech-cse-3');
  assert.ok(btech.matches[0].reasons.some((reason) => /Matches semester 3/.test(reason.label)));
  assert.ok(btech.matches[0].reasons.some((reason) => /Matches thread: Operating Systems/.test(reason.label)));
});

test('ranks a working GATE aspirant and supports exam-year filters', () => {
  const rooms = [
    room({
      roomId: 'room-gate-cse-2027',
      title: 'GATE Computer Science 2027',
      subject: 'Computer Science',
      exam: 'GATE',
      examYear: 2027,
      stream: 'Engineering',
      memberCount: 14,
      threads: [
        {
          threadId: 'thread-algorithms',
          title: 'Algorithms',
          subject: 'Computer Science',
          examYear: 2027,
        },
      ],
    }),
    room({
      roomId: 'room-gate-cse-2028',
      title: 'GATE Computer Science 2028',
      subject: 'Computer Science',
      exam: 'GATE',
      examYear: 2028,
      stream: 'Engineering',
      memberCount: 8,
    }),
  ];

  const ranking = rankRooms({ rooms, paths: [gateCse] });
  assert.equal(ranking.matches.length, 2);
  assert.equal(ranking.matches[0].room.roomId, 'room-gate-cse-2027');
  assert.ok(ranking.matches[0].reasons.some((reason) => /Matches exam: gate/i.test(reason.label)));

  const filtered = rankRooms({
    rooms,
    paths: [gateCse],
    filters: { examYear: 2028 },
  });
  assert.equal(filtered.matches.length, 1);
  assert.equal(filtered.matches[0].room.roomId, 'room-gate-cse-2028');
  assert.ok(filtered.matches[0].reasons.some((reason) => /Exam year: 2028/.test(reason.label)));

  const noYear = rankRooms({
    rooms,
    paths: [gateCse],
    filters: { examYear: 2029 },
  });
  assert.equal(noYear.matches.length, 0);
  assert.ok(noYear.excluded.some((item) => item.reason === 'filter_mismatch'));
});

test('supports language, semester, stream and query filters', () => {
  const rooms = [
    room({
      roomId: 'room-kannada-btech',
      title: 'Kannada Engineering Semester 3',
      subject: 'Computer Science',
      language: 'Kannada',
      languages: ['Kannada', 'English'],
      semester: 3,
      stream: 'Engineering',
      memberCount: 9,
      threads: [
        {
          threadId: 'thread-dbms',
          title: 'Database Management Systems',
          subject: 'Computer Science',
          language: 'Kannada',
          semester: 3,
        },
      ],
    }),
  ];

  const language = rankRooms({
    rooms,
    paths: [btechCseSem3],
    filters: { language: 'ಕನ್ನಡ' },
  });
  assert.equal(language.matches.length, 1);
  assert.ok(language.matches[0].reasons.some((reason) => /Language: ಕನ್ನಡ/.test(reason.label)));

  const wrongLanguage = rankRooms({
    rooms,
    paths: [btechCseSem3],
    filters: { language: 'Hindi' },
  });
  assert.equal(wrongLanguage.matches.length, 0);

  const semester = rankRooms({
    rooms,
    paths: [btechCseSem3],
    filters: { semester: '3rd sem' },
  });
  assert.equal(semester.matches.length, 1);

  const wrongSemester = rankRooms({
    rooms,
    paths: [btechCseSem3],
    filters: { semester: 4 },
  });
  assert.equal(wrongSemester.matches.length, 0);

  const stream = rankRooms({
    rooms,
    paths: [btechCseSem3],
    filters: { stream: 'Engineering' },
  });
  assert.equal(stream.matches.length, 1);

  const wrongStream = rankRooms({
    rooms,
    paths: [btechCseSem3],
    filters: { stream: 'Medical' },
  });
  assert.equal(wrongStream.matches.length, 0);

  const query = rankRooms({
    rooms,
    paths: [btechCseSem3],
    filters: { query: 'database management' },
  });
  assert.equal(query.matches.length, 1);
  assert.ok(query.matches[0].reasons.some((reason) => /Search: database management/.test(reason.label)));

  const wrongQuery = rankRooms({
    rooms,
    paths: [btechCseSem3],
    filters: { query: 'chemistry' },
  });
  assert.equal(wrongQuery.matches.length, 0);
  assert.ok(wrongQuery.excluded.some((item) => item.reason === 'query_mismatch'));
});

test('matches multilingual aliases in room titles and aliases', () => {
  const rooms = [
    room({
      roomId: 'room-kannada-science',
      title: 'ಕರ್ನಾಟಕ SSLC ವಿಜ್ಞಾನ',
      subject: 'ವಿಜ್ಞಾನ',
      state: 'ಕರ್ನಾಟಕ',
      classLevel: '10',
      language: 'ಕನ್ನಡ',
      aliases: ['Karnataka SSLC Science', 'ಕರ್ನಾಟಕ ಎಸ್‌ಎಸ್‌ಎಲ್‌ಸಿ'],
      memberCount: 11,
    }),
  ];
  const ranking = rankRooms({ rooms, paths: [karnatakaScience] });
  assert.equal(ranking.matches.length, 1);
  assert.equal(ranking.matches[0].room.roomId, 'room-kannada-science');
  assert.ok(ranking.matches[0].reasons.some((reason) => /karnataka|ಕರ್ನಾಟಕ/i.test(reason.label)));
});

test('matches multiple saved paths to one room and reports unmatched path interest', () => {
  const rooms = [
    room({
      roomId: 'room-science-hub',
      title: 'School Science Hub',
      subject: 'Science',
      board: 'CBSE',
      classLevel: '7',
      state: 'Karnataka',
      memberCount: 15,
      threads: [
        { threadId: 'thread-7', title: 'Class 7 Science', subject: 'Science' },
        { threadId: 'thread-10', title: 'Class 10 Science', subject: 'Science' },
      ],
    }),
  ];
  const ranking = rankRooms({
    rooms,
    paths: [cbse7, karnatakaScience, btechCseSem3],
  });
  assert.equal(ranking.matches.length, 1);
  assert.deepEqual(ranking.matches[0].matchedPathIndexes, [0, 1]);
  assert.ok(ranking.matches[0].reasons.some((reason) => /CBSE · Class 7/.test(reason.label)));
  assert.ok(ranking.matches[0].reasons.some((reason) => /Karnataka/.test(reason.label)));
  assert.equal(ranking.interest.length, 1);
  assert.equal(ranking.interest[0].pathIndex, 2);
  assert.match(ranking.interest[0].label, /BE \/ B\.Tech/);
});

test('returns safe alternatives and interest intents when no eligible room matches', () => {
  const rooms = [
    room({
      roomId: 'room-other-subject',
      title: 'History Reading Circle',
      subject: 'History',
      memberCount: 7,
    }),
  ];
  const ranking = rankRooms({ rooms, paths: [btechCseSem3] });
  assert.equal(ranking.matches.length, 0);
  assert.equal(ranking.alternatives.length, 1);
  assert.equal(ranking.alternatives[0].room.roomId, 'room-other-subject');
  assert.equal(ranking.interest.length, 1);
  assert.equal(ranking.interest[0].pathIndex, 0);
  assert.match(ranking.interest[0].reason, /No eligible room matches/);

  const empty = rankRooms({ rooms: [], paths: [btechCseSem3] });
  assert.equal(empty.matches.length, 0);
  assert.equal(empty.alternatives.length, 0);
  assert.equal(empty.interest.length, 1);
});

test('revoked, banned, inaccessible and ineligible rooms are never returned', () => {
  const rooms = [
    room({
      roomId: 'room-revoked',
      title: 'Karnataka Class 10 Science',
      subject: 'Science',
      state: 'Karnataka',
      classLevel: '10',
      eligible: true,
      accessState: 'revoked',
    }),
    room({
      roomId: 'room-banned',
      title: 'CBSE Class 7 Science',
      subject: 'Science',
      board: 'CBSE',
      classLevel: '7',
      eligible: true,
      accessState: 'banned',
    }),
    room({
      roomId: 'room-inaccessible',
      title: 'ICSE Class 9 Science',
      subject: 'Science',
      board: 'CISCE',
      classLevel: '9',
      eligible: true,
      accessState: 'inaccessible',
    }),
    room({
      roomId: 'room-ineligible',
      title: 'BTech CSE Semester 3',
      subject: 'Computer Science',
      semester: 3,
      eligible: false,
      accessState: 'available',
    }),
  ];
  const ranking = rankRooms({
    rooms,
    paths: [karnatakaScience, cbse7, icse9, btechCseSem3],
  });
  assert.equal(ranking.matches.length, 0);
  assert.equal(ranking.alternatives.length, 0);
  assert.deepEqual(
    ranking.excluded.map((item) => item.reason).sort(),
    ['banned', 'inaccessible', 'not_eligible', 'revoked'],
  );
  assert.equal(ranking.interest.length, 4);
});

test('a saved path never infers membership, age or staff privileges', () => {
  const educatorPath: LearningPath = {
    role: 'educator',
    steps: ['educator_school', 'edu_subject_science', 'interest_explaining'],
  };
  const parentPath: LearningPath = {
    role: 'parent_guardian',
    steps: ['parent_reading', 'parent_stage_middle', 'parent_goal_books'],
  };
  const rooms = [
    room({
      roomId: 'room-ineligible-science',
      title: 'School Science Room',
      subject: 'Science',
      eligible: false,
      accessState: 'available',
    }),
    room({
      roomId: 'room-revoked-science',
      title: 'School Science Room Revoked',
      subject: 'Science',
      eligible: true,
      accessState: 'revoked',
    }),
  ];
  const ranking = rankRooms({ rooms, paths: [educatorPath, parentPath] });
  assert.equal(ranking.matches.length, 0);
  assert.equal(ranking.alternatives.length, 0);
  assert.deepEqual(
    ranking.excluded.map((item) => item.reason).sort(),
    ['not_eligible', 'revoked'],
  );
  for (const item of rooms) {
    assert.equal(item.eligible, item.roomId !== 'room-ineligible-science');
    assert.equal(item.accessState, item.roomId === 'room-revoked-science' ? 'revoked' : 'available');
  }
});

test('quiet topics are flagged and active rooms sort ahead of quiet rooms on ties', () => {
  const rooms = [
    room({
      roomId: 'room-quiet',
      title: 'Karnataka Class 10 Science Quiet',
      subject: 'Science',
      state: 'Karnataka',
      classLevel: '10',
      memberCount: 1,
      activity: 'quiet',
    }),
    room({
      roomId: 'room-active',
      title: 'Karnataka Class 10 Science Active',
      subject: 'Science',
      state: 'Karnataka',
      classLevel: '10',
      memberCount: 25,
      activity: 'active',
    }),
  ];
  const ranking = rankRooms({ rooms, paths: [karnatakaScience] });
  assert.equal(ranking.matches.length, 2);
  assert.equal(ranking.matches[0].room.roomId, 'room-active');
  assert.equal(ranking.matches[0].quiet, false);
  assert.equal(ranking.matches[1].room.roomId, 'room-quiet');
  assert.equal(ranking.matches[1].quiet, true);
  assert.equal(ranking.matches[1].interestRecommended, true);
});

test('ranking is deterministic and never creates synthetic room IDs', () => {
  const rooms = [
    room({
      roomId: 'room-b',
      title: 'CBSE Class 7 Science B',
      subject: 'Science',
      board: 'CBSE',
      classLevel: '7',
      memberCount: 10,
    }),
    room({
      roomId: 'room-a',
      title: 'CBSE Class 7 Science A',
      subject: 'Science',
      board: 'CBSE',
      classLevel: '7',
      memberCount: 10,
    }),
  ];
  const first = rankRooms({ rooms, paths: [cbse7] });
  const second = rankRooms({ rooms: [...rooms].reverse(), paths: [cbse7] });
  assert.deepEqual(first, second);
  assert.deepEqual(
    first.matches.map((match) => match.room.roomId),
    ['room-a', 'room-b'],
  );
  assert.equal(
    first.matches.every((match) => rooms.some((item) => item.roomId === match.room.roomId)),
    true,
  );
});
