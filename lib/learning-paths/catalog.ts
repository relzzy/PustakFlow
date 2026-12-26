import type { CatalogNode, CatalogOption, CatalogSource, Shortcut } from './types';

export const CATALOG_VERSION = '2026.12.1';
export const CATALOG_REVIEWED = '2026-12-26';

export const CATALOG_SOURCES: CatalogSource[] = [
  {
    label: 'Ministry of Education — Board Result Portal educational boards directory',
    url: 'https://boardresults.education.gov.in/educational-boards',
    lastReviewed: CATALOG_REVIEWED,
  },
  {
    label: 'Ministry of Education — List of School Boards (PDF)',
    url: 'https://www.education.gov.in/sites/upload_files/mhrd/files/List_School_Boards.pdf',
    lastReviewed: CATALOG_REVIEWED,
  },
  {
    label: 'CISCE — ICSE and ISC regulations',
    url: 'https://cisce.org/wp-content/uploads/2025/02/1.-ISC-Regulations.pdf',
    lastReviewed: CATALOG_REVIEWED,
  },
  {
    label: 'NIOS — At a glance (Secondary, Senior Secondary, OBE and vocational)',
    url: 'https://rcbengaluru.nios.ac.in/page/at-a-glance.html',
    lastReviewed: CATALOG_REVIEWED,
  },
  {
    label: 'IB — Programmes',
    url: 'https://www.ibo.org/programmes/',
    lastReviewed: CATALOG_REVIEWED,
  },
  {
    label: 'Cambridge International — Programmes and qualifications',
    url: 'https://www.cambridgeinternational.org/programmes-and-qualifications/',
    lastReviewed: CATALOG_REVIEWED,
  },
  {
    label: 'DGT — Craftsman Training Scheme (ITI trades)',
    url: 'https://dgt.gov.in/en/CTS',
    lastReviewed: CATALOG_REVIEWED,
  },
];

function opt(
  id: string,
  label: string,
  aliases: string[] = [],
  extra: Partial<CatalogOption> = {},
): CatalogOption {
  return { id, label, aliases, ...extra };
}

export const ROLE_OPTIONS: CatalogOption[] = [
  opt('student', 'Student', ['school student', 'college student', 'learner']),
  opt('working_professional', 'Working professional', ['professional', 'worker', 'job']),
  opt('exam_aspirant', 'Exam aspirant', ['exam', 'competitive exam', 'aspirant']),
  opt('educator', 'Educator', ['teacher', 'professor', 'tutor']),
  opt('independent_reader', 'Independent reader', ['reader', 'self learner', 'independent learner']),
];

const STUDENT_SETTING_OPTIONS: CatalogOption[] = [
  opt('student_school', 'School', ['school', 'k-12', 'class 6 to 12']),
  opt('student_college', 'College or university', ['college', 'university', 'higher education']),
  opt('student_diploma', 'Diploma or polytechnic', ['diploma', 'polytechnic']),
  opt('student_iti', 'ITI or vocational', ['iti', 'vocational', 'trade', 'apprenticeship']),
  opt('student_exam', 'Entrance or competitive exam', ['entrance', 'competitive exam', 'exam']),
  opt('student_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const BOARD_OPTIONS: CatalogOption[] = [
  opt('board_cbse', 'CBSE', ['central board of secondary education', 'central board', 'cbse'], {
    note: 'Central Board of Secondary Education',
  }),
  opt(
    'board_cisce',
    'CISCE (ICSE / ISC)',
    [
      'cisce',
      'icse',
      'isc',
      'council for the indian school certificate examinations',
      'icse class 10',
      'isc class 12',
    ],
    { note: 'Council for the Indian School Certificate Examinations' },
  ),
  opt('board_state', 'State or UT board', ['state board', 'state', 'ut', 'state or ut'], {
    note: 'Board varies by state or union territory',
  }),
  opt(
    'board_nios',
    'NIOS / open schooling',
    ['nios', 'open school', 'open schooling', 'national institute of open schooling', 'obe'],
    { note: 'National Institute of Open Schooling' },
  ),
  opt(
    'board_international',
    'International',
    ['ib', 'international baccalaureate', 'cambridge', 'igcse', 'a level', 'as level', 'caie'],
    { note: 'IB and Cambridge programmes keep their own names and years' },
  ),
  opt('board_other', "Other / I'm not sure", ['other', 'unsure', 'not sure', 'unknown']),
];

const STATE_OPTIONS: CatalogOption[] = [
  opt('state_andhra_pradesh', 'Andhra Pradesh', ['ap', 'andhra'], {
    note: 'BSE Andhra Pradesh (SSC), Board of Intermediate Education, AP Open School',
  }),
  opt('state_arunachal_pradesh', 'Arunachal Pradesh', ['arunachal'], {
    note: 'Affiliation varies by school — choose Other / Unsure if unsure',
  }),
  opt('state_assam', 'Assam', ['asseb', 'seba', 'ahsec'], {
    note: 'ASSEB Division I and II (formerly SEBA and AHSEC)',
  }),
  opt('state_bihar', 'Bihar', ['bseb', 'bbose'], {
    note: 'BSEB, BBOSE open schooling, Sanskrit and madrasa pathways',
  }),
  opt('state_chhattisgarh', 'Chhattisgarh', ['cgbse', 'cg'], {
    note: 'CGBSE, state open school, Sanskrit and madrasa pathways',
  }),
  opt('state_goa', 'Goa', ['gbshse'], {
    note: 'Goa Board of Secondary and Higher Secondary Education (SSC and HSSC)',
  }),
  opt('state_gujarat', 'Gujarat', ['gseb', 'gshseb'], {
    note: 'Gujarat Secondary and Higher Secondary Education Board (SSC and HSC)',
  }),
  opt('state_haryana', 'Haryana', ['bseh', 'haryana open school'], {
    note: 'Board of School Education Haryana and Haryana Open School',
  }),
  opt('state_himachal_pradesh', 'Himachal Pradesh', ['hp', 'hpbose'], {
    note: 'HPBOSE and state open schooling',
  }),
  opt('state_jharkhand', 'Jharkhand', ['jac'], {
    note: 'Jharkhand Academic Council (secondary and intermediate)',
  }),
  opt('state_karnataka', 'Karnataka', ['kseab', 'kseeb', 'sslc', 'puc'], {
    note: 'KSEAB — SSLC (Class 10) and Pre-University I / II PUC',
  }),
  opt('state_kerala', 'Kerala', ['kbpe', 'sslc', 'higher secondary'], {
    note: 'Kerala public examinations — SSLC, higher secondary and vocational higher secondary',
  }),
  opt('state_madhya_pradesh', 'Madhya Pradesh', ['mp', 'mpbse'], {
    note: 'MPBSE, state open schooling and Sanskrit pathways',
  }),
  opt('state_maharashtra', 'Maharashtra', ['msbshse', 'ssc', 'hsc'], {
    note: 'MSBSHSE — SSC and HSC (junior college route to Classes 11–12)',
  }),
  opt('state_manipur', 'Manipur', ['bse manipur', 'cohsec'], {
    note: 'Board of Secondary Education Manipur and Council of Higher Secondary Education',
  }),
  opt('state_meghalaya', 'Meghalaya', ['mbose', 'sslc', 'hsslc'], {
    note: 'Meghalaya Board of School Education (SSLC and HSSLC)',
  }),
  opt('state_mizoram', 'Mizoram', ['mbse', 'hslc', 'hsslc'], {
    note: 'Mizoram Board of School Education (HSLC and HSSLC)',
  }),
  opt('state_nagaland', 'Nagaland', ['nbse', 'hslc', 'hsslc'], {
    note: 'Nagaland Board of School Education (HSLC and HSSLC)',
  }),
  opt('state_odisha', 'Odisha', ['orissa', 'bse odisha', 'chse'], {
    note: 'BSE Odisha and Council of Higher Secondary Education (older Orissa spelling accepted)',
  }),
  opt('state_punjab', 'Punjab', ['pseb', 'punjab open school'], {
    note: 'Punjab School Education Board and Punjab Open School',
  }),
  opt('state_rajasthan', 'Rajasthan', ['rbse', 'bser', 'rsos'], {
    note: 'Board of Secondary Education Rajasthan (RBSE / BSER) and Rajasthan State Open School',
  }),
  opt('state_sikkim', 'Sikkim', ['sikkim board'], {
    note: 'Affiliation varies — Board of Open Schooling and Skill Education appears under open options',
  }),
  opt('state_tamil_nadu', 'Tamil Nadu', ['tn', 'sslc', 'higher secondary'], {
    note: 'Tamil Nadu state curriculum — SSLC and higher secondary stages',
  }),
  opt('state_telangana', 'Telangana', ['ts', 'ssc', 'intermediate', 'telangana open school'], {
    note: 'Secondary (SSC), Intermediate and Telangana Open School',
  }),
  opt('state_tripura', 'Tripura', ['tbse'], {
    note: 'Tripura Board of Secondary Education (secondary and higher secondary)',
  }),
  opt('state_uttar_pradesh', 'Uttar Pradesh', ['up', 'upmsp'], {
    note: 'UPMSP high school and intermediate, Sanskrit and madrasa pathways',
  }),
  opt('state_uttarakhand', 'Uttarakhand', ['ubse'], {
    note: 'Uttarakhand Board of School Education, Sanskrit and madrasa pathways',
  }),
  opt('state_west_bengal', 'West Bengal', ['wb', 'wbbse', 'wbchse'], {
    note: 'WBBSE, WBCHSE, open schooling, madrasah and vocational pathways',
  }),
  opt('state_andaman_nicobar', 'Andaman and Nicobar Islands', ['andaman', 'nicobar'], {
    note: 'Affiliation varies by school — keep national and open schooling options visible',
  }),
  opt('state_chandigarh', 'Chandigarh', ['chandigarh ut'], {
    note: 'Affiliation varies by school — search across national and regional boards',
  }),
  opt(
    'state_dnh_dd',
    'Dadra and Nagar Haveli and Daman and Diu',
    ['dnh', 'dd', 'daman', 'diu', 'dadra'],
    { note: 'One territory record; confirm the school board' },
  ),
  opt('state_delhi', 'Delhi', ['nct of delhi', 'dbse'], {
    note: 'CBSE is common; verify current DBSE status and cohort before choosing it',
  }),
  opt('state_jammu_kashmir', 'Jammu and Kashmir', ['j&k', 'jk', 'jkbose'], {
    note: 'JKBOSE and relevant open school pathways; national options remain visible',
  }),
  opt('state_ladakh', 'Ladakh', ['ladakh ut'], {
    note: 'Ask for affiliation and exam year; historical board names may apply',
  }),
  opt('state_lakshadweep', 'Lakshadweep', ['lakshadweep ut'], {
    note: 'Affiliation varies — do not infer a regional curriculum from language',
  }),
  opt('state_puducherry', 'Puducherry', ['pondicherry', 'puducherry ut'], {
    note: 'Regional board search by affiliation as well as national curricula',
  }),
  opt('state_other', "My board is elsewhere / I'm not sure", [
    'other',
    'unsure',
    'not sure',
    'elsewhere',
  ]),
];

function classAliases(grade: number): string[] {
  const aliases = [`class ${grade}`, `${grade}th`, `grade ${grade}`, `std ${grade}`];
  if (grade === 10) aliases.push('secondary', 'matric', 'sslc', 'ssc', 'hslc');
  if (grade === 12) aliases.push('senior secondary', 'hsc', 'intermediate', 'plus two', 'hs');
  return aliases;
}

function classOptions(style: 'cbse' | 'cisce' | 'state' | 'generic', stateId?: string): CatalogOption[] {
  const options: CatalogOption[] = [];
  for (let grade = 6; grade <= 12; grade++) {
    let label = `Class ${grade}`;
    const aliases = classAliases(grade);
    if (style === 'cisce' && grade === 10) {
      label = 'ICSE (Class 10)';
      aliases.unshift('icse', 'icse 10', 'icse class 10');
    }
    if (style === 'cisce' && grade === 12) {
      label = 'ISC (Class 12)';
      aliases.unshift('isc', 'isc 12', 'isc class 12');
    }
    if (style === 'state' && stateId === 'state_karnataka' && grade === 10) {
      label = 'SSLC (Class 10)';
      aliases.unshift('sslc', 'kseab', 'kseeb', '10th sslc');
    }
    if (style === 'state' && stateId === 'state_karnataka' && grade === 11) {
      label = 'PUC I (Class 11)';
      aliases.unshift('puc', 'puc 1', 'puc i', '1st puc', 'first puc');
    }
    if (style === 'state' && stateId === 'state_karnataka' && grade === 12) {
      label = 'PUC II (Class 12)';
      aliases.unshift('puc', 'puc 2', 'puc ii', '2nd puc', 'second puc');
    }
    if (style === 'cbse' && grade === 10) aliases.unshift('aisse');
    if (style === 'cbse' && grade === 12) aliases.unshift('aissce');
    options.push(opt(`class_${grade}`, label, aliases));
  }
  options.push(opt('class_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']));
  return options;
}

const NIOS_STAGE_OPTIONS: CatalogOption[] = [
  opt('nios_obe_a', 'Open Basic Education (OBE) Level A', ['obe', 'level a', 'obe a'], {
    note: 'Open Basic Education Level A',
  }),
  opt('nios_obe_b', 'Open Basic Education (OBE) Level B', ['obe', 'level b', 'obe b'], {
    note: 'Open Basic Education Level B',
  }),
  opt('nios_obe_c', 'Open Basic Education (OBE) Level C', ['obe', 'level c', 'obe c'], {
    note: 'Open Basic Education Level C',
  }),
  opt('nios_secondary', 'Secondary (Class 10)', ['secondary', 'class 10', '10th', 'sslc'], {
    note: 'NIOS Secondary',
  }),
  opt(
    'nios_senior_secondary',
    'Senior Secondary (Class 12)',
    ['senior secondary', 'class 12', '12th', 'hsc'],
    { note: 'NIOS Senior Secondary' },
  ),
  opt('nios_vocational', 'Vocational', ['vocational', 'trade', 'skill'], {
    note: 'NIOS vocational programmes',
  }),
  opt('nios_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const INTERNATIONAL_PROGRAMME_OPTIONS: CatalogOption[] = [
  opt('intl_ib_pyp', 'IB Primary Years Programme (PYP)', ['ib', 'pyp', 'primary years'], {
    note: 'International Baccalaureate PYP',
  }),
  opt('intl_ib_myp', 'IB Middle Years Programme (MYP)', ['ib', 'myp', 'middle years'], {
    note: 'International Baccalaureate MYP',
  }),
  opt('intl_ib_dp', 'IB Diploma Programme (DP)', ['ib', 'dp', 'diploma programme'], {
    note: 'International Baccalaureate DP',
  }),
  opt('intl_ib_cp', 'IB Career-related Programme (CP)', ['ib', 'cp', 'career related'], {
    note: 'International Baccalaureate CP',
  }),
  opt('intl_cambridge_primary', 'Cambridge Primary', ['cambridge', 'primary'], {
    note: 'Cambridge International',
  }),
  opt('intl_cambridge_lower_secondary', 'Cambridge Lower Secondary', ['cambridge', 'lower secondary'], {
    note: 'Cambridge International',
  }),
  opt('intl_cambridge_igcse', 'Cambridge IGCSE', ['cambridge', 'igcse'], {
    note: 'Cambridge International',
  }),
  opt('intl_cambridge_as_a_level', 'Cambridge AS & A Level', ['cambridge', 'as level', 'a level'], {
    note: 'Cambridge International',
  }),
  opt('intl_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

function subject(
  id: string,
  label: string,
  group: CatalogOption['group'],
  aliases: string[] = [],
): CatalogOption {
  return opt(`subject_${id}`, label, aliases, { group });
}

const JUNIOR_SUBJECTS: CatalogOption[] = [
  subject('mathematics', 'Mathematics', 'science', ['maths', 'math']),
  subject('science', 'Science', 'science'),
  subject('social_science', 'Social Science', 'humanities', ['social studies', 'sst']),
  subject('english', 'English', 'languages'),
  subject('hindi', 'Hindi', 'languages'),
  subject('sanskrit', 'Sanskrit', 'languages'),
  subject('computer_science', 'Computer Science', 'vocational', ['computer', 'cs']),
  subject('other', "Other / I'm not sure", 'general', ['other', 'unsure', 'not sure']),
];

const SECONDARY_SUBJECTS: CatalogOption[] = [
  subject('mathematics', 'Mathematics', 'science', ['maths', 'math']),
  subject('science', 'Science', 'science'),
  subject('social_science', 'Social Science', 'humanities', ['social studies', 'sst']),
  subject('english', 'English', 'languages'),
  subject('hindi', 'Hindi', 'languages'),
  subject('sanskrit', 'Sanskrit', 'languages'),
  subject('computer_science', 'Computer Science', 'vocational', ['computer', 'cs']),
  subject('other', "Other / I'm not sure", 'general', ['other', 'unsure', 'not sure']),
];

const SENIOR_SUBJECTS: CatalogOption[] = [
  subject('physics', 'Physics', 'science'),
  subject('chemistry', 'Chemistry', 'science'),
  subject('mathematics', 'Mathematics', 'science', ['maths', 'math']),
  subject('biology', 'Biology', 'science', ['botany', 'zoology']),
  subject('computer_science', 'Computer Science', 'science', ['computer', 'cs']),
  subject('accountancy', 'Accountancy', 'commerce', ['accounts']),
  subject('business_studies', 'Business Studies', 'commerce', ['business']),
  subject('economics', 'Economics', 'commerce', ['eco']),
  subject('history', 'History', 'humanities'),
  subject('political_science', 'Political Science', 'humanities', ['civics', 'pol sci']),
  subject('geography', 'Geography', 'humanities'),
  subject('sociology', 'Sociology', 'humanities'),
  subject('psychology', 'Psychology', 'humanities'),
  subject('english', 'English', 'languages'),
  subject('hindi', 'Hindi', 'languages'),
  subject('sanskrit', 'Sanskrit', 'languages'),
  subject('informatics_practices', 'Informatics Practices', 'vocational', ['ip', 'informatics']),
  subject('entrepreneurship', 'Entrepreneurship', 'vocational'),
  subject('other', "Other / I'm not sure", 'general', ['other', 'unsure', 'not sure']),
];

const OBE_SUBJECTS: CatalogOption[] = [
  subject('language', 'Language', 'languages'),
  subject('mathematics', 'Mathematics', 'science', ['maths', 'math']),
  subject('environmental_studies', 'Environmental Studies', 'science', ['evs']),
  subject('science', 'Science', 'science'),
  subject('social_science', 'Social Science', 'humanities', ['social studies', 'sst']),
  subject('other', "Other / I'm not sure", 'general', ['other', 'unsure', 'not sure']),
];

const VOCATIONAL_SUBJECTS: CatalogOption[] = [
  subject('retail', 'Retail', 'vocational'),
  subject('information_technology', 'Information Technology', 'vocational', ['it']),
  subject('healthcare', 'Healthcare', 'vocational', ['health']),
  subject('agriculture', 'Agriculture', 'vocational'),
  subject('tourism_hospitality', 'Tourism and Hospitality', 'vocational', ['tourism', 'hospitality']),
  subject('beauty_wellness', 'Beauty and Wellness', 'vocational'),
  subject('other', "Other / I'm not sure", 'general', ['other', 'unsure', 'not sure']),
];

const PYP_SUBJECTS: CatalogOption[] = [
  subject('units_of_inquiry', 'Units of inquiry', 'general'),
  subject('language', 'Language', 'languages'),
  subject('mathematics', 'Mathematics', 'science', ['maths', 'math']),
  subject('science', 'Science', 'science'),
  subject('social_studies', 'Social studies', 'humanities'),
  subject('arts', 'Arts', 'humanities'),
  subject('physical_health_education', 'Physical and health education', 'general', ['phe']),
  subject('other', "Other / I'm not sure", 'general', ['other', 'unsure', 'not sure']),
];

const MYP_SUBJECTS: CatalogOption[] = [
  subject('language_literature', 'Language and literature', 'languages'),
  subject('language_acquisition', 'Language acquisition', 'languages'),
  subject('individuals_societies', 'Individuals and societies', 'humanities'),
  subject('sciences', 'Sciences', 'science'),
  subject('mathematics', 'Mathematics', 'science', ['maths', 'math']),
  subject('arts', 'Arts', 'humanities'),
  subject('design', 'Design', 'vocational'),
  subject('physical_health_education', 'Physical and health education', 'general', ['phe']),
  subject('other', "Other / I'm not sure", 'general', ['other', 'unsure', 'not sure']),
];

const DP_SUBJECTS: CatalogOption[] = [
  subject('language_a_literature', 'Language A: Literature', 'languages'),
  subject('language_b', 'Language B', 'languages'),
  subject('economics', 'Economics', 'humanities', ['eco']),
  subject('business_management', 'Business management', 'commerce', ['business']),
  subject('physics', 'Physics', 'science'),
  subject('chemistry', 'Chemistry', 'science'),
  subject('biology', 'Biology', 'science'),
  subject('computer_science', 'Computer science', 'science', ['cs']),
  subject('math_analysis', 'Mathematics: Analysis and approaches', 'science', ['math aa', 'aa']),
  subject(
    'math_applications',
    'Mathematics: Applications and interpretation',
    'science',
    ['math ai', 'ai'],
  ),
  subject('visual_arts', 'Visual arts', 'humanities', ['art']),
  subject('other', "Other / I'm not sure", 'general', ['other', 'unsure', 'not sure']),
];

const IGCSE_SUBJECTS: CatalogOption[] = [
  subject('mathematics', 'Mathematics', 'science', ['maths', 'math']),
  subject('physics', 'Physics', 'science'),
  subject('chemistry', 'Chemistry', 'science'),
  subject('biology', 'Biology', 'science'),
  subject('english', 'English', 'languages'),
  subject('computer_science', 'Computer science', 'science', ['cs']),
  subject('economics', 'Economics', 'humanities', ['eco']),
  subject('business_studies', 'Business studies', 'commerce', ['business']),
  subject('other', "Other / I'm not sure", 'general', ['other', 'unsure', 'not sure']),
];

const A_LEVEL_SUBJECTS: CatalogOption[] = [
  subject('mathematics', 'Mathematics', 'science', ['maths', 'math']),
  subject('physics', 'Physics', 'science'),
  subject('chemistry', 'Chemistry', 'science'),
  subject('biology', 'Biology', 'science'),
  subject('computer_science', 'Computer science', 'science', ['cs']),
  subject('economics', 'Economics', 'humanities', ['eco']),
  subject('business', 'Business', 'commerce'),
  subject('psychology', 'Psychology', 'humanities'),
  subject('other', "Other / I'm not sure", 'general', ['other', 'unsure', 'not sure']),
];

function withKannada(options: CatalogOption[], stateId?: string): CatalogOption[] {
  if (stateId !== 'state_karnataka') return options;
  const next = [...options];
  const otherIndex = next.findIndex((item) => item.id === 'subject_other');
  const kannada = subject('kannada', 'Kannada', 'languages', ['kannada language']);
  if (otherIndex === -1) next.push(kannada);
  else next.splice(otherIndex, 0, kannada);
  return next;
}

const COLLEGE_LEVEL_OPTIONS: CatalogOption[] = [
  opt('college_ug', 'Undergraduate (UG)', ['ug', 'undergraduate', 'bachelor', 'bachelors']),
  opt('college_pg', 'Postgraduate (PG)', ['pg', 'postgraduate', 'master', 'masters']),
  opt('college_diploma', 'Diploma or polytechnic', ['diploma', 'polytechnic', 'pg diploma']),
  opt('college_integrated', 'Integrated or dual degree', ['integrated', 'dual degree']),
  opt('college_research', 'Doctoral or research', ['research', 'phd', 'doctoral', 'doctorate']),
  opt('college_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const UG_DEGREE_OPTIONS: CatalogOption[] = [
  opt('ug_ba', 'BA', ['b.a.', 'bachelor of arts']),
  opt('ug_bcom', 'B.Com', ['b.com', 'bcom', 'bachelor of commerce']),
  opt('ug_bsc', 'B.Sc', ['b.sc', 'bsc', 'bachelor of science']),
  opt('ug_bca', 'BCA', ['bca', 'bachelor of computer applications']),
  opt('ug_be_btech', 'BE / B.Tech', [
    'be',
    'b.e.',
    'btech',
    'b.tech',
    'bachelor of engineering',
    'bachelor of technology',
  ]),
  opt('ug_mbbs', 'MBBS', ['mbbs', 'medicine', 'bachelor of medicine']),
  opt('ug_bba', 'BBA', ['bba', 'bachelor of business administration']),
  opt('ug_bed', 'B.Ed', ['b.ed', 'bed', 'bachelor of education']),
  opt('ug_llb', 'LLB', ['llb', 'bachelor of laws', 'law']),
  opt('ug_bdes', 'B.Des', ['b.des', 'bdes', 'bachelor of design', 'design']),
  opt('ug_bnursing', 'B.Sc Nursing', ['b.sc nursing', 'bsc nursing', 'nursing']),
  opt('ug_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const PG_DEGREE_OPTIONS: CatalogOption[] = [
  opt('pg_ma', 'MA', ['m.a.', 'master of arts']),
  opt('pg_msc', 'M.Sc', ['m.sc', 'msc', 'master of science']),
  opt('pg_mcom', 'M.Com', ['m.com', 'mcom', 'master of commerce']),
  opt('pg_mca', 'MCA', ['mca', 'master of computer applications']),
  opt('pg_me_mtech', 'ME / M.Tech', [
    'me',
    'm.e.',
    'mtech',
    'm.tech',
    'master of engineering',
    'master of technology',
  ]),
  opt('pg_mba', 'MBA', ['mba', 'master of business administration']),
  opt('pg_md_ms', 'MD / MS', ['md', 'ms', 'doctor of medicine', 'master of surgery']),
  opt('pg_llm', 'LLM', ['llm', 'master of laws']),
  opt('pg_med', 'M.Ed', ['m.ed', 'med', 'master of education']),
  opt('pg_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const DIPLOMA_QUALIFICATION_OPTIONS: CatalogOption[] = [
  opt('diploma_polytechnic', 'Polytechnic diploma', ['polytechnic', 'diploma', 'polytechnic diploma']),
  opt('diploma_pg', 'PG diploma', ['pg diploma', 'post graduate diploma', 'postgraduate diploma']),
  opt('diploma_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const INTEGRATED_PROGRAMME_OPTIONS: CatalogOption[] = [
  opt('integrated_ba_llb', 'BA LLB', ['ba llb', 'ballb', 'law']),
  opt('integrated_bba_llb', 'BBA LLB', ['bba llb', 'bballb', 'law']),
  opt('integrated_bsc_msc', 'B.Sc + M.Sc', ['bsc msc', 'b.sc + m.sc', 'science integrated']),
  opt('integrated_btech_mtech', 'B.Tech + M.Tech', ['btech mtech', 'b.tech + m.tech']),
  opt('integrated_bs_ms', 'BS + MS', ['bs ms', 'bs + ms']),
  opt('integrated_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const RESEARCH_FIELD_OPTIONS: CatalogOption[] = [
  opt('research_cs', 'Computer Science', ['cs', 'computing']),
  opt('research_physics', 'Physics'),
  opt('research_chemistry', 'Chemistry'),
  opt('research_mathematics', 'Mathematics', ['maths', 'math']),
  opt('research_biology', 'Biology'),
  opt('research_economics', 'Economics', ['eco']),
  opt('research_engineering', 'Engineering'),
  opt('research_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const RESEARCH_STAGE_OPTIONS: CatalogOption[] = [
  opt('research_stage_coursework', 'Coursework', ['course work']),
  opt('research_stage_thesis', 'Thesis', ['dissertation']),
  opt('research_stage_paper_discussions', 'Paper discussions', ['papers', 'reading papers']),
  opt('research_stage_reading_group', 'Reading group', ['journal club']),
  opt('research_stage_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const ITI_TRADE_OPTIONS: CatalogOption[] = [
  opt('iti_electrician', 'Electrician', ['electrician trade']),
  opt('iti_fitter', 'Fitter'),
  opt('iti_welder', 'Welder'),
  opt('iti_mmv', 'Mechanic Motor Vehicle', ['mmv', 'motor vehicle']),
  opt('iti_copa', 'Computer Operator and Programming Assistant', ['copa', 'computer operator']),
  opt('iti_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const EXAM_FAMILY_OPTIONS: CatalogOption[] = [
  opt('exam_family_engineering', 'Engineering entrance', ['engineering', 'jee', 'gate']),
  opt('exam_family_medical', 'Medical entrance', ['medical', 'neet']),
  opt('exam_family_university', 'University admission', ['university', 'cuet']),
  opt('exam_family_civil', 'Civil services', ['civil services', 'upsc', 'state psc']),
  opt('exam_family_banking', 'Banking', ['bank', 'ibps', 'sbi']),
  opt('exam_family_teaching', 'Teaching', ['teaching', 'ctet', 'net']),
  opt('exam_family_state', 'State exams', ['state exam', 'state government']),
  opt('exam_family_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const EXAM_YEAR_OPTIONS: CatalogOption[] = [
  opt('year_this_year', 'This year', ['current year', 'this attempt']),
  opt('year_next_year', 'Next year', ['next attempt']),
  opt('year_later', 'Later', ['future']),
  opt('year_not_sure', 'Not sure / Skip', ['skip', 'unsure', 'not sure']),
];

const WORK_DOMAIN_OPTIONS: CatalogOption[] = [
  opt('work_technology', 'Technology', ['tech', 'software', 'it']),
  opt('work_finance', 'Finance', ['financial services']),
  opt('work_operations', 'Operations', ['ops']),
  opt('work_healthcare', 'Healthcare', ['health']),
  opt('work_law', 'Law', ['legal']),
  opt('work_design', 'Design', ['product design']),
  opt('work_education', 'Education', ['teaching']),
  opt('work_public_service', 'Public service', ['government', 'public sector']),
  opt('work_sales', 'Sales', ['sales and marketing']),
  opt('work_management', 'Management', ['leadership']),
  opt('work_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const WORK_GOAL_OPTIONS: CatalogOption[] = [
  opt('goal_workplace_skill', 'Workplace skill', ['work skill', 'job skill']),
  opt('goal_certification', 'Certification', ['certificate', 'exam']),
  opt('goal_interview', 'Interview preparation', ['interview', 'job interview']),
  opt('goal_research', 'Research', ['researching']),
  opt('goal_enjoyment', 'Enjoyment', ['fun', 'interest']),
  opt('goal_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const WORK_LEVEL_OPTIONS: CatalogOption[] = [
  opt('level_beginner', 'Beginner', ['new', 'starting']),
  opt('level_intermediate', 'Intermediate', ['some experience']),
  opt('level_advanced', 'Advanced', ['experienced', 'expert']),
  opt('level_not_sure', 'Not sure / Skip', ['skip', 'unsure', 'not sure']),
];

const EDUCATOR_SETTING_OPTIONS: CatalogOption[] = [
  opt('educator_school', 'School', ['k-12', 'school teacher']),
  opt('educator_higher_education', 'Higher education', ['college', 'university', 'professor']),
  opt('educator_vocational', 'Vocational', ['iti', 'trade', 'skills']),
  opt('educator_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const EDUCATOR_INTEREST_OPTIONS: CatalogOption[] = [
  opt('interest_explaining', 'Explaining concepts', ['explanation', 'concepts']),
  opt('interest_assessment', 'Assessment and feedback', ['assessment', 'feedback']),
  opt('interest_lesson_planning', 'Lesson planning', ['lesson plan', 'planning']),
  opt('interest_classroom_tech', 'Classroom technology', ['edtech', 'technology']),
  opt('interest_inclusive', 'Inclusive learning', ['accessibility', 'inclusion']),
  opt('interest_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const INDEPENDENT_TOPIC_OPTIONS: CatalogOption[] = [
  opt('topic_personal_finance', 'Personal finance', ['finance', 'money']),
  opt('topic_history', 'History'),
  opt('topic_science', 'Science'),
  opt('topic_philosophy', 'Philosophy'),
  opt('topic_fiction', 'Fiction', ['novel', 'stories']),
  opt('topic_self_improvement', 'Self-improvement', ['self help', 'habits']),
  opt('topic_technology', 'Technology', ['tech']),
  opt('topic_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const INDEPENDENT_GOAL_OPTIONS: CatalogOption[] = [
  opt('reader_goal_book_discussion', 'Book discussion', ['book club', 'discussion']),
  opt('reader_goal_understanding', 'Understanding concepts', ['understand', 'concepts']),
  opt('reader_goal_exam_free', 'Exam-free learning', ['learning for fun', 'no exam']),
  opt('reader_goal_research', 'Research', ['researching']),
  opt('reader_goal_enjoyment', 'Enjoyment', ['fun', 'interest']),
  opt('reader_goal_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
];

const INDEPENDENT_LANGUAGE_OPTIONS: CatalogOption[] = [
  opt('language_english', 'English'),
  opt('language_kannada', 'Kannada', ['kannada language']),
  opt('language_hindi', 'Hindi', ['hindi language']),
  opt('language_other', 'Other / Not sure', ['other', 'unsure', 'not sure']),
];

function termOptions(kind: 'semesters' | 'years' | 'both', max: number): CatalogOption[] {
  const options: CatalogOption[] = [];
  if (kind === 'years' || kind === 'both') {
    for (let year = 1; year <= max; year++) {
      options.push(
        opt(`term_year_${year}`, `Year ${year}`, [
          `year ${year}`,
          `${year} year`,
          `${year}st year`,
          `${year}nd year`,
          `${year}rd year`,
          `${year}th year`,
        ]),
      );
    }
  }
  if (kind === 'semesters' || kind === 'both') {
    for (let sem = 1; sem <= max; sem++) {
      options.push(
        opt(`term_semester_${sem}`, `Semester ${sem}`, [
          `semester ${sem}`,
          `sem ${sem}`,
          `${sem} sem`,
          `${sem}st sem`,
          `${sem}nd sem`,
          `${sem}rd sem`,
          `${sem}th sem`,
        ]),
      );
    }
  }
  options.push(opt('term_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']));
  return options;
}

const BRANCH_OPTIONS: Record<string, CatalogOption[]> = {
  ug_be_btech: [
    opt('branch_cse', 'Computer Science and Engineering', ['cse', 'computer science', 'cs']),
    opt('branch_ece', 'Electronics and Communication Engineering', ['ece', 'electronics']),
    opt('branch_mechanical', 'Mechanical Engineering', ['mechanical']),
    opt('branch_civil', 'Civil Engineering', ['civil']),
    opt('branch_electrical', 'Electrical Engineering', ['electrical', 'eee']),
    opt('branch_it', 'Information Technology', ['it']),
    opt('branch_aiml', 'Artificial Intelligence and Machine Learning', ['ai ml', 'aiml', 'ai']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  ug_bsc: [
    opt('branch_physics', 'Physics'),
    opt('branch_chemistry', 'Chemistry'),
    opt('branch_mathematics', 'Mathematics', ['maths', 'math']),
    opt('branch_biology', 'Biology'),
    opt('branch_computer_science', 'Computer Science', ['cs', 'computer']),
    opt('branch_statistics', 'Statistics', ['stats']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  ug_ba: [
    opt('branch_history', 'History'),
    opt('branch_economics', 'Economics', ['eco']),
    opt('branch_political_science', 'Political Science', ['civics', 'pol sci']),
    opt('branch_english', 'English'),
    opt('branch_sociology', 'Sociology'),
    opt('branch_psychology', 'Psychology'),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  ug_bcom: [
    opt('branch_general', 'General', ['general commerce']),
    opt('branch_accounting_finance', 'Accounting and Finance', ['accounting', 'finance']),
    opt('branch_banking_insurance', 'Banking and Insurance', ['banking', 'insurance']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  ug_bca: [
    opt('branch_computer_applications', 'Computer Applications', ['computer', 'applications']),
    opt('branch_data_science', 'Data Science', ['data']),
    opt('branch_cyber_security', 'Cyber Security', ['cybersecurity', 'security']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  ug_mbbs: [
    opt('branch_medicine', 'Medicine'),
    opt('branch_surgery', 'Surgery'),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  ug_bba: [
    opt('branch_general', 'General', ['general management']),
    opt('branch_finance', 'Finance'),
    opt('branch_marketing', 'Marketing'),
    opt('branch_hr', 'Human Resources', ['hr', 'human resource']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  ug_bed: [
    opt('branch_general', 'General'),
    opt('branch_special_education', 'Special Education', ['special education']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  ug_llb: [
    opt('branch_general', 'General'),
    opt('branch_constitutional_law', 'Constitutional Law', ['constitutional']),
    opt('branch_corporate_law', 'Corporate Law', ['corporate']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  ug_bdes: [
    opt('branch_communication_design', 'Communication Design', ['communication']),
    opt('branch_product_design', 'Product Design', ['product']),
    opt('branch_interaction_design', 'Interaction Design', ['interaction', 'ux']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  ug_bnursing: [
    opt('branch_general', 'General'),
    opt('branch_community_health', 'Community Health', ['community']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  ug_other: [opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure'])],
  pg_mba: [
    opt('branch_finance', 'Finance'),
    opt('branch_marketing', 'Marketing'),
    opt('branch_hr', 'Human Resources', ['hr', 'human resource']),
    opt('branch_operations', 'Operations', ['ops']),
    opt('branch_business_analytics', 'Business Analytics', ['analytics', 'data']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  pg_mca: [
    opt('branch_computer_applications', 'Computer Applications', ['computer', 'applications']),
    opt('branch_data_science', 'Data Science', ['data']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  pg_me_mtech: [
    opt('branch_cse', 'Computer Science and Engineering', ['cse', 'computer science', 'cs']),
    opt('branch_ece', 'Electronics and Communication Engineering', ['ece', 'electronics']),
    opt('branch_mechanical', 'Mechanical Engineering', ['mechanical']),
    opt('branch_civil', 'Civil Engineering', ['civil']),
    opt('branch_electrical', 'Electrical Engineering', ['electrical', 'eee']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  pg_ma: [
    opt('branch_english', 'English'),
    opt('branch_history', 'History'),
    opt('branch_economics', 'Economics', ['eco']),
    opt('branch_political_science', 'Political Science', ['civics', 'pol sci']),
    opt('branch_sociology', 'Sociology'),
    opt('branch_psychology', 'Psychology'),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  pg_msc: [
    opt('branch_physics', 'Physics'),
    opt('branch_chemistry', 'Chemistry'),
    opt('branch_mathematics', 'Mathematics', ['maths', 'math']),
    opt('branch_biology', 'Biology'),
    opt('branch_computer_science', 'Computer Science', ['cs', 'computer']),
    opt('branch_data_science', 'Data Science', ['data']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  pg_mcom: [
    opt('branch_accounting_finance', 'Accounting and Finance', ['accounting', 'finance']),
    opt('branch_banking', 'Banking'),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  pg_md_ms: [
    opt('branch_general_medicine', 'General Medicine', ['medicine']),
    opt('branch_general_surgery', 'General Surgery', ['surgery']),
    opt('branch_pediatrics', 'Pediatrics', ['paediatrics']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  pg_llm: [
    opt('branch_constitutional_law', 'Constitutional Law', ['constitutional']),
    opt('branch_corporate_law', 'Corporate Law', ['corporate']),
    opt('branch_criminal_law', 'Criminal Law', ['criminal']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  pg_med: [
    opt('branch_general', 'General'),
    opt('branch_special_education', 'Special Education', ['special education']),
    opt('branch_educational_leadership', 'Educational Leadership', ['leadership']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  pg_other: [opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure'])],
  diploma_polytechnic: [
    opt('branch_mechanical', 'Mechanical Engineering', ['mechanical']),
    opt('branch_civil', 'Civil Engineering', ['civil']),
    opt('branch_electrical', 'Electrical Engineering', ['electrical', 'eee']),
    opt('branch_ece', 'Electronics and Communication Engineering', ['ece', 'electronics']),
    opt('branch_cse', 'Computer Science and Engineering', ['cse', 'computer science', 'cs']),
    opt('branch_it', 'Information Technology', ['it']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  diploma_pg: [
    opt('branch_management', 'Management', ['business management']),
    opt('branch_computer_applications', 'Computer Applications', ['computer', 'applications']),
    opt('branch_finance', 'Finance'),
    opt('branch_marketing', 'Marketing'),
    opt('branch_data_science', 'Data Science', ['data']),
    opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  diploma_other: [opt('branch_other', "Other / I'm not sure", ['other', 'unsure', 'not sure'])],
};

const TERM_OPTIONS: Record<string, CatalogOption[]> = {
  ug_be_btech: termOptions('both', 8),
  ug_bdes: termOptions('both', 8),
  ug_ba: termOptions('both', 6),
  ug_bcom: termOptions('both', 6),
  ug_bsc: termOptions('both', 6),
  ug_bca: termOptions('both', 6),
  ug_bba: termOptions('both', 6),
  ug_llb: termOptions('both', 6),
  ug_mbbs: termOptions('years', 5),
  ug_bed: termOptions('years', 2),
  ug_bnursing: termOptions('years', 4),
  ug_other: [opt('term_other', "Other / I'm not sure", ['other', 'unsure', 'not sure'])],
  pg_ma: termOptions('both', 4),
  pg_msc: termOptions('both', 4),
  pg_mcom: termOptions('both', 4),
  pg_mca: termOptions('both', 4),
  pg_me_mtech: termOptions('both', 4),
  pg_mba: termOptions('both', 4),
  pg_llm: termOptions('both', 4),
  pg_med: termOptions('both', 4),
  pg_md_ms: termOptions('years', 3),
  pg_other: [opt('term_other', "Other / I'm not sure", ['other', 'unsure', 'not sure'])],
  diploma_polytechnic: termOptions('both', 6),
  diploma_pg: termOptions('both', 2),
  diploma_other: [opt('term_other', "Other / I'm not sure", ['other', 'unsure', 'not sure'])],
  integrated_ba_llb: termOptions('years', 5),
  integrated_bba_llb: termOptions('years', 5),
  integrated_bsc_msc: termOptions('years', 5),
  integrated_btech_mtech: termOptions('both', 10),
  integrated_bs_ms: termOptions('years', 5),
  integrated_other: [opt('term_other', "Other / I'm not sure", ['other', 'unsure', 'not sure'])],
};

const RESEARCH_AREA_OPTIONS: Record<string, CatalogOption[]> = {
  research_cs: [
    opt('area_ai', 'Artificial Intelligence', ['ai']),
    opt('area_ml', 'Machine Learning', ['ml']),
    opt('area_nlp', 'Natural Language Processing', ['nlp']),
    opt('area_systems', 'Systems'),
    opt('area_theory', 'Theory'),
    opt('area_hci', 'Human-Computer Interaction', ['hci']),
    opt('area_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  research_physics: [
    opt('area_condensed_matter', 'Condensed Matter', ['condensed matter physics']),
    opt('area_quantum', 'Quantum', ['quantum physics']),
    opt('area_astrophysics', 'Astrophysics', ['astro']),
    opt('area_optics', 'Optics'),
    opt('area_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  research_chemistry: [
    opt('area_organic', 'Organic', ['organic chemistry']),
    opt('area_inorganic', 'Inorganic', ['inorganic chemistry']),
    opt('area_physical', 'Physical', ['physical chemistry']),
    opt('area_analytical', 'Analytical', ['analytical chemistry']),
    opt('area_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  research_mathematics: [
    opt('area_algebra', 'Algebra'),
    opt('area_analysis', 'Analysis'),
    opt('area_topology', 'Topology'),
    opt('area_applied_mathematics', 'Applied Mathematics', ['applied math']),
    opt('area_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  research_biology: [
    opt('area_genetics', 'Genetics'),
    opt('area_ecology', 'Ecology'),
    opt('area_neuroscience', 'Neuroscience', ['neuro']),
    opt('area_microbiology', 'Microbiology', ['microbio']),
    opt('area_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  research_economics: [
    opt('area_microeconomics', 'Microeconomics', ['micro']),
    opt('area_macroeconomics', 'Macroeconomics', ['macro']),
    opt('area_development', 'Development', ['development economics']),
    opt('area_econometrics', 'Econometrics'),
    opt('area_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  research_engineering: [
    opt('area_mechanical', 'Mechanical', ['mechanical engineering']),
    opt('area_electrical', 'Electrical', ['electrical engineering']),
    opt('area_civil', 'Civil', ['civil engineering']),
    opt('area_computer', 'Computer', ['computer engineering']),
    opt('area_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  research_other: [opt('area_other', "Other / I'm not sure", ['other', 'unsure', 'not sure'])],
};

const EXAM_NAME_OPTIONS: Record<string, CatalogOption[]> = {
  exam_family_engineering: [
    opt('exam_jee_main', 'JEE Main', ['jee main', 'jee']),
    opt('exam_jee_advanced', 'JEE Advanced', ['jee advanced', 'jee adv']),
    opt('exam_gate', 'GATE', ['gate exam']),
    opt('exam_state_cet', 'State CET', ['cet', 'kcet', 'mht cet', 'state common entrance']),
    opt('exam_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_family_medical: [
    opt('exam_neet_ug', 'NEET UG', ['neet', 'neet ug']),
    opt('exam_neet_pg', 'NEET PG', ['neet pg']),
    opt('exam_ini_cet', 'INI CET', ['ini cet', 'inicet']),
    opt('exam_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_family_university: [
    opt('exam_cuet_ug', 'CUET UG', ['cuet', 'cuet ug']),
    opt('exam_cuet_pg', 'CUET PG', ['cuet pg']),
    opt('exam_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_family_civil: [
    opt('exam_upsc_cse', 'UPSC Civil Services', ['upsc', 'cse', 'civil services']),
    opt('exam_state_psc', 'State Public Service Commission', ['state psc', 'psc']),
    opt('exam_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_family_banking: [
    opt('exam_ibps_po', 'IBPS PO', ['ibps po']),
    opt('exam_ibps_clerk', 'IBPS Clerk', ['ibps clerk']),
    opt('exam_sbi_po', 'SBI PO', ['sbi po']),
    opt('exam_rbi_grade_b', 'RBI Grade B', ['rbi grade b', 'rbi']),
    opt('exam_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_family_teaching: [
    opt('exam_ctet', 'CTET', ['ctet exam']),
    opt('exam_state_tet', 'State TET', ['tet', 'state tet']),
    opt('exam_ugc_net', 'UGC NET', ['net', 'ugc net']),
    opt('exam_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_family_state: [
    opt('exam_state_psc', 'State Public Service Commission', ['state psc', 'psc']),
    opt('exam_state_police', 'State police', ['police exam']),
    opt('exam_state_teacher_eligibility', 'State teacher eligibility', ['state tet', 'teacher eligibility']),
    opt('exam_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_family_other: [opt('exam_other', "Other / I'm not sure", ['other', 'unsure', 'not sure'])],
};

const EXAM_PAPER_OPTIONS: Record<string, CatalogOption[]> = {
  exam_jee_main: [
    opt('paper_physics', 'Physics'),
    opt('paper_chemistry', 'Chemistry'),
    opt('paper_mathematics', 'Mathematics', ['maths', 'math']),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_jee_advanced: [
    opt('paper_physics', 'Physics'),
    opt('paper_chemistry', 'Chemistry'),
    opt('paper_mathematics', 'Mathematics', ['maths', 'math']),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_gate: [
    opt('paper_computer_science_it', 'Computer Science and Information Technology', ['cse', 'cs', 'computer science']),
    opt('paper_electronics_communication', 'Electronics and Communication Engineering', ['ece', 'electronics']),
    opt('paper_mechanical_engineering', 'Mechanical Engineering', ['mechanical']),
    opt('paper_civil_engineering', 'Civil Engineering', ['civil']),
    opt('paper_electrical_engineering', 'Electrical Engineering', ['electrical', 'eee']),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_state_cet: [
    opt('paper_physics', 'Physics'),
    opt('paper_chemistry', 'Chemistry'),
    opt('paper_mathematics', 'Mathematics', ['maths', 'math']),
    opt('paper_biology', 'Biology'),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_neet_ug: [
    opt('paper_biology', 'Biology'),
    opt('paper_physics', 'Physics'),
    opt('paper_chemistry', 'Chemistry'),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_neet_pg: [
    opt('paper_medicine', 'Medicine'),
    opt('paper_surgery', 'Surgery'),
    opt('paper_pediatrics', 'Pediatrics', ['paediatrics']),
    opt('paper_obstetrics_gynaecology', 'Obstetrics and Gynaecology', ['obg', 'gynecology']),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_ini_cet: [
    opt('paper_medicine', 'Medicine'),
    opt('paper_surgery', 'Surgery'),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_cuet_ug: [
    opt('paper_general_test', 'General Test', ['general']),
    opt('paper_domain_subject', 'Domain subject', ['domain']),
    opt('paper_language', 'Language'),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_cuet_pg: [
    opt('paper_general_test', 'General Test', ['general']),
    opt('paper_domain_subject', 'Domain subject', ['domain']),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_upsc_cse: [
    opt('paper_general_studies', 'General Studies', ['gs', 'general studies']),
    opt('paper_optional_subject', 'Optional subject', ['optional']),
    opt('paper_essay', 'Essay'),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_state_psc: [
    opt('paper_general_studies', 'General Studies', ['gs', 'general studies']),
    opt('paper_optional_subject', 'Optional subject', ['optional']),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_ibps_po: [
    opt('paper_reasoning', 'Reasoning', ['reasoning ability']),
    opt('paper_quantitative_aptitude', 'Quantitative Aptitude', ['quant', 'maths']),
    opt('paper_english_language', 'English Language', ['english']),
    opt('paper_general_awareness', 'General Awareness', ['ga', 'awareness']),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_ibps_clerk: [
    opt('paper_reasoning', 'Reasoning', ['reasoning ability']),
    opt('paper_quantitative_aptitude', 'Quantitative Aptitude', ['quant', 'maths']),
    opt('paper_english_language', 'English Language', ['english']),
    opt('paper_general_awareness', 'General Awareness', ['ga', 'awareness']),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_sbi_po: [
    opt('paper_reasoning', 'Reasoning', ['reasoning ability']),
    opt('paper_quantitative_aptitude', 'Quantitative Aptitude', ['quant', 'maths']),
    opt('paper_english_language', 'English Language', ['english']),
    opt('paper_general_awareness', 'General Awareness', ['ga', 'awareness']),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_rbi_grade_b: [
    opt('paper_general_awareness', 'General Awareness', ['ga', 'awareness']),
    opt('paper_english_language', 'English Language', ['english']),
    opt('paper_quantitative_aptitude', 'Quantitative Aptitude', ['quant', 'maths']),
    opt('paper_reasoning', 'Reasoning', ['reasoning ability']),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_ctet: [
    opt('paper_child_development_pedagogy', 'Child Development and Pedagogy', ['cdp', 'pedagogy']),
    opt('paper_mathematics', 'Mathematics', ['maths', 'math']),
    opt('paper_environmental_studies', 'Environmental Studies', ['evs']),
    opt('paper_language_1', 'Language I'),
    opt('paper_language_2', 'Language II'),
    opt('paper_science', 'Science'),
    opt('paper_social_science', 'Social Science', ['social studies', 'sst']),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_state_tet: [
    opt('paper_child_development_pedagogy', 'Child Development and Pedagogy', ['cdp', 'pedagogy']),
    opt('paper_mathematics', 'Mathematics', ['maths', 'math']),
    opt('paper_language_1', 'Language'),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_ugc_net: [
    opt('paper_paper_1', 'Paper 1', ['paper i', 'general paper']),
    opt('paper_subject_paper', 'Subject paper', ['subject']),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_state_police: [
    opt('paper_general_studies', 'General Studies', ['gs', 'general studies']),
    opt('paper_reasoning', 'Reasoning', ['reasoning ability']),
    opt('paper_language', 'Language'),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_state_teacher_eligibility: [
    opt('paper_child_development_pedagogy', 'Child Development and Pedagogy', ['cdp', 'pedagogy']),
    opt('paper_mathematics', 'Mathematics', ['maths', 'math']),
    opt('paper_language', 'Language'),
    opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  exam_other: [opt('paper_other', "Other / I'm not sure", ['other', 'unsure', 'not sure'])],
};

const WORK_ROLE_OPTIONS: Record<string, CatalogOption[]> = {
  work_technology: [
    opt('role_software_engineering', 'Software engineering', ['software', 'developer', 'programming']),
    opt('role_data_analytics', 'Data and analytics', ['data', 'analytics']),
    opt('role_devops_cloud', 'DevOps and cloud', ['devops', 'cloud']),
    opt('role_product_management', 'Product management', ['product']),
    opt('role_cybersecurity', 'Cybersecurity', ['security']),
    opt('role_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  work_finance: [
    opt('role_accounting', 'Accounting'),
    opt('role_risk_compliance', 'Risk and compliance', ['risk', 'compliance']),
    opt('role_investing', 'Investing', ['investment']),
    opt('role_banking', 'Banking'),
    opt('role_corporate_finance', 'Corporate finance', ['finance']),
    opt('role_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  work_operations: [
    opt('role_supply_chain', 'Supply chain', ['supply chain management']),
    opt('role_project_management', 'Project management', ['project']),
    opt('role_process_improvement', 'Process improvement', ['process']),
    opt('role_customer_operations', 'Customer operations', ['customer']),
    opt('role_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  work_healthcare: [
    opt('role_clinical_practice', 'Clinical practice', ['clinical']),
    opt('role_healthcare_admin', 'Healthcare administration', ['administration']),
    opt('role_public_health', 'Public health'),
    opt('role_health_informatics', 'Health informatics', ['informatics']),
    opt('role_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  work_law: [
    opt('role_litigation', 'Litigation'),
    opt('role_corporate_law', 'Corporate law', ['corporate']),
    opt('role_compliance', 'Compliance'),
    opt('role_intellectual_property', 'Intellectual property', ['ip']),
    opt('role_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  work_design: [
    opt('role_product_design', 'Product design', ['product']),
    opt('role_ux_research', 'UX research', ['ux', 'user research']),
    opt('role_graphic_design', 'Graphic design', ['graphic']),
    opt('role_accessibility', 'Accessibility', ['a11y']),
    opt('role_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  work_education: [
    opt('role_teaching', 'Teaching'),
    opt('role_curriculum_design', 'Curriculum design', ['curriculum']),
    opt('role_assessment', 'Assessment'),
    opt('role_edtech', 'EdTech', ['education technology']),
    opt('role_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  work_public_service: [
    opt('role_policy', 'Policy'),
    opt('role_administration', 'Administration'),
    opt('role_public_finance', 'Public finance', ['finance']),
    opt('role_governance', 'Governance'),
    opt('role_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  work_sales: [
    opt('role_b2b_sales', 'B2B sales', ['b2b']),
    opt('role_account_management', 'Account management', ['accounts']),
    opt('role_sales_operations', 'Sales operations', ['sales ops']),
    opt('role_marketing', 'Marketing'),
    opt('role_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  work_management: [
    opt('role_people_management', 'People management', ['people']),
    opt('role_strategy', 'Strategy'),
    opt('role_leadership', 'Leadership'),
    opt('role_consulting', 'Consulting'),
    opt('role_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  work_other: [opt('role_other', "Other / I'm not sure", ['other', 'unsure', 'not sure'])],
};

const EDUCATOR_SUBJECT_OPTIONS: Record<string, CatalogOption[]> = {
  educator_school: [
    opt('edu_subject_mathematics', 'Mathematics', ['maths', 'math']),
    opt('edu_subject_science', 'Science'),
    opt('edu_subject_social_science', 'Social Science', ['social studies', 'sst']),
    opt('edu_subject_languages', 'Languages', ['language']),
    opt('edu_subject_computer_science', 'Computer Science', ['cs', 'computer']),
    opt('edu_subject_arts', 'Arts'),
    opt('edu_subject_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  educator_higher_education: [
    opt('edu_subject_engineering', 'Engineering'),
    opt('edu_subject_medicine', 'Medicine'),
    opt('edu_subject_law', 'Law'),
    opt('edu_subject_management', 'Management'),
    opt('edu_subject_arts_humanities', 'Arts and Humanities', ['humanities', 'arts']),
    opt('edu_subject_science', 'Science'),
    opt('edu_subject_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  educator_vocational: [
    opt('edu_subject_trades', 'Trades', ['trade']),
    opt('edu_subject_information_technology', 'Information Technology', ['it']),
    opt('edu_subject_healthcare', 'Healthcare', ['health']),
    opt('edu_subject_hospitality', 'Hospitality', ['tourism']),
    opt('edu_subject_other', "Other / I'm not sure", ['other', 'unsure', 'not sure']),
  ],
  educator_other: [opt('edu_subject_other', "Other / I'm not sure", ['other', 'unsure', 'not sure'])],
};

export const NODES: Record<string, CatalogNode> = {
  student_setting: {
    id: 'student_setting',
    label: 'Where are you studying?',
    help: 'Choose the setting that fits best. You can change this later.',
    options: STUDENT_SETTING_OPTIONS,
  },
  school_board: {
    id: 'school_board',
    label: 'Which curriculum or board?',
    help: 'Textbook series such as NCERT are separate from the examining board.',
    options: BOARD_OPTIONS,
  },
  school_state: {
    id: 'school_state',
    label: 'Which state or union territory?',
    help: 'Asked only for state or UT boards. A state of residence does not determine the curriculum.',
    options: STATE_OPTIONS,
  },
  school_class: {
    id: 'school_class',
    label: 'Which class or stage?',
    help: 'Classes 6–12 are offered individually. Local labels such as SSLC and PUC appear where relevant.',
    options: [],
  },
  school_stage_nios: {
    id: 'school_stage_nios',
    label: 'Which NIOS stage?',
    help: 'NIOS stages keep their own names and do not use a semester model.',
    options: NIOS_STAGE_OPTIONS,
  },
  school_programme_international: {
    id: 'school_programme_international',
    label: 'Which international programme?',
    help: 'IB and Cambridge programmes keep their own names and years.',
    options: INTERNATIONAL_PROGRAMME_OPTIONS,
  },
  school_subject: {
    id: 'school_subject',
    label: 'Which subject?',
    help: 'All valid subjects are shown together; a stream never blocks an elective.',
    options: [],
  },
  college_level: {
    id: 'college_level',
    label: 'Which programme level?',
    help: 'Choose the level that fits best. You can change it later.',
    options: COLLEGE_LEVEL_OPTIONS,
  },
  college_degree_ug: {
    id: 'college_degree_ug',
    label: 'Which undergraduate degree?',
    help: 'Search by abbreviation such as BTech, BSc or B.Com.',
    options: UG_DEGREE_OPTIONS,
  },
  college_degree_pg: {
    id: 'college_degree_pg',
    label: 'Which postgraduate degree?',
    help: 'Search by abbreviation such as MBA, MCA or M.Tech.',
    options: PG_DEGREE_OPTIONS,
  },
  college_branch: {
    id: 'college_branch',
    label: 'Which branch or specialisation?',
    help: 'Pick the closest branch. Choose Other / I’m not sure if it is missing.',
    options: [],
  },
  college_term: {
    id: 'college_term',
    label: 'Which term or year?',
    help: 'Year and semester options are both shown where they are commonly used.',
    options: [],
  },
  diploma_qualification: {
    id: 'diploma_qualification',
    label: 'Which diploma qualification?',
    help: 'Polytechnic diplomas and PG diplomas follow different term lengths.',
    options: DIPLOMA_QUALIFICATION_OPTIONS,
  },
  diploma_field: {
    id: 'diploma_field',
    label: 'Which field or branch?',
    help: 'Choose the closest field. Choose Other / I’m not sure if it is missing.',
    options: [],
  },
  integrated_programme: {
    id: 'integrated_programme',
    label: 'Which integrated programme?',
    help: 'Integrated and dual degrees keep their own programme names.',
    options: INTEGRATED_PROGRAMME_OPTIONS,
  },
  integrated_term: {
    id: 'integrated_term',
    label: 'Which year or semester?',
    help: 'Pick the current stage of the programme.',
    options: [],
  },
  research_field: {
    id: 'research_field',
    label: 'Which research field?',
    help: 'Choose the broad field first, then the research area.',
    options: RESEARCH_FIELD_OPTIONS,
  },
  research_area: {
    id: 'research_area',
    label: 'Which research area?',
    help: 'Choose the closest area. Choose Other / I’m not sure if it is missing.',
    options: [],
  },
  research_stage: {
    id: 'research_stage',
    label: 'What are you working on?',
    help: 'This is a reading preference, not a degree requirement.',
    options: RESEARCH_STAGE_OPTIONS,
  },
  iti_trade: {
    id: 'iti_trade',
    label: 'Which ITI trade?',
    help: 'Choose the closest trade. Choose Other / I’m not sure if it is missing.',
    options: ITI_TRADE_OPTIONS,
  },
  iti_term: {
    id: 'iti_term',
    label: 'Which semester?',
    help: 'Pick the current semester or choose Other / I’m not sure.',
    options: termOptions('semesters', 4),
  },
  exam_family: {
    id: 'exam_family',
    label: 'Which exam family?',
    help: 'Pick the family first, then the exam and paper.',
    options: EXAM_FAMILY_OPTIONS,
  },
  exam_name: {
    id: 'exam_name',
    label: 'Which exam?',
    help: 'Choose the closest exam. Choose Other / I’m not sure if it is missing.',
    options: [],
  },
  exam_paper: {
    id: 'exam_paper',
    label: 'Which paper or subject?',
    help: 'Pick the paper or subject you are preparing for.',
    options: [],
  },
  exam_year: {
    id: 'exam_year',
    label: 'Which target year?',
    help: 'Optional. Choose Not sure / Skip if you do not want to set a year.',
    options: EXAM_YEAR_OPTIONS,
  },
  work_domain: {
    id: 'work_domain',
    label: 'Which professional domain?',
    help: 'Do not enter your employer or workplace name.',
    options: WORK_DOMAIN_OPTIONS,
  },
  work_role: {
    id: 'work_role',
    label: 'Which role or skill?',
    help: 'Choose the closest role or skill. Choose Other / I’m not sure if it is missing.',
    options: [],
  },
  work_goal: {
    id: 'work_goal',
    label: 'What are you reading for?',
    help: 'This helps choose the right explanation level.',
    options: WORK_GOAL_OPTIONS,
  },
  work_level: {
    id: 'work_level',
    label: 'Optional level',
    help: 'Optional. Choose Not sure / Skip if you do not want to set a level.',
    options: WORK_LEVEL_OPTIONS,
  },
  educator_setting: {
    id: 'educator_setting',
    label: 'Where do you teach?',
    help: 'This is a self-description only. It does not grant moderation or guardian privileges.',
    options: EDUCATOR_SETTING_OPTIONS,
  },
  educator_subject: {
    id: 'educator_subject',
    label: 'Which subject?',
    help: 'Choose the closest subject. Choose Other / I’m not sure if it is missing.',
    options: [],
  },
  educator_interest: {
    id: 'educator_interest',
    label: 'Which teaching interest?',
    help: 'Pick the area you want help with.',
    options: EDUCATOR_INTEREST_OPTIONS,
  },
  independent_topic: {
    id: 'independent_topic',
    label: 'Which topic or book?',
    help: 'Choose a broad topic. You can add another path later.',
    options: INDEPENDENT_TOPIC_OPTIONS,
  },
  independent_goal: {
    id: 'independent_goal',
    label: 'What is your goal?',
    help: 'This helps choose the right explanation level.',
    options: INDEPENDENT_GOAL_OPTIONS,
  },
  independent_language: {
    id: 'independent_language',
    label: 'Preferred language',
    help: 'This is a reading preference and stays separate from room access.',
    options: INDEPENDENT_LANGUAGE_OPTIONS,
  },
};

export function getNodeOptions(nodeId: string, path: { role: string; steps: string[] }): CatalogOption[] {
  const node = NODES[nodeId];
  if (!node) return [];
  if (node.options.length > 0) return node.options;

  const steps = path.steps;
  switch (nodeId) {
    case 'school_class': {
      const board = steps[1];
      if (board === 'board_cisce') return classOptions('cisce');
      if (board === 'board_cbse') return classOptions('cbse');
      if (board === 'board_state') {
        const state = steps[2];
        if (state === 'state_other') return classOptions('generic');
        return classOptions('state', state);
      }
      return classOptions('generic');
    }
    case 'school_subject': {
      const board = steps[1];
      if (board === 'board_nios') {
        const stage = steps[2];
        if (stage === 'nios_obe_a' || stage === 'nios_obe_b' || stage === 'nios_obe_c') {
          return OBE_SUBJECTS;
        }
        if (stage === 'nios_vocational') return VOCATIONAL_SUBJECTS;
        if (stage === 'nios_senior_secondary') return SENIOR_SUBJECTS;
        return SECONDARY_SUBJECTS;
      }
      if (board === 'board_international') {
        const programme = steps[2];
        if (programme === 'intl_ib_pyp' || programme === 'intl_cambridge_primary') return PYP_SUBJECTS;
        if (programme === 'intl_ib_myp' || programme === 'intl_cambridge_lower_secondary') return MYP_SUBJECTS;
        if (programme === 'intl_ib_dp' || programme === 'intl_ib_cp') return DP_SUBJECTS;
        if (programme === 'intl_cambridge_igcse') return IGCSE_SUBJECTS;
        if (programme === 'intl_cambridge_as_a_level') return A_LEVEL_SUBJECTS;
        return SECONDARY_SUBJECTS;
      }
      const classIndex = board === 'board_state' ? 3 : 2;
      const classId = steps[classIndex];
      const stateId = board === 'board_state' ? steps[2] : undefined;
      if (classId === 'class_6' || classId === 'class_7' || classId === 'class_8') {
        return withKannada(JUNIOR_SUBJECTS, stateId);
      }
      if (classId === 'class_9' || classId === 'class_10') {
        return withKannada(SECONDARY_SUBJECTS, stateId);
      }
      if (classId === 'class_11' || classId === 'class_12') {
        return withKannada(SENIOR_SUBJECTS, stateId);
      }
      return withKannada(SECONDARY_SUBJECTS, stateId);
    }
    case 'college_branch': {
      const level = steps[1];
      if (level === 'college_ug') return BRANCH_OPTIONS[steps[2]] ?? BRANCH_OPTIONS.ug_other;
      if (level === 'college_pg') return BRANCH_OPTIONS[steps[2]] ?? BRANCH_OPTIONS.pg_other;
      if (level === 'college_diploma') return BRANCH_OPTIONS[steps[2]] ?? BRANCH_OPTIONS.diploma_other;
      return BRANCH_OPTIONS.ug_other;
    }
    case 'college_term': {
      if (steps[0] === 'student_diploma') {
        return TERM_OPTIONS[steps[1]] ?? TERM_OPTIONS.diploma_other;
      }
      const level = steps[1];
      if (level === 'college_ug') return TERM_OPTIONS[steps[2]] ?? TERM_OPTIONS.ug_other;
      if (level === 'college_pg') return TERM_OPTIONS[steps[2]] ?? TERM_OPTIONS.pg_other;
      if (level === 'college_diploma') return TERM_OPTIONS[steps[2]] ?? TERM_OPTIONS.diploma_other;
      return TERM_OPTIONS.ug_other;
    }
    case 'diploma_field': {
      const qualification = steps[0] === 'student_diploma' ? steps[1] : steps[2];
      return BRANCH_OPTIONS[qualification] ?? BRANCH_OPTIONS.diploma_other;
    }
    case 'integrated_term': {
      const programme = steps[2];
      return TERM_OPTIONS[programme] ?? TERM_OPTIONS.integrated_other;
    }
    case 'research_area': {
      const field = steps[2];
      return RESEARCH_AREA_OPTIONS[field] ?? RESEARCH_AREA_OPTIONS.research_other;
    }
    case 'exam_name': {
      const family = steps[0] === 'student_exam' ? steps[1] : steps[0];
      return EXAM_NAME_OPTIONS[family] ?? EXAM_NAME_OPTIONS.exam_family_other;
    }
    case 'exam_paper': {
      const exam = steps[0] === 'student_exam' ? steps[2] : steps[1];
      return EXAM_PAPER_OPTIONS[exam] ?? EXAM_PAPER_OPTIONS.exam_other;
    }
    case 'work_role': {
      const domain = steps[0];
      return WORK_ROLE_OPTIONS[domain] ?? WORK_ROLE_OPTIONS.work_other;
    }
    case 'educator_subject': {
      const setting = steps[0];
      return EDUCATOR_SUBJECT_OPTIONS[setting] ?? EDUCATOR_SUBJECT_OPTIONS.educator_other;
    }
    default:
      return [];
  }
}

export const SHORTCUTS: Shortcut[] = [
  { tokens: ['icse', '9'], path: { role: 'student', steps: ['student_school', 'board_cisce', 'class_9'] } },
  { tokens: ['icse', '10'], path: { role: 'student', steps: ['student_school', 'board_cisce', 'class_10'] } },
  { tokens: ['isc', '11'], path: { role: 'student', steps: ['student_school', 'board_cisce', 'class_11'] } },
  { tokens: ['isc', '12'], path: { role: 'student', steps: ['student_school', 'board_cisce', 'class_12'] } },
  { tokens: ['cbse', '7'], path: { role: 'student', steps: ['student_school', 'board_cbse', 'class_7'] } },
  { tokens: ['cbse', '10'], path: { role: 'student', steps: ['student_school', 'board_cbse', 'class_10'] } },
  { tokens: ['cbse', '12'], path: { role: 'student', steps: ['student_school', 'board_cbse', 'class_12'] } },
  {
    tokens: ['karnataka', 'sslc'],
    path: { role: 'student', steps: ['student_school', 'board_state', 'state_karnataka', 'class_10'] },
  },
  {
    tokens: ['karnataka', 'puc', '1'],
    path: { role: 'student', steps: ['student_school', 'board_state', 'state_karnataka', 'class_11'] },
  },
  {
    tokens: ['karnataka', 'puc', '2'],
    path: { role: 'student', steps: ['student_school', 'board_state', 'state_karnataka', 'class_12'] },
  },
  {
    tokens: ['puc', '1'],
    path: { role: 'student', steps: ['student_school', 'board_state', 'state_karnataka', 'class_11'] },
  },
  {
    tokens: ['puc', '2'],
    path: { role: 'student', steps: ['student_school', 'board_state', 'state_karnataka', 'class_12'] },
  },
  {
    tokens: ['nios', 'secondary'],
    path: { role: 'student', steps: ['student_school', 'board_nios', 'nios_secondary'] },
  },
  {
    tokens: ['nios', 'senior', 'secondary'],
    path: { role: 'student', steps: ['student_school', 'board_nios', 'nios_senior_secondary'] },
  },
  {
    tokens: ['ib', 'myp'],
    path: { role: 'student', steps: ['student_school', 'board_international', 'intl_ib_myp'] },
  },
  {
    tokens: ['ib', 'dp'],
    path: { role: 'student', steps: ['student_school', 'board_international', 'intl_ib_dp'] },
  },
  {
    tokens: ['igcse'],
    path: { role: 'student', steps: ['student_school', 'board_international', 'intl_cambridge_igcse'] },
  },
  {
    tokens: ['a', 'level'],
    path: { role: 'student', steps: ['student_school', 'board_international', 'intl_cambridge_as_a_level'] },
  },
  {
    tokens: ['btech', 'cse', '3', 'sem'],
    path: {
      role: 'student',
      steps: ['student_college', 'college_ug', 'ug_be_btech', 'branch_cse', 'term_semester_3'],
    },
  },
  {
    tokens: ['be', 'cse', '3', 'sem'],
    path: {
      role: 'student',
      steps: ['student_college', 'college_ug', 'ug_be_btech', 'branch_cse', 'term_semester_3'],
    },
  },
  {
    tokens: ['bsc', 'physics', 'year', '2'],
    path: {
      role: 'student',
      steps: ['student_college', 'college_ug', 'ug_bsc', 'branch_physics', 'term_year_2'],
    },
  },
  {
    tokens: ['bcom', '2', 'sem'],
    path: {
      role: 'student',
      steps: ['student_college', 'college_ug', 'ug_bcom', 'branch_general', 'term_semester_2'],
    },
  },
  {
    tokens: ['mbbs', 'year', '1'],
    path: {
      role: 'student',
      steps: ['student_college', 'college_ug', 'ug_mbbs', 'branch_medicine', 'term_year_1'],
    },
  },
  {
    tokens: ['mba', 'finance', 'sem', '2'],
    path: {
      role: 'student',
      steps: ['student_college', 'college_pg', 'pg_mba', 'branch_finance', 'term_semester_2'],
    },
  },
  {
    tokens: ['mca', 'sem', '1'],
    path: {
      role: 'student',
      steps: [
        'student_college',
        'college_pg',
        'pg_mca',
        'branch_computer_applications',
        'term_semester_1',
      ],
    },
  },
  {
    tokens: ['ba', 'llb', 'year', '3'],
    path: { role: 'student', steps: ['student_college', 'college_integrated', 'integrated_ba_llb', 'term_year_3'] },
  },
  {
    tokens: ['polytechnic', 'mechanical', 'sem', '4'],
    path: {
      role: 'student',
      steps: ['student_diploma', 'diploma_polytechnic', 'branch_mechanical', 'term_semester_4'],
    },
  },
  {
    tokens: ['iti', 'electrician'],
    path: { role: 'student', steps: ['student_iti', 'iti_electrician'] },
  },
  {
    tokens: ['jee', 'main', 'physics'],
    path: {
      role: 'student',
      steps: ['student_exam', 'exam_family_engineering', 'exam_jee_main', 'paper_physics'],
    },
  },
  {
    tokens: ['neet', 'biology'],
    path: {
      role: 'student',
      steps: ['student_exam', 'exam_family_medical', 'exam_neet_ug', 'paper_biology'],
    },
  },
  {
    tokens: ['gate', 'cse'],
    path: {
      role: 'student',
      steps: ['student_exam', 'exam_family_engineering', 'exam_gate', 'paper_computer_science_it'],
    },
  },
  {
    tokens: ['upsc', 'general', 'studies'],
    path: {
      role: 'student',
      steps: ['student_exam', 'exam_family_civil', 'exam_upsc_cse', 'paper_general_studies'],
    },
  },
];
