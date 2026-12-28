import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFixedAdultRoomCatalog,
  derivePseudonymousAlias,
  resolveAssignedRoomSpec,
  validateAlias,
} from '../lib/rooms-transport';

test('BCA Semester 1 and Semester 2 map to separate deterministic fixed rooms', () => {
  const sem1 = resolveAssignedRoomSpec({
    role: 'student',
    steps: ['student_college', 'college_ug', 'ug_bca', 'branch_computer_applications', 'term_semester_1'],
  });
  const sem2 = resolveAssignedRoomSpec({
    role: 'student',
    steps: ['student_college', 'college_ug', 'ug_bca', 'branch_computer_applications', 'term_semester_2'],
  });

  assert.equal(sem1.trackKey, 'college:ug_bca:term_semester_1');
  assert.equal(sem1.title, 'BCA · Semester 1');
  assert.equal(sem1.semester, 1);
  assert.equal(sem1.audience, 'adult_room');

  assert.equal(sem2.trackKey, 'college:ug_bca:term_semester_2');
  assert.equal(sem2.title, 'BCA · Semester 2');
  assert.equal(sem2.semester, 2);
  assert.notEqual(sem1.trackKey, sem2.trackKey);
});

test('students in the same degree and semester share the exact same room regardless of sub-branch', () => {
  const cseSem3 = resolveAssignedRoomSpec({
    role: 'student',
    steps: ['student_college', 'college_ug', 'ug_be_btech', 'branch_cse', 'term_semester_3'],
  });
  const eceSem3 = resolveAssignedRoomSpec({
    role: 'student',
    steps: ['student_college', 'college_ug', 'ug_be_btech', 'branch_ece', 'term_semester_3'],
  });
  assert.equal(cseSem3.trackKey, eceSem3.trackKey);
  assert.equal(cseSem3.title, 'BE / B.Tech · Semester 3');
});

test('school tracks stay strictly isolated from adult assigned rooms', () => {
  const cbse10 = resolveAssignedRoomSpec({
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_10', 'subject_mathematics'],
  });
  assert.equal(cbse10.audience, 'school_cohort');
  assert.equal(cbse10.eligibleForAdultRooms, false);

  const catalog = buildFixedAdultRoomCatalog();
  assert.ok(catalog.every((r) => r.audience === 'adult_room'));
  assert.ok(catalog.some((r) => r.trackKey === 'college:ug_bca:term_semester_1'));
  assert.ok(catalog.some((r) => r.trackKey === 'college:ug_bca:term_semester_2'));
  assert.ok(catalog.some((r) => r.trackKey === 'exam:exam_family_engineering'));
  assert.ok(catalog.some((r) => r.trackKey === 'work:work_technology'));
});

test('every catalog entry has a unique track key and valid lengths for Postgres checks', () => {
  const catalog = buildFixedAdultRoomCatalog();
  const keys = new Set(catalog.map((r) => r.trackKey));
  assert.equal(keys.size, catalog.length);
  for (const room of catalog) {
    assert.ok(room.trackKey.length >= 2 && room.trackKey.length <= 160, room.trackKey);
    assert.ok(room.title.length >= 2 && room.title.length <= 80, room.title);
    assert.ok(room.subject.length <= 80, room.subject);
    assert.ok(room.topicSummary.length <= 240, room.topicSummary);
    if (room.semester !== null) {
      assert.ok(room.semester >= 1 && room.semester <= 12);
    }
  }
});

test('derivePseudonymousAlias produces deterministic valid non-PII room aliases', () => {
  const alias = derivePseudonymousAlias('user-1234-abcd-5678');
  assert.equal(alias, derivePseudonymousAlias('user-1234-abcd-5678'));
  assert.ok(validateAlias(alias));
  assert.ok(!alias.includes('@'));
});
