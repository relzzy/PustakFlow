import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  BOARD_RECORDS,
  CATALOG,
  CATALOG_SOURCES,
  CATALOG_VERSION,
  NODES,
  ROLE_OPTIONS,
  STATES,
  UNION_TERRITORIES,
  addPath,
  backtrackPath,
  canonicalizePath,
  catalogCoverage,
  chooseOption,
  describePath,
  filterOptions,
  getNode,
  getNodeOptions,
  isCompletePath,
  migratePath,
  pathFlags,
  pathsEqual,
  removePath,
  replaceStep,
  resolvePath,
  searchShortcuts,
  setRole,
  subjectLookup,
  truncateToStep,
  updatePath,
  type LearningPath,
} from '../lib/learning-paths/index';

const fixturePath = fileURLToPath(
  new URL('./fixtures/learning-paths/stored-paths.json', import.meta.url),
);
const storedPaths = JSON.parse(readFileSync(fixturePath, 'utf8')) as Array<{
  path: LearningPath;
  label: string;
}>;

test('catalog exposes stable role IDs, version and reviewed sources', () => {
  assert.equal(CATALOG_VERSION, '2026.12.2');
  assert.ok(CATALOG_SOURCES.length >= 5);
  assert.equal(CATALOG.version, CATALOG_VERSION);
  assert.equal(CATALOG.reviewedAt, '2026-12-26');
  assert.deepEqual(
    ROLE_OPTIONS.map((role) => role.id),
    [
      'student',
      'working_professional',
      'exam_aspirant',
      'educator',
      'independent_reader',
      'book_club',
      'parent_guardian',
    ],
  );
  for (const role of ROLE_OPTIONS) {
    assert.ok(role.label.length > 0);
  }
});

test('stored canonical IDs round-trip through JSON and render the same labels', () => {
  for (const entry of storedPaths) {
    const stored = JSON.parse(JSON.stringify(entry.path)) as LearningPath;
    assert.equal(describePath(stored), entry.label);
    assert.equal(resolvePath(stored).valid, true);
    assert.equal(isCompletePath(stored), true);
    assert.deepEqual(canonicalizePath(stored), stored);
    assert.equal(describePath(canonicalizePath(stored)), entry.label);
  }
});

test('school flow asks for state only when relevant and keeps real board labels', () => {
  const cbse = chooseOption(
    chooseOption(chooseOption({ role: 'student', steps: [] }, 'student_school'), 'board_cbse'),
    'class_7',
  );
  assert.equal(resolvePath(cbse).nextNode, 'school_subject');
  assert.equal(describePath(cbse), 'Student · School · CBSE · Class 7');

  const stateStart = chooseOption(
    chooseOption({ role: 'student', steps: [] }, 'student_school'),
    'board_state',
  );
  assert.equal(resolvePath(stateStart).nextNode, 'school_state');
  const karnataka = chooseOption(stateStart, 'state_karnataka');
  assert.equal(resolvePath(karnataka).nextNode, 'school_class');
  const karnatakaClasses = getNodeOptions('school_class', karnataka).map((option) => option.label);
  assert.ok(karnatakaClasses.includes('SSLC (Class 10)'));
  assert.ok(karnatakaClasses.includes('PUC I (Class 11)'));
  assert.ok(karnatakaClasses.includes('PUC II (Class 12)'));

  const karnatakaPuc = chooseOption(karnataka, 'class_11');
  assert.equal(describePath(karnatakaPuc), 'Student · School · State or UT board · Karnataka · PUC I (Class 11)');
  const subjects = getNodeOptions('school_subject', karnatakaPuc).map((option) => option.label);
  assert.ok(subjects.includes('Kannada'));
  assert.ok(subjects.includes('Physics'));

  const cisce = chooseOption(
    chooseOption({ role: 'student', steps: [] }, 'student_school'),
    'board_cisce',
  );
  const cisceClasses = getNodeOptions('school_class', cisce).map((option) => option.label);
  assert.ok(cisceClasses.includes('ICSE (Class 10)'));
  assert.ok(cisceClasses.includes('ISC (Class 12)'));

  const nios = chooseOption(
    chooseOption({ role: 'student', steps: [] }, 'student_school'),
    'board_nios',
  );
  const niosStages = getNodeOptions('school_stage_nios', nios).map((option) => option.label);
  assert.ok(niosStages.includes('Secondary (Class 10)'));
  assert.ok(niosStages.includes('Senior Secondary (Class 12)'));
  assert.ok(niosStages.includes('Open Basic Education (OBE) Level A'));

  const international = chooseOption(
    chooseOption({ role: 'student', steps: [] }, 'student_school'),
    'board_international',
  );
  const programmes = getNodeOptions('school_programme_international', international).map(
    (option) => option.label,
  );
  assert.ok(programmes.includes('IB Diploma Programme (DP)'));
  assert.ok(programmes.includes('Cambridge IGCSE'));
  assert.ok(programmes.includes('Cambridge AS & A Level'));
});

test('college flow supports UG, PG, diploma, integrated and research routes', () => {
  const ug = {
    role: 'student',
    steps: ['student_college', 'college_ug', 'ug_be_btech', 'branch_cse', 'term_semester_3'],
  };
  assert.equal(isCompletePath(ug), true);
  assert.match(describePath(ug), /BE \/ B\.Tech · Computer Science and Engineering · Semester 3$/);

  const pg = {
    role: 'student',
    steps: ['student_college', 'college_pg', 'pg_mba', 'branch_finance', 'term_semester_2'],
  };
  assert.equal(isCompletePath(pg), true);
  assert.match(describePath(pg), /MBA · Finance · Semester 2$/);

  const diploma = {
    role: 'student',
    steps: ['student_college', 'college_diploma', 'diploma_polytechnic', 'branch_mechanical', 'term_semester_4'],
  };
  assert.equal(isCompletePath(diploma), true);
  assert.match(describePath(diploma), /Polytechnic diploma · Mechanical Engineering · Semester 4$/);

  const integrated = {
    role: 'student',
    steps: ['student_college', 'college_integrated', 'integrated_ba_llb', 'term_year_3'],
  };
  assert.equal(isCompletePath(integrated), true);
  assert.match(describePath(integrated), /BA LLB · Year 3$/);

  const research = {
    role: 'student',
    steps: ['student_college', 'college_research', 'research_cs', 'area_nlp', 'research_stage_paper_discussions'],
  };
  assert.equal(isCompletePath(research), true);
  assert.match(describePath(research), /Computer Science · Natural Language Processing · Paper discussions$/);
});

test('professional, exam, educator and independent-reader routes derive their questions', () => {
  const work = {
    role: 'working_professional',
    steps: ['work_technology', 'role_software_engineering', 'goal_workplace_skill', 'level_intermediate'],
  };
  assert.equal(isCompletePath(work), true);
  assert.equal(
    describePath(work),
    'Working professional · Technology · Software engineering · Workplace skill · Intermediate',
  );

  const exam = {
    role: 'exam_aspirant',
    steps: ['exam_family_engineering', 'exam_jee_main', 'paper_physics', 'year_next_year'],
  };
  assert.equal(isCompletePath(exam), true);
  assert.equal(describePath(exam), 'Exam aspirant · Engineering entrance · JEE Main · Physics · Next year');

  const educator = {
    role: 'educator',
    steps: ['educator_school', 'edu_subject_mathematics', 'interest_explaining'],
  };
  assert.equal(isCompletePath(educator), true);
  assert.equal(describePath(educator), 'Educator · School · Mathematics · Explaining concepts');

  const reader = {
    role: 'independent_reader',
    steps: ['topic_personal_finance', 'reader_goal_book_discussion', 'language_kannada'],
  };
  assert.equal(isCompletePath(reader), true);
  assert.equal(describePath(reader), 'Independent reader · Personal finance · Book discussion · Kannada');
});

test('alias search finds ICSE, ISC, SSLC, PUC, NIOS, CSE and other familiar names', () => {
  const boards = getNodeOptions('school_board', { role: 'student', steps: ['student_school'] });
  assert.deepEqual(
    filterOptions(boards, 'ICSE').map((option) => option.id),
    ['board_cisce'],
  );
  assert.deepEqual(
    filterOptions(boards, 'isc').map((option) => option.id),
    ['board_cisce'],
  );
  assert.deepEqual(
    filterOptions(boards, 'open school').map((option) => option.id),
    ['board_nios'],
  );

  const karnataka = { role: 'student', steps: ['student_school', 'board_state', 'state_karnataka'] };
  const classes = getNodeOptions('school_class', karnataka);
  assert.deepEqual(
    filterOptions(classes, 'SSLC').map((option) => option.id),
    ['class_10'],
  );
  assert.deepEqual(
    filterOptions(classes, 'PUC').map((option) => option.id),
    ['class_11', 'class_12'],
  );

  const branches = getNodeOptions('college_branch', {
    role: 'student',
    steps: ['student_college', 'college_ug', 'ug_be_btech'],
  });
  assert.deepEqual(
    filterOptions(branches, 'CSE').map((option) => option.id),
    ['branch_cse'],
  );
  assert.deepEqual(
    filterOptions(branches, 'computer science').map((option) => option.id),
    ['branch_cse'],
  );

  const scienceBranches = getNodeOptions('college_branch', {
    role: 'student',
    steps: ['student_college', 'college_pg', 'pg_msc'],
  });
  assert.deepEqual(
    filterOptions(scienceBranches, 'cs').map((option) => option.id),
    ['branch_computer_science'],
  );
  assert.equal(
    filterOptions(scienceBranches, 'cs').some((option) => option.id === 'branch_physics'),
    false,
  );
});

test('shortcut search prefills ICSE 9, BTech CSE 3rd sem, Karnataka SSLC and NIOS stages', () => {
  const icse = searchShortcuts('ICSE 9');
  assert.ok(icse.length > 0);
  assert.deepEqual(icse[0].path, {
    role: 'student',
    steps: ['student_school', 'board_cisce', 'class_9'],
  });
  assert.equal(icse[0].label, 'Student · School · CISCE (ICSE / ISC) · Class 9');

  const btech = searchShortcuts('BTech CSE 3rd sem');
  assert.ok(btech.length > 0);
  assert.deepEqual(btech[0].path, {
    role: 'student',
    steps: ['student_college', 'college_ug', 'ug_be_btech', 'branch_cse', 'term_semester_3'],
  });
  assert.equal(isCompletePath(btech[0].path), true);

  const sslc = searchShortcuts('Karnataka SSLC');
  assert.ok(sslc.length > 0);
  assert.deepEqual(sslc[0].path, {
    role: 'student',
    steps: ['student_school', 'board_state', 'state_karnataka', 'class_10'],
  });

  const nios = searchShortcuts('NIOS Senior Secondary');
  assert.ok(nios.length > 0);
  assert.deepEqual(nios[0].path, {
    role: 'student',
    steps: ['student_school', 'board_nios', 'nios_senior_secondary'],
  });

  assert.equal(searchShortcuts('   ').length, 0);
  assert.equal(searchShortcuts('zzzz unknown').length, 0);
});

test('backtracking and breadcrumb truncation preserve earlier answers', () => {
  let path: LearningPath = { role: 'student', steps: [] };
  path = chooseOption(path, 'student_school');
  path = chooseOption(path, 'board_cbse');
  path = chooseOption(path, 'class_10');
  path = chooseOption(path, 'subject_science');
  assert.equal(isCompletePath(path), true);

  const back = backtrackPath(path);
  assert.deepEqual(back, {
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_10'],
  });
  assert.equal(resolvePath(back).nextNode, 'school_subject');

  const crumb = truncateToStep(path, 2);
  assert.deepEqual(crumb, {
    role: 'student',
    steps: ['student_school', 'board_cbse'],
  });
  assert.equal(resolvePath(crumb).nextNode, 'school_class');

  const roleBack = backtrackPath({ role: 'student', steps: [] });
  assert.deepEqual(roleBack, { role: '', steps: [] });
  assert.deepEqual(setRole(path, 'educator'), { role: 'educator', steps: [] });
});

test('changing a parent removes invalid descendants and keeps still-valid ones', () => {
  const cbse10Science: LearningPath = {
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_10', 'subject_science'],
  };

  const toCisce = replaceStep(cbse10Science, 1, 'board_cisce');
  assert.deepEqual(toCisce, {
    role: 'student',
    steps: ['student_school', 'board_cisce', 'class_10', 'subject_science'],
  });
  assert.equal(describePath(toCisce), 'Student · School · CISCE (ICSE / ISC) · ICSE (Class 10) · Science');

  const toState = replaceStep(cbse10Science, 1, 'board_state');
  assert.deepEqual(toState, {
    role: 'student',
    steps: ['student_school', 'board_state'],
  });
  assert.equal(resolvePath(toState).nextNode, 'school_state');

  const toClass11 = replaceStep(cbse10Science, 2, 'class_11');
  assert.deepEqual(toClass11, {
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_11'],
  });
  assert.equal(resolvePath(toClass11).nextNode, 'school_subject');

  const invalid = canonicalizePath({
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_10', 'subject_science', 'extra'],
  });
  assert.deepEqual(invalid, cbse10Science);
  assert.equal(describePath({ role: 'unknown', steps: [] }), "Other / I'm not sure");
});

test('duplicate prevention and removal work on multiple editable paths', () => {
  const first: LearningPath = {
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_7', 'subject_science'],
  };
  const second: LearningPath = {
    role: 'student',
    steps: ['student_school', 'board_cisce', 'class_10', 'subject_mathematics'],
  };

  const one = addPath([], first);
  assert.equal(one.length, 1);
  const duplicate = addPath(one, { role: first.role, steps: [...first.steps] });
  assert.equal(duplicate, one);
  assert.equal(pathsEqual(first, duplicate[0]), true);

  const two = addPath(one, second);
  assert.equal(two.length, 2);
  assert.equal(updatePath(two, 1, first), two);
  const updated = updatePath(two, 1, {
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_8', 'subject_science'],
  });
  assert.equal(updated.length, 2);
  assert.equal(describePath(updated[1]), 'Student · School · CBSE · Class 8 · Science');

  const removed = removePath(two, 0);
  assert.equal(removed.length, 1);
  assert.equal(describePath(removed[0]), describePath(second));
  assert.equal(removePath(two, 99), two);
});

test('every decision node keeps an Other, Not sure or Skip escape hatch', () => {
  for (const node of Object.values(NODES)) {
    const options = node.options.length > 0 ? node.options : getNodeOptions(node.id, { role: 'student', steps: [] });
    if (options.length === 0) continue;
    const hasEscape = options.some((option) => /other|not sure|skip|elsewhere/i.test(option.label));
    assert.equal(hasEscape, true, `${node.id} is missing an Other / Not sure / Skip option`);
  }
});

test('Other / Not sure choices end a path without guessing a missing board or branch', () => {
  const otherStudent = chooseOption({ role: 'student', steps: [] }, 'student_other');
  assert.equal(isCompletePath(otherStudent), true);
  assert.equal(describePath(otherStudent), "Student · Other / I'm not sure");

  const otherBoard = {
    role: 'student',
    steps: ['student_school', 'board_other', 'class_other', 'subject_other'],
  };
  assert.equal(isCompletePath(otherBoard), true);
  assert.equal(
    describePath(otherBoard),
    "Student · School · Other / I'm not sure · Other / I'm not sure · Other / I'm not sure",
  );

  const notSureLevel = {
    role: 'working_professional',
    steps: ['work_technology', 'role_software_engineering', 'goal_workplace_skill', 'level_not_sure'],
  };
  assert.equal(isCompletePath(notSureLevel), true);
  assert.match(describePath(notSureLevel), /Not sure \/ Skip$/);
});

test('getNode returns contextual options and unknown nodes fail safely', () => {
  const node = getNode('school_subject', {
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_10'],
  });
  assert.ok(node);
  assert.ok(node.options.some((option) => option.label === 'Science'));
  assert.equal(getNode('missing_node', { role: 'student', steps: [] }), undefined);
  assert.deepEqual(getNodeOptions('missing_node', { role: 'student', steps: [] }), []);
});

test('coverage report tracks all 28 states and 8 UTs with explicit gaps and review dates', () => {
  const coverage = catalogCoverage();
  assert.equal(coverage.version, CATALOG_VERSION);
  assert.equal(coverage.reviewedAt, '2026-12-26');
  assert.equal(coverage.states.total, 28);
  assert.equal(coverage.unionTerritories.total, 8);
  assert.equal(STATES.length, 28);
  assert.equal(UNION_TERRITORIES.length, 8);
  assert.ok(coverage.states.verified >= 28);
  assert.ok(coverage.unionTerritories.verified >= 2);
  assert.ok(coverage.states.gaps.includes('Arunachal Pradesh'));
  assert.ok(coverage.states.gaps.includes('Sikkim'));
  assert.ok(coverage.unionTerritories.gaps.includes('Ladakh'));
  assert.ok(coverage.unionTerritories.gaps.includes('Puducherry'));
  assert.ok(coverage.nationalBoards.some((name) => /Central Board/.test(name)));
  assert.ok(coverage.internationalProgrammes.some((name) => /International Baccalaureate/.test(name)));
  assert.ok(coverage.specialistProgrammes.some((name) => /Sanskrit/.test(name)));
  assert.ok(coverage.openSchooling.some((name) => /National Institute of Open Schooling/.test(name)));
  assert.ok(coverage.unknownRecords.includes('ib'));
  assert.ok(coverage.unknownRecords.includes('delhi_dbse'));
  assert.ok(coverage.fieldGaps.medium > 0);
  assert.ok(coverage.fieldGaps.effectiveYears > 0);
  assert.ok(coverage.fieldGaps.subjectModel > 0);
  assert.ok(coverage.sources.length >= 5);
  assert.equal(BOARD_RECORDS.length >= 60, true);
  for (const record of BOARD_RECORDS) {
    assert.ok(record.sourceUrl.startsWith('https://'));
    assert.equal(record.lastReviewed, '2026-12-26');
    assert.ok(['verified', 'gap', 'varies'].includes(record.status));
  }
});

test('multilingual aliases find subjects, states, roles and languages', () => {
  const cbse10 = { role: 'student', steps: ['student_school', 'board_cbse', 'class_10'] };
  const subjects = getNodeOptions('school_subject', cbse10);
  assert.deepEqual(
    filterOptions(subjects, 'ಗಣಿತ').map((option) => option.id),
    ['subject_mathematics'],
  );
  const scienceMatches = filterOptions(subjects, 'विज्ञान').map((option) => option.id);
  assert.equal(scienceMatches[0], 'subject_science');
  assert.ok(scienceMatches.includes('subject_science'));
  assert.deepEqual(
    filterOptions(subjects, 'हिंदी').map((option) => option.id),
    ['subject_hindi'],
  );

  const states = getNodeOptions('school_state', {
    role: 'student',
    steps: ['student_school', 'board_state'],
  });
  assert.deepEqual(
    filterOptions(states, 'ಕರ್ನಾಟಕ').map((option) => option.id),
    ['state_karnataka'],
  );
  assert.deepEqual(
    filterOptions(states, 'कर्नाटक').map((option) => option.id),
    ['state_karnataka'],
  );

  assert.deepEqual(
    filterOptions(ROLE_OPTIONS, 'ವಿದ್ಯಾರ್ಥಿ').map((option) => option.id),
    ['student'],
  );
  assert.deepEqual(
    filterOptions(ROLE_OPTIONS, 'अभिभावक').map((option) => option.id),
    ['parent_guardian'],
  );

  const languages = getNodeOptions('independent_language', {
    role: 'independent_reader',
    steps: ['topic_science', 'reader_goal_understanding'],
  });
  assert.deepEqual(
    filterOptions(languages, 'தமிழ்').map((option) => option.id),
    ['language_tamil'],
  );
  assert.deepEqual(
    filterOptions(languages, 'اردو').map((option) => option.id),
    ['language_urdu'],
  );
});

test('saved-ID migration keeps current paths and maps legacy aliases', () => {
  for (const entry of storedPaths) {
    assert.deepEqual(migratePath(entry.path), entry.path);
  }
  const legacySchool = migratePath({
    role: 'student',
    steps: ['student_school', 'cbse', 'class_10', 'subject_science'],
  });
  assert.deepEqual(legacySchool, {
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_10', 'subject_science'],
  });
  assert.equal(describePath(legacySchool), 'Student · School · CBSE · Class 10 · Science');

  const legacyCollege = migratePath({
    role: 'school_student',
    steps: ['student_college', 'college_ug', 'btech', 'cse', 'sem3'],
  });
  assert.deepEqual(legacyCollege, {
    role: 'student',
    steps: ['student_college', 'college_ug', 'ug_be_btech', 'branch_cse', 'term_semester_3'],
  });
  assert.equal(isCompletePath(legacyCollege), true);
});

test('subjectLookup returns subjects for school, branches for college and papers for exams', () => {
  const schoolSubjects = subjectLookup({
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_10'],
  });
  assert.ok(schoolSubjects.some((option) => option.id === 'subject_science'));

  const completedSchool = subjectLookup({
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_10', 'subject_science'],
  });
  assert.deepEqual(
    completedSchool.map((option) => option.id),
    schoolSubjects.map((option) => option.id),
  );

  const branches = subjectLookup({
    role: 'student',
    steps: ['student_college', 'college_ug', 'ug_be_btech'],
  });
  assert.ok(branches.some((option) => option.id === 'branch_cse'));

  const papers = subjectLookup({
    role: 'exam_aspirant',
    steps: ['exam_family_engineering', 'exam_jee_main'],
  });
  assert.ok(papers.some((option) => option.id === 'paper_physics'));

  assert.deepEqual(subjectLookup({ role: 'student', steps: ['student_other'] }), []);
  assert.deepEqual(subjectLookup({ role: 'unknown', steps: [] }), []);
});

test('specialist, vocational, diploma, integrated, UG/PG/research and exam routes expand', () => {
  const specialist = {
    role: 'student',
    steps: ['student_school', 'board_specialist', 'specialist_msrvssb', 'class_10', 'subject_veda'],
  };
  assert.equal(isCompletePath(specialist), true);
  assert.match(describePath(specialist), /Maharshi Sandipani/);

  const iti = { role: 'student', steps: ['student_iti', 'iti_turner', 'term_semester_2'] };
  assert.equal(isCompletePath(iti), true);
  assert.match(describePath(iti), /Turner · Semester 2$/);

  const diploma = {
    role: 'student',
    steps: ['student_college', 'college_diploma', 'diploma_polytechnic', 'branch_automobile', 'term_semester_4'],
  };
  assert.equal(isCompletePath(diploma), true);
  assert.match(describePath(diploma), /Automobile Engineering · Semester 4$/);

  const integrated = {
    role: 'student',
    steps: ['student_college', 'college_integrated', 'integrated_bcom_llb', 'term_year_3'],
  };
  assert.equal(isCompletePath(integrated), true);
  assert.match(describePath(integrated), /B\.Com LLB · Year 3$/);

  const ug = {
    role: 'student',
    steps: ['student_college', 'college_ug', 'ug_bpharm', 'branch_pharmacology', 'term_semester_5'],
  };
  assert.equal(isCompletePath(ug), true);
  assert.match(describePath(ug), /B\.Pharm · Pharmacology · Semester 5$/);

  const pg = {
    role: 'student',
    steps: ['student_college', 'college_pg', 'pg_mha', 'branch_hospital_administration', 'term_semester_2'],
  };
  assert.equal(isCompletePath(pg), true);
  assert.match(describePath(pg), /MHA · Hospital Administration · Semester 2$/);

  const research = {
    role: 'student',
    steps: ['student_college', 'college_research', 'research_public_health', 'area_epidemiology', 'research_stage_thesis'],
  };
  assert.equal(isCompletePath(research), true);
  assert.match(describePath(research), /Public Health · Epidemiology · Thesis$/);

  const cat = { role: 'exam_aspirant', steps: ['exam_family_management', 'exam_cat', 'paper_quantitative_aptitude', 'year_next_year'] };
  assert.equal(isCompletePath(cat), true);
  assert.match(describePath(cat), /Management entrance · CAT · Quantitative Aptitude/);

  const ca = { role: 'exam_aspirant', steps: ['exam_family_professional', 'exam_ca_intermediate', 'paper_accounting', 'year_this_year'] };
  assert.equal(isCompletePath(ca), true);
  assert.match(describePath(ca), /Professional qualification · CA Intermediate · Accounting/);

  const work = {
    role: 'working_professional',
    steps: ['work_technology', 'role_aiml', 'goal_career_switch', 'level_advanced'],
  };
  assert.equal(isCompletePath(work), true);
  assert.match(describePath(work), /AI and machine learning · Career switch · Advanced$/);

  const educator = {
    role: 'educator',
    steps: ['educator_early_childhood', 'edu_subject_early_literacy', 'interest_parent_communication'],
  };
  assert.equal(isCompletePath(educator), true);
  assert.match(describePath(educator), /Early childhood · Early literacy · Parent communication$/);

  const reader = {
    role: 'independent_reader',
    steps: ['topic_environment', 'reader_goal_writing', 'language_tamil'],
  };
  assert.equal(isCompletePath(reader), true);
  assert.match(describePath(reader), /Environment · Writing and notes · Tamil$/);
});

test('book club and parent/guardian paths stay family-guided and gated', () => {
  const club = {
    role: 'book_club',
    steps: ['club_genre_fiction', 'club_focus_discussion', 'club_spoiler_none'],
  };
  assert.equal(isCompletePath(club), true);
  assert.match(describePath(club), /Reader \/ book club · Fiction · Book discussion · No spoilers$/);
  assert.deepEqual(pathFlags(club), { gated: false, familyGuided: false });

  const parent = {
    role: 'parent_guardian',
    steps: ['parent_reading', 'parent_stage_middle', 'parent_goal_books'],
  };
  assert.equal(isCompletePath(parent), true);
  assert.match(describePath(parent), /Parent or guardian · Reading guidance · Classes 6–8/);
  assert.deepEqual(pathFlags(parent), { gated: true, familyGuided: true });

  const younger = {
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_7', 'subject_science'],
  };
  assert.deepEqual(pathFlags(younger), { gated: true, familyGuided: true });

  const older = {
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_10', 'subject_science'],
  };
  assert.deepEqual(pathFlags(older), { gated: false, familyGuided: false });
});

test('new shortcuts prefill expanded paths and unknown queries fall back safely', () => {
  const icseScience = searchShortcuts('ICSE 9 Science');
  assert.ok(icseScience.length > 0);
  assert.deepEqual(icseScience[0].path, {
    role: 'student',
    steps: ['student_school', 'board_cisce', 'class_9', 'subject_science'],
  });

  const cbseScience = searchShortcuts('CBSE 7 Science');
  assert.ok(cbseScience.length > 0);
  assert.deepEqual(cbseScience[0].path, {
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_7', 'subject_science'],
  });

  const karnatakaScience = searchShortcuts('Karnataka SSLC Science');
  assert.ok(karnatakaScience.length > 0);
  assert.deepEqual(karnatakaScience[0].path, {
    role: 'student',
    steps: ['student_school', 'board_state', 'state_karnataka', 'class_10', 'subject_science'],
  });

  for (const query of ['CAT', 'CLAT', 'NDA', 'CA Intermediate', 'book club fiction', 'parent guardian']) {
    const matches = searchShortcuts(query);
    assert.ok(matches.length > 0, `expected a shortcut for ${query}`);
    assert.equal(resolvePath(matches[0].path).valid, true);
  }

  assert.deepEqual(searchShortcuts('zzzz unknown'), []);
  assert.deepEqual(filterOptions(ROLE_OPTIONS, 'zzzz unknown'), []);
  assert.equal(describePath({ role: 'student', steps: ['student_school', 'board_cbse', 'class_10', 'subject_unknown'] }), "Student · School · CBSE · Class 10 · Other / I'm not sure");
});

test('multiple paths can mix school, book club and parent/guardian roles', () => {
  const school: LearningPath = {
    role: 'student',
    steps: ['student_school', 'board_cbse', 'class_7', 'subject_science'],
  };
  const club: LearningPath = {
    role: 'book_club',
    steps: ['club_genre_fiction', 'club_focus_discussion', 'club_spoiler_none'],
  };
  const parent: LearningPath = {
    role: 'parent_guardian',
    steps: ['parent_reading', 'parent_stage_middle', 'parent_goal_books'],
  };
  const list = addPath(addPath(addPath([], school), club), parent);
  assert.equal(list.length, 3);
  assert.equal(addPath(list, club), list);
  assert.equal(removePath(list, 1).length, 2);
});
